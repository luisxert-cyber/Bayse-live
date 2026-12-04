'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { requireUser } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { tx } from '@/lib/i18n/translate';
import { sendMemberEmail } from '@/lib/email/member';
import { londonWallClockIso } from '@/lib/email/templates';

const args = (f: FormData) => ({
  p_class: z.string().uuid().parse(f.get('class_id')),
  p_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).parse(f.get('class_date')),
});
const fail = (message: string) => `/live?e=${encodeURIComponent(message.slice(0, 160))}`;

async function classDetails(supabase: Awaited<ReturnType<typeof createClient>>, classId: string, date: string) {
  const { data: schedule } = await supabase.rpc('live_schedule', { p_days: 14 });
  const slot = ((schedule ?? []) as Array<{ class_id: string; class_date: string; name: string; minutes: number; starts_ts: string }>).find((x) => x.class_id === classId && x.class_date === date);
  if (slot) return { className: slot.name, minutes: slot.minutes, startsAt: slot.starts_ts };
  const { data: row } = await supabase.from('live_classes').select('name, minutes, starts_at').eq('id', classId).maybeSingle();
  return row ? { className: row.name as string, minutes: row.minutes as number, startsAt: londonWallClockIso(date, String(row.starts_at)) } : {};
}

export async function bookClass(f: FormData) {
  const user = await requireUser('/live');
  const supabase = await createClient();
  const values = args(f);
  const { error } = await supabase.rpc('book_live_class', values);
  if (!error) {
    const detail = await classDetails(supabase, values.p_class, values.p_date);
    await sendMemberEmail({ userId: user.id, kind: 'live_booking', dedupeKey: `${values.p_class}:${values.p_date}`, data: detail });
  }
  revalidatePath('/live');
  redirect(error ? fail(error.message) : '/live?ok=booked#bookings');
}

export async function cancelBooking(f: FormData) {
  const user = await requireUser('/live');
  const supabase = await createClient();
  const values = args(f);
  const { error } = await supabase.rpc('cancel_live_booking', values);
  if (!error) {
    const detail = await classDetails(supabase, values.p_class, values.p_date);
    await sendMemberEmail({ userId: user.id, kind: 'live_booking_cancelled', dedupeKey: `${values.p_class}:${values.p_date}`, data: detail });
  }
  revalidatePath('/live');
  revalidatePath('/you');
  if (f.get('back') === '/you') redirect(error ? `/you?error=${encodeURIComponent(error.message.slice(0, 120))}` : '/you?cancelled=class');
  redirect(error ? fail(error.message) : '/live?ok=cancelled');
}

// Opens the Zoom room. The database only hands the link over from 15 minutes before the class.
export async function joinClass(f: FormData) {
  await requireUser('/live');
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('join_live_class', args(f));
  if (error || typeof data !== 'string' || !/^https:\/\//.test(data)) {
    // Members are never shown the video provider's name, including in a message from the database.
    const said = error?.message && !/zoom/i.test(error.message) ? error.message : tx('The room for this class has not been set up yet.');
    redirect(fail(said));
  }
  redirect(data as string);
}

/** "Notify me when this class launches": add or remove interest in a coming-soon class. */
export async function toggleInterest(form: FormData) {
  const classId = String(form.get('class_id') ?? '');
  if (!/^[0-9a-f-]{36}$/.test(classId)) redirect('/live#coming-soon');
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/sign-in?next=/live%23coming-soon');
  if (form.get('on') === '1') {
    const { error } = await supabase.from('live_class_interest').upsert({ class_id: classId, user_id: user.id }, { onConflict: 'class_id,user_id', ignoreDuplicates: true });
    revalidatePath('/live');
    redirect(error ? `/live?e=${encodeURIComponent(tx('Could not save that. Please try again.'))}#coming-soon` : '/live?ok=notify#coming-soon');
  }
  await supabase.from('live_class_interest').delete().eq('class_id', classId).eq('user_id', user.id);
  revalidatePath('/live');
  redirect('/live?ok=unnotify#coming-soon');
}
