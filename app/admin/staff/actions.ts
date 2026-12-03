'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { requireStaff } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { linkClient, siteOrigin } from '@/lib/supabase/link';
import { createAdminClient } from '@/lib/supabase/admin';

const ROLE = z.enum(['instructor', 'moderator', 'studio_manager', 'virtual_assistant', 'admin']);
const s = (f: FormData, k: string, max: number) => String(f.get(k) ?? '').trim().slice(0, max);

// Add a member of staff. The database grants the role (now, or when their account is created),
// then we email them a sign-in link that opens their back end.
export async function inviteStaff(f: FormData) {
  await requireStaff('staff');
  const email = z.string().trim().toLowerCase().email().safeParse(f.get('email'));
  const role = ROLE.safeParse(f.get('role'));
  if (!email.success || !role.success) redirect('/admin/staff?error=invalid');
  const supabase = await createClient();
  const { error } = await supabase.rpc('invite_staff', { p_email: email.data, p_role: role.data });
  if (error) redirect(`/admin/staff?error=${encodeURIComponent(error.message.includes('super admin') ? 'admin' : 'denied')}`);
  const next = role.data === 'instructor' ? '/teach' : '/admin';
  const { error: mailError } = await linkClient().auth.signInWithOtp({
    email: email.data,
    options: { shouldCreateUser: true, emailRedirectTo: `${await siteOrigin()}/auth/callback?next=${encodeURIComponent(next)}` },
  });
  revalidatePath('/admin/staff');
  redirect(`/admin/staff?ok=${mailError ? 'added_no_email' : 'invited'}&email=${encodeURIComponent(email.data)}`);
}

export async function resendLink(f: FormData) {
  await requireStaff('staff');
  const email = z.string().trim().toLowerCase().email().safeParse(f.get('email'));
  if (!email.success) redirect('/admin/staff?error=invalid');
  const { error } = await linkClient().auth.signInWithOtp({
    email: email.data,
    options: { shouldCreateUser: true, emailRedirectTo: `${await siteOrigin()}/auth/callback?next=/teach` },
  });
  redirect(`/admin/staff?ok=${error ? 'rate' : 'resent'}&email=${encodeURIComponent(email.data)}`);
}

type StaffRow = { user_id: string | null; email: string; roles: string[] };

// The person must be on the staff list (so this can never be used on a member's account).
// Admins can set passwords for instructors, virtual assistants and moderators. Only the owner can set
// another admin's password, and nobody can set the owner's: the owner changes their own.
async function staffTarget(userId: string, me: string, isSuper: boolean) {
  const supabase = await createClient();
  const { data } = await supabase.rpc('staff_list');
  const target = ((data ?? []) as StaffRow[]).find((r) => r.user_id === userId);
  if (!target) redirect('/admin/staff?error=denied');
  if (target.user_id !== me) {
    if (target.roles.includes('super_admin')) redirect('/admin/staff?error=owner_pw');
    if (target.roles.includes('admin') && !isSuper) redirect('/admin/staff?error=admin_pw');
  }
  return target;
}

// Set (or replace) a staff member's password, so they can sign in with email and password straight away.
export async function setStaffPassword(f: FormData) {
  const { user, isSuper } = await requireStaff('staff');
  const userId = z.string().uuid().safeParse(f.get('user_id'));
  if (!userId.success) redirect('/admin/staff?error=invalid');
  const pw = z.string().min(10).max(128).safeParse(f.get('password'));
  if (!pw.success) redirect('/admin/staff?error=short_pw');
  const target = await staffTarget(userId.data, user.id, isSuper);
  const admin = createAdminClient();
  const { error } = await admin.auth.admin.updateUserById(userId.data, { password: pw.data });
  if (error) redirect('/admin/staff?error=weak_pw');
  // The password itself is never logged.
  await admin.from('audit_log').insert({ actor_id: user.id, action: 'staff.password_set', entity: 'profile', entity_id: userId.data, detail: { email: target.email } });
  redirect(`/admin/staff?ok=password&email=${encodeURIComponent(target.email)}`);
}

// Email a staff member a link to choose their own password.
export async function sendStaffReset(f: FormData) {
  const { user, isSuper } = await requireStaff('staff');
  const userId = z.string().uuid().safeParse(f.get('user_id'));
  if (!userId.success) redirect('/admin/staff?error=invalid');
  const target = await staffTarget(userId.data, user.id, isSuper);
  const { error } = await linkClient().auth.resetPasswordForEmail(target.email, { redirectTo: `${await siteOrigin()}/auth/callback?next=/auth/reset` });
  redirect(`/admin/staff?ok=${error ? 'rate' : 'reset_sent'}&email=${encodeURIComponent(target.email)}`);
}

// Change what a member of staff is: gives them the new role and takes away their other staff roles.
// Only the owner can change an admin, or make someone an admin. The owner's own role never changes here.
export async function changeRole(f: FormData) {
  const { user, isSuper } = await requireStaff('staff');
  const userId = z.string().uuid().safeParse(f.get('user_id'));
  const role = z.enum(['instructor', 'moderator', 'virtual_assistant', 'admin']).safeParse(f.get('role'));
  if (!userId.success || !role.success) redirect('/admin/staff?error=invalid');
  if (userId.data === user.id) redirect('/admin/staff?error=own_role');
  const supabase = await createClient();
  const { data } = await supabase.rpc('staff_list');
  const target = ((data ?? []) as StaffRow[]).find((r) => r.user_id === userId.data);
  if (!target) redirect('/admin/staff?error=denied');
  if (target.roles.includes('super_admin')) redirect('/admin/staff?error=owner_role');
  if ((target.roles.includes('admin') || role.data === 'admin') && !isSuper) redirect('/admin/staff?error=admin_role');
  // Give the new role first, so nobody is ever left with no access half way through.
  if (!target.roles.includes(role.data)) {
    const { error } = await supabase.rpc('invite_staff', { p_email: target.email, p_role: role.data });
    if (error) redirect('/admin/staff?error=denied');
  }
  const old = target.roles.filter((r) => r !== role.data);
  if (old.length) {
    const { error, count } = await supabase.from('user_roles').delete({ count: 'exact' }).eq('user_id', userId.data).in('role', old);
    if (error || count !== old.length) redirect('/admin/staff?error=role_partial');
    if (old.includes('instructor')) await supabase.from('instructors').update({ active: false, status: 'hidden' }).eq('user_id', userId.data);
  }
  if (role.data === 'instructor') await supabase.from('instructors').update({ active: true }).eq('user_id', userId.data);
  revalidatePath('/admin/staff');
  revalidatePath('/instructors');
  redirect(`/admin/staff?ok=role&email=${encodeURIComponent(target.email)}`);
}

export async function removeRole(f: FormData) {
  await requireStaff('staff');
  const userId = z.string().uuid().safeParse(f.get('user_id'));
  const role = ROLE.safeParse(f.get('role'));
  if (!userId.success || !role.success) redirect('/admin/staff?error=invalid');
  const supabase = await createClient();
  const { error, count } = await supabase.from('user_roles').delete({ count: 'exact' }).eq('user_id', userId.data).eq('role', role.data);
  if (role.data === 'instructor' && !error && count) await supabase.from('instructors').update({ active: false, status: 'hidden' }).eq('user_id', userId.data);
  revalidatePath('/admin/staff');
  redirect(`/admin/staff?${error || !count ? 'error=denied' : 'ok=removed'}`);
}

export async function cancelInvite(f: FormData) {
  await requireStaff('staff');
  const supabase = await createClient();
  await supabase.from('staff_invites').delete().eq('email', s(f, 'email', 200).toLowerCase()).is('accepted_at', null);
  revalidatePath('/admin/staff');
  redirect('/admin/staff?ok=cancelled');
}

// Admin edits an instructor: publish, hide, order, and any profile field.
export async function saveInstructor(f: FormData) {
  await requireStaff('staff');
  const id = z.string().uuid().parse(f.get('id'));
  const status = z.enum(['draft', 'pending', 'published', 'hidden']).parse(f.get('status'));
  const list = (k: string) => f.getAll(k).map(String).map((x) => x.trim()).filter(Boolean).slice(0, 12);
  const supabase = await createClient();
  const { error } = await supabase.from('instructors').update({
    display_name: s(f, 'display_name', 60),
    headline: s(f, 'headline', 120) || null,
    bio: s(f, 'bio', 1500) || null,
    specialities: list('specialities'),
    studios: list('studios'),
    offers_private: f.get('offers_private') === 'on',
    status,
    sort: Math.max(0, Math.min(999, Number(f.get('sort')) || 100)),
    active: f.get('active') === 'on',
  }).eq('id', id);
  revalidatePath('/admin/staff');
  revalidatePath('/instructors');
  redirect(`/admin/staff/${id}?${error ? 'error=save' : 'ok=saved'}`);
}

export async function setInstructorStatus(f: FormData) {
  await requireStaff('staff');
  const id = z.string().uuid().parse(f.get('id'));
  const status = z.enum(['draft', 'pending', 'published', 'hidden']).parse(f.get('status'));
  const supabase = await createClient();
  await supabase.from('instructors').update({ status }).eq('id', id);
  revalidatePath('/admin/staff');
  revalidatePath('/admin');
  revalidatePath('/instructors');
  redirect(f.get('back') === 'dashboard' ? `/admin?ok=${status}#approvals` : `/admin/staff?ok=${status}`);
}
