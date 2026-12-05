import { timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { sendMemberEmail } from '@/lib/email/member';
import { liveSessionPath, parseSessionId } from '@/lib/live/session';
import { ukToday } from '@/lib/daily/day';

export const maxDuration = 60;
const ukClock = (instant: Date) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(instant);

type Admin = ReturnType<typeof createAdminClient>;

async function emailFor(db: Admin, id: string) {
  const { data, error } = await db.auth.admin.getUserById(id);
  if (error) throw error;
  return data.user?.email_confirmed_at && !data.user.is_anonymous ? data.user.email : undefined;
}

async function reminders(db: Admin, now: Date) {
  const earliest = new Date(now.getTime() + 15 * 60_000);
  const latest = new Date(now.getTime() + 45 * 60_000);
  const minute = (date: Date) => `${ukToday(date)}T${ukClock(date)}`;
  const { data: classes, error } = await db.from('live_classes').select('id,name,starts_at,weekday,one_off_date').eq('active', true);
  if (error) throw error;
  for (const day of new Set([ukToday(earliest), ukToday(latest)])) {
    const weekday = new Date(`${day}T12:00:00Z`).getUTCDay() || 7;
    for (const klass of classes ?? []) {
      const starts = `${day}T${String(klass.starts_at).slice(0, 5)}`;
      if (starts < minute(earliest) || starts >= minute(latest) || klass.weekday !== weekday || (klass.one_off_date && klass.one_off_date !== day)) continue;
      const { data: running, error: scheduleError } = await db.rpc('live_class_runs', { p_class: klass.id, p_date: day });
      if (scheduleError) throw scheduleError;
      if (!running) continue;
      const { data: bookings, error: bookingError } = await db.from('live_class_bookings').select('id,user_id').eq('class_id', klass.id).eq('class_date', day).eq('status', 'booked').is('reminded_at', null).limit(40);
      if (bookingError) throw bookingError;
      for (const booking of bookings ?? []) {
        try {
          const email = await emailFor(db, booking.user_id);
          if (email) await sendMemberEmail(email, `live-reminder/${booking.id}`, 'Your BAYSE live class is coming up', `${klass.name} starts at ${String(klass.starts_at).slice(0, 5)} UK time.`, liveSessionPath(klass.id, day), 'View your class');
          const { error: stampError } = await db.from('live_class_bookings').update({ reminded_at: now.toISOString() }).eq('id', booking.id).eq('status', 'booked');
          if (stampError) throw stampError;
        } catch {
          console.error('[member-email] Could not deliver a class reminder.');
        }
      }
    }
  }
}

async function replays(db: Admin, now: Date) {
  const publishedSince = new Date(now.getTime() - 60 * 60_000).toISOString();
  const { data, error } = await db.from('video_classes').select('id,slug,title,free').eq('status', 'published').like('slug', 'live-replay-%').gt('published_at', publishedSince).limit(20);
  if (error) throw error;
  for (const video of data ?? []) {
    const match = video.slug.match(/^live-replay-(.{36})-(\d{4}-\d{2}-\d{2})-[a-f0-9]{16}$/);
    const session = match && parseSessionId(`${match[1]}_${match[2]}`);
    if (!session) continue;
    const { data: bookings, error: bookingError } = await db.from('live_class_bookings').select('id,user_id').eq('class_id', session.classId).eq('class_date', session.date).eq('status', 'booked').order('id');
    if (bookingError) throw bookingError;
    for (const booking of bookings ?? []) {
      try {
        if (!video.free) {
          const isoNow = now.toISOString();
          const { count, error: accessError } = await db.from('entitlements').select('id', { count: 'exact', head: true }).eq('user_id', booking.user_id).eq('entitlement_key', 'on_demand').lte('starts_at', isoNow).or(`ends_at.is.null,ends_at.gt.${isoNow}`);
          if (accessError) throw accessError;
          if (!count) continue;
        }
        const email = await emailFor(db, booking.user_id);
        if (email) await sendMemberEmail(email, `live-replay/${video.id}/${booking.id}`, 'Your BAYSE class replay is ready', `${video.title} is now available in the on-demand library.`, `/train/video/${video.slug}`, 'Watch the replay');
      } catch {
        console.error('[member-email] Could not deliver a replay email.');
      }
    }
  }
}

export async function POST(request: Request) {
  const secret = process.env.BAYSE_MEMBER_EMAIL_JOB_SECRET;
  if (!secret || process.env.BAYSE_MEMBER_EMAILS !== 'true') return new Response(null, { status: 404 });
  const supplied = Buffer.from(request.headers.get('authorization') ?? '');
  const expected = Buffer.from(`Bearer ${secret}`);
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return new Response(null, { status: 401 });
  const db = createAdminClient();
  const now = new Date();
  const results = await Promise.allSettled([reminders(db, now), replays(db, now)]);
  const ok = results.every((result) => result.status === 'fulfilled');
  return NextResponse.json({ ok }, { status: ok ? 200 : 503 });
}
