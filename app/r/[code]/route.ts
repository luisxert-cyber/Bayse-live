import { NextResponse, type NextRequest } from 'next/server';
import { siteOrigin } from '@/lib/supabase/link';
import { REF_COOKIE, REF_COOKIE_DAYS, normaliseCode } from '@/lib/billing/referral-math';

// A member's Refer a friend link: thebayseclub.com/r/CODE. The code is remembered for 30 days and the
// visitor is sent to the free trial page. It is only tied to an account when they start a membership.

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const code = normaliseCode((await params).code);
  const origin = await siteOrigin();
  const res = NextResponse.redirect(new URL(code ? '/free-trial?invited=1' : '/free-trial', origin), 302);
  if (code) {
    const host = (request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? '').split(':')[0].toLowerCase().replace(/^www\./, '');
    const secure = (request.headers.get('x-forwarded-proto') ?? request.nextUrl.protocol).startsWith('https');
    res.cookies.set(REF_COOKIE, code, {
      httpOnly: true, secure, sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * REF_COOKIE_DAYS,
      // thebayseclub.com and www.thebayseclub.com share the cookie, as the device cookie does.
      ...(host === 'thebayseclub.com' ? { domain: host } : {}),
    });
  }
  // Links are personal: keep them out of search results.
  res.headers.set('X-Robots-Tag', 'noindex, nofollow');
  return res;
}
