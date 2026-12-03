import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { DEFAULT_LOCALE, LANGUAGES_LIVE, LOCALE_COOKIE, LOCALE_HEADER, PATH_HEADER, isLocale, isPublicPage, localePath, preferredLocale, splitLocale, type Locale } from '@/lib/i18n/config';

// Refreshes the Supabase session cookie on every request and sends signed-out
// visitors away from member-only areas. Real permission checks happen in the
// database (RLS) and in each page's server code; this is only a convenience.
const MEMBER_PATHS = ['/today', '/train', '/live', '/community', '/you', '/teach', '/studio', '/admin'];

// A random id per browser, so a membership can be limited to a set number of devices.
// It identifies the device only, never the person, and is not used for tracking or ads.
const DEVICE_COOKIE = 'bayse_device';
// The id only counts as a device once the browser sends it back (see lib/devices.ts), so a browser that
// has not stored it yet, or several page requests arriving at once, can never be counted as extra devices.
const withDevice = (res: NextResponse, id: string | null, secure: boolean, domain?: string) => {
  if (id) res.cookies.set(DEVICE_COOKIE, id, { httpOnly: true, secure, sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 400, ...(domain ? { domain } : {}) });
  return res;
};

// thebayseclub.com and www.thebayseclub.com are the same site, but a browser keeps their cookies apart
// unless the cookie names the shared domain. Without this, one iPad opened both ways counts as two devices.
// Only our own domain is shared: preview addresses (netlify.app) and localhost keep a host-only cookie.
function sharedDomain(host: string | null) {
  const h = (host ?? '').split(':')[0].toLowerCase().replace(/^www\./, '');
  return h === 'thebayseclub.com' ? h : undefined;
}

// The site lives at www.thebayseclub.com. Netlify also serves it at its own addresses (thebayseclub.netlify.app,
// main--thebayseclub.netlify.app); anyone who lands there is sent to the real address, where Apple Pay is
// registered and sign-in is shared. Stripe's webhook is left alone.
const CANONICAL_HOST = 'www.thebayseclub.com';

export async function middleware(request: NextRequest) {
  const host = (request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? '').split(':')[0].toLowerCase();
  if ((host.endsWith('.netlify.app') || host === 'thebayseclub.com') && !request.nextUrl.pathname.startsWith('/api/')) {
    const to = new URL(request.nextUrl.pathname + request.nextUrl.search, `https://${CANONICAL_HOST}`);
    return NextResponse.redirect(to, request.method === 'GET' || request.method === 'HEAD' ? 308 : 307);
  }
  // Language. An address that starts with a language (/es/pricing) shows that page in that language: the
  // language is taken off the front and the normal page is served, told which language to write in.
  // Any other address follows the language the visitor last chose, and is English if they never chose one.
  const asked = splitLocale(request.nextUrl.pathname);
  const remembered = request.cookies.get(LOCALE_COOKIE)?.value;
  // A first-time visitor (no language chosen yet) gets the language their phone or computer is set to, once
  // the languages are launched. Search engines send no language preference, so they always read the address they asked for.
  const detected = LANGUAGES_LIVE && !asked.locale && !isLocale(remembered) ? preferredLocale(request.headers.get('accept-language')) : null;
  const locale: Locale = asked.locale ?? (isLocale(remembered) ? remembered : detected ?? DEFAULT_LOCALE);
  const path = asked.path;
  const reading = request.method === 'GET' || request.method === 'HEAD';
  // Someone reading the site in another language who follows a plain link (/pricing) is sent to that page's
  // own address in their language (/es/pricing), so the address always matches what is on the screen.
  if (reading && !asked.locale && locale !== DEFAULT_LOCALE && isPublicPage(path)) {
    const to = request.nextUrl.clone();
    to.pathname = localePath(locale, path);
    const moved = NextResponse.redirect(to, 307);
    // The answer depends on the visitor's language, so it must never be stored and replayed to someone else.
    moved.headers.set('Cache-Control', 'private, no-store');
    moved.headers.set('Vary', 'Accept-Language, Cookie');
    return moved;
  }
  // The page is told the language and its own address. Whatever a browser sent under these names is overwritten.
  const pass = () => {
    const headers = new Headers(request.headers);
    headers.set(LOCALE_HEADER, locale);
    headers.set(PATH_HEADER, path);
    if (!asked.locale) return NextResponse.next({ request: { headers } });
    const to = request.nextUrl.clone();
    to.pathname = path;
    return NextResponse.rewrite(to, { request: { headers } });
  };

  const newDevice = request.cookies.get(DEVICE_COOKIE)?.value ? null : crypto.randomUUID();
  // A "secure" cookie is thrown away by the browser on a plain http address, so only mark it secure on https.
  const secure = (request.headers.get('x-forwarded-proto') ?? request.nextUrl.protocol).startsWith('https');
  const domain = sharedDomain(request.headers.get('host'));
  // Opening a page by its language address remembers that language for the sign-up and member areas.
  const done = (res: NextResponse) => {
    if (asked.locale && asked.locale !== remembered) res.cookies.set(LOCALE_COOKIE, asked.locale, { secure, sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 365, ...(domain ? { domain } : {}) });
    return withDevice(res, newDevice, secure, domain);
  };
  let response = pass();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return done(response);

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (toSet) => {
        toSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = pass();
        toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  const { data: { user } } = await supabase.auth.getUser();
  if (!user && MEMBER_PATHS.some((p) => path === p || path.startsWith(p + '/'))) {
    const to = request.nextUrl.clone();
    to.pathname = '/sign-in';
    to.searchParams.set('next', path);
    return done(NextResponse.redirect(to));
  }
  return done(response);
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|api/stripe/webhook|.*\\.(?:png|jpg|jpeg|svg|webp|ico)$).*)'],
};
