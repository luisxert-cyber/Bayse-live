import { FormButton } from '@/components/ui/FormButton';
import Link from 'next/link';
import { requireStaff } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { Notice } from '@/components/ui';
import { ROLE_LABEL, ukDate, input, btn, btnSolid } from '@/lib/teach/format';
import { inviteStaff, resendLink, removeRole, cancelInvite, setInstructorStatus, setStaffPassword, sendStaffReset, changeRole } from './actions';

export const metadata = { title: 'Staff and instructors' };
export const dynamic = 'force-dynamic';

type Row = { user_id: string | null; email: string; name: string | null; roles: string[]; instructor_id: string | null; instructor_status: string | null; last_sign_in: string | null; invited: boolean };

const ERR: Record<string, string> = {
  admin: 'Only the owner account can add admins.',
  invalid: 'Check the email and role.',
  short_pw: 'Passwords need at least 10 characters.',
  weak_pw: 'That password was not accepted. Try a longer or less common one.',
  admin_pw: 'Only the owner account can set an admin’s password.',
  own_role: 'You cannot change your own role.',
  owner_role: 'The owner’s role cannot be changed.',
  admin_role: 'Only the owner account can change an admin, or make someone an admin.',
  role_partial: 'The new role was added, but an old role could not be removed. Check the list below.',
  owner_pw: 'The owner changes their own password with “Change my password”.',
};

const PROFILE_LABEL: Record<string, string> = { draft: 'not sent for approval yet', pending: 'waiting for your approval', published: 'live on the website', hidden: 'hidden' };

const OK: Record<string, string> = {
  invited: 'Added. They have been emailed a sign-in link.',
  added_no_email: 'Added, but the email could not be sent just now (email limit). Use “Send link” in a minute.',
  resent: 'Sign-in link sent.',
  rate: 'Could not send right now. Emails are limited to a few per hour; try again shortly.',
  password: 'Password saved. They can sign in with it now.',
  reset_sent: 'Password email sent.',
  role: 'Role changed.',
  removed: 'Role removed.',
  cancelled: 'Invite cancelled.',
  published: 'Profile is live on the website.',
  hidden: 'Profile hidden from the website.',
};

export default async function Staff({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { isSuper, user } = await requireStaff('staff');
  const sp = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase.rpc('staff_list');
  const rows = (data ?? []) as Row[];
  const pending = rows.filter((r) => r.instructor_status === 'pending');
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Staff and instructors</h1>
        <p className="mt-1 max-w-[70ch] text-sm text-muted">Add staff by email. They get a sign-in link straight away. You can set a password for them below, or email them a link to choose their own. Admins can use everything. Virtual assistants can help with members, live classes, on-demand classes and community reports, but cannot see health information, pay or staff. Instructors get their own portal to manage classes, 1-to-1s, their profile and pay. Changing someone’s role replaces their other staff roles. Profiles only appear on the website after you approve them.</p>
      </div>
      {sp.ok && <Notice tone="success">{OK[sp.ok] ?? 'Saved.'}{sp.email ? ` (${sp.email})` : ''}</Notice>}
      {sp.error && <Notice tone="error">{ERR[sp.error] ?? 'That was not allowed.'}</Notice>}

      {pending.length > 0 && (
        <section className="border border-white p-4">
          <p className="font-bold">Instructors waiting for approval</p>
          <ul className="mt-2 space-y-2 text-sm">
            {pending.map((r) => (
              <li key={r.instructor_id} className="flex flex-wrap items-center justify-between gap-2">
                <span>{r.name ?? r.email}</span>
                <span className="flex gap-2">
                  <Link href={`/admin/staff/${r.instructor_id}`} className={btn}>Review</Link>
                  <form action={setInstructorStatus}><input type="hidden" name="id" value={r.instructor_id!} /><input type="hidden" name="status" value="published" /><FormButton className={btnSolid}>Approve and publish</FormButton></form>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="text-sm"><Link href="/auth/reset" className={btn}>Change my password</Link></p>

      <form action={inviteStaff} className="grid gap-3 border border-stone p-4 sm:grid-cols-[1fr_200px_auto] sm:items-end">
        <label className="grid gap-1 text-sm">Email<input name="email" type="email" required placeholder="name@example.com" className={input} /></label>
        <label className="grid gap-1 text-sm">Role
          <select name="role" className={input} defaultValue="instructor">
            {isSuper && <option value="admin">Admin</option>}
            <option value="virtual_assistant">Virtual assistant</option>
            <option value="instructor">Instructor</option>
            <option value="moderator">Community moderator</option>
          </select>
        </label>
        <FormButton className={btnSolid}>Add and send link</FormButton>
      </form>

      <ul className="divide-y divide-stone border border-stone">
        {rows.map((r) => (
          <li key={`${r.email}-${r.invited}`} className="flex flex-wrap items-start justify-between gap-3 p-4 text-sm">
            <div className="min-w-0">
              <p className="font-bold">{r.name ?? r.email}</p>
              <p className="text-muted">{r.email}</p>
              <p className="mt-1 flex flex-wrap gap-1.5">
                {r.roles.map((role) => <span key={role} className="border border-stone px-2 py-0.5 text-xs">{ROLE_LABEL[role] ?? role}</span>)}
                {r.invited && <span className="border border-white px-2 py-0.5 text-xs">Invited · not signed in yet</span>}
                {r.instructor_status && <span className="px-2 py-0.5 text-xs text-muted">Profile: {PROFILE_LABEL[r.instructor_status] ?? r.instructor_status}</span>}
              </p>
              {!r.invited && <p className="mt-1 text-xs text-muted">{r.last_sign_in ? `Last signed in ${ukDate(r.last_sign_in)}` : 'Has not signed in yet'}</p>}
            </div>
            <div className="flex flex-wrap gap-2">
              {r.instructor_id && <Link href={`/admin/staff/${r.instructor_id}`} className={btn}>Profile</Link>}
              <form action={resendLink}><input type="hidden" name="email" value={r.email} /><FormButton className={btn}>Send link</FormButton></form>
              {r.invited ? (
                <form action={cancelInvite}><input type="hidden" name="email" value={r.email} /><FormButton className={btn}>Cancel invite</FormButton></form>
              ) : r.roles.filter((x) => x !== 'admin' && x !== 'super_admin').map((role) => (
                <form key={role} action={removeRole}><input type="hidden" name="user_id" value={r.user_id!} /><input type="hidden" name="role" value={role} /><FormButton className={btn}>Remove {ROLE_LABEL[role]?.toLowerCase()}</FormButton></form>
              ))}
            </div>
            {!r.invited && r.user_id && r.user_id !== user.id && !r.roles.includes('super_admin') && (isSuper || !r.roles.includes('admin')) && (
              <form action={changeRole} className="flex w-full flex-wrap items-end gap-2">
                <input type="hidden" name="user_id" value={r.user_id} />
                <label className="grid gap-1 text-sm">Change role to
                  <select name="role" className={input} defaultValue={r.roles.includes('admin') ? 'admin' : r.roles.find((x) => ['instructor', 'virtual_assistant', 'moderator'].includes(x)) ?? 'instructor'}>
                    {isSuper && <option value="admin">Admin</option>}
                    <option value="virtual_assistant">Virtual assistant</option>
                    <option value="instructor">Instructor</option>
                    <option value="moderator">Community moderator</option>
                  </select>
                </label>
                <FormButton className={btn}>Change role</FormButton>
              </form>
            )}
            {!r.invited && r.user_id && r.user_id !== user.id && !r.roles.includes('super_admin') && (isSuper || !r.roles.includes('admin')) && (
              <details className="w-full">
                <summary className="cursor-pointer text-xs font-bold uppercase tracking-[0.04em] text-muted hover:text-ink">Password</summary>
                <div className="mt-3 flex flex-wrap items-end gap-3">
                  <form action={setStaffPassword} className="flex flex-wrap items-end gap-2">
                    <input type="hidden" name="user_id" value={r.user_id} />
                    <label className="grid gap-1 text-sm">New password (10 or more characters)
                      <input name="password" type="text" required minLength={10} maxLength={128} autoComplete="off" spellCheck={false} className={input} />
                    </label>
                    <FormButton className={btnSolid}>Save password</FormButton>
                  </form>
                  <form action={sendStaffReset}><input type="hidden" name="user_id" value={r.user_id} /><FormButton className={btn}>Email them a password link</FormButton></form>
                </div>
                <p className="mt-2 text-xs text-muted">Saving replaces their current password. Pass it on privately and ask them to change it with “Change my password” after signing in.</p>
              </details>
            )}
          </li>
        ))}
        {!rows.length && <li className="p-6 text-center text-sm text-muted">No staff yet.</li>}
      </ul>
    </div>
  );
}
