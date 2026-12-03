import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { hasAccount } from '@/lib/auth/account';
import { siteOrigin } from '@/lib/supabase/link';
import { parseSessionId } from '@/lib/live/session';
import { CLASS_COOKIE, CLASS_COOKIE_MINUTES, bookPath } from '@/lib/live/drop-in';

// "Book this live class · £14.99" on the website timetable. The chosen class is remembered, then:
// - signed in: straight to the payment step for that class;
// - not signed in: to sign in (or create an account), and back to that class afterwards.
// Nothing is charged or booked here.

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest, { params }: { params: Promise<{ session: string }> }) {
  const raw = (await params).session;
  const origin = await siteOrigin();
  if (!parseSessionId(raw)) return NextResponse.redirect(new URL('/live-classes#book-a-class', origin), 302);

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const to = user && hasAccount(user) ? bookPath(raw) : `/sign-in?next=${encodeURIComponent(bookPath(raw))}`;
  const res = NextResponse.redirect(new URL(to, origin), 302);
  const host = (request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? '').split(':')[0].toLowerCase().replace(/^www\./, '');
  const secure = (request.headers.get('x-forwarded-proto') ?? request.nextUrl.protocol).startsWith('https');
  res.cookies.set(CLASS_COOKIE, raw, {
    httpOnly: true, secure, sameSite: 'lax', path: '/', maxAge: 60 * CLASS_COOKIE_MINUTES,
    // thebayseclub.com and www.thebayseclub.com share the cookie, as the device cookie does.
    ...(host === 'thebayseclub.com' ? { domain: host } : {}),
  });
  res.headers.set('X-Robots-Tag', 'noindex, nofollow');
  return res;
}
