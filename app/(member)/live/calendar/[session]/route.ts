import { getUser } from '@/lib/auth/session';
import { hasAccount } from '@/lib/auth/account';
import { getI18n } from '@/lib/i18n/server';
import { bookingCalendar } from '@/lib/live/calendar';
import { getLiveSchedule } from '@/lib/live/schedule';
import { liveSessionPath, parseSessionId } from '@/lib/live/session';
import { SITE } from '@/lib/site/seo';

export async function GET(_request: Request, { params }: { params: Promise<{ session: string }> }) {
  const { session } = await params;
  const parsed = parseSessionId(session);
  const headers = { 'Cache-Control': 'private, no-store' };
  const user = await getUser();
  if (!hasAccount(user)) return new Response(null, { status: 401, headers });
  if (!parsed) return new Response(null, { status: 404, headers });

  const { slots, error } = await getLiveSchedule();
  if (error) return new Response(null, { status: 503, headers });
  const slot = slots.find((s) => s.class_id === parsed.classId && s.class_date === parsed.date && s.mine && (s.state === 'upcoming' || s.state === 'open'));
  if (!slot) return new Response(null, { status: 404, headers });

  const { t } = await getI18n();
  const url = `${SITE}${liveSessionPath(parsed.classId, parsed.date)}`;
  return new Response(bookingCalendar({
    id: session,
    title: slot.name,
    begins: new Date(slot.starts_ts),
    minutes: slot.minutes,
    description: t('Open My bookings in The BAYSE Club to join. The room opens 15 minutes before class.'),
    url,
  }), {
    headers: {
      ...headers,
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': `attachment; filename="bayse-class-${parsed.date}.ics"`,
    },
  });
}
