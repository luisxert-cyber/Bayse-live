// Shared by the small live class routes (chat, rating): answers are never cached and only our own pages may ask.
import { NextResponse, type NextRequest } from 'next/server';

export const NO_STORE = {
  'Cache-Control': 'private, no-store, no-cache, max-age=0, must-revalidate',
  'CDN-Cache-Control': 'no-store',
  'Netlify-CDN-Cache-Control': 'no-store',
  Vary: 'Cookie',
  'X-Robots-Tag': 'noindex, nofollow',
};

export const answer = (status: number, body: Record<string, unknown>) => NextResponse.json(body, { status, headers: NO_STORE });

/** The browser says where the request came from, and it must be this site. */
export function sameOrigin(request: NextRequest): boolean {
  const site = request.headers.get('sec-fetch-site');
  if (site && site !== 'same-origin') return false;
  const origin = request.headers.get('origin');
  if (!origin) return true;
  const host = (request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? '').toLowerCase();
  try { return new URL(origin).host.toLowerCase() === host; } catch { return false; }
}

/** Database refusal codes from the class chat and rating functions → HTTP status and a reason the app understands. */
export const CHAT_REFUSALS: Record<string, [number, string]> = {
  BC001: [403, 'not_allowed'],
  BC002: [409, 'closed'],
  BC003: [409, 'closed'],
  BC004: [429, 'slow'],
  BC005: [400, 'invalid'],
};
