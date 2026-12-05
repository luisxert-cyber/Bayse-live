import { createHash, randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import {
  googleConnection, googleCookie, googleCookieOptions, googleFlowCookie, googleHealthConfig, googleScope,
  googleTokens, readGoogleCookie, revokeGoogleHealth, sealGoogleCookie,
} from '@/lib/daily/google-health';

const stateSchema = z.object({ state: z.string(), verifier: z.string(), user: z.string(), expires: z.number() });
const page = '/you/wearables';
const member = async () => (await (await createClient()).auth.getUser()).data.user;

export async function GET(request: Request, { params }: { params: Promise<{ step: string }> }) {
  const { step } = await params;
  const config = googleHealthConfig();
  const url = new URL(request.url);
  const result = (status: string) => NextResponse.redirect(new URL(`${page}?google=${status}`, config?.callback ?? url));
  if (!config) return result('unavailable');
  const user = await member();
  if (!user || user.is_anonymous) return result('unavailable');
  const jar = await cookies();
  if (step === 'connect') {
    const state = randomBytes(24).toString('base64url');
    const verifier = randomBytes(48).toString('base64url');
    jar.set(googleFlowCookie, sealGoogleCookie(config.key, { state, verifier, user: user.id, expires: Date.now() + 600_000 }), { ...googleCookieOptions, maxAge: 600 });
    const authorization = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    authorization.search = new URLSearchParams({
      client_id: config.clientId, redirect_uri: config.callback, response_type: 'code', scope: googleScope,
      state, access_type: 'offline', prompt: 'consent', code_challenge_method: 'S256',
      code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    }).toString();
    return NextResponse.redirect(authorization);
  }
  if (step !== 'callback') return new Response(null, { status: 404 });
  const pending = readGoogleCookie(config.key, jar.get(googleFlowCookie)?.value, stateSchema);
  jar.delete(googleFlowCookie);
  const code = url.searchParams.get('code');
  if (!pending || pending.user !== user.id || pending.expires < Date.now() || pending.state !== url.searchParams.get('state') || !code) return result('failed');
  try {
    const tokens = await googleTokens(config, { code, code_verifier: pending.verifier, redirect_uri: config.callback, grant_type: 'authorization_code' });
    const refresh = tokens?.refresh_token;
    if (!refresh || refresh.length > 2100 || !tokens.scope?.split(' ').includes(googleScope)) return result('failed');
    const maxAge = 30 * 86_400;
    jar.set(googleCookie, sealGoogleCookie(config.key, { user: user.id, refresh, expires: Date.now() + maxAge * 1000 }), { ...googleCookieOptions, maxAge });
    return result('connected');
  } catch {
    return result('failed');
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ step: string }> }) {
  const { step } = await params;
  const config = googleHealthConfig();
  if (step !== 'disconnect' || !config || request.headers.get('origin') !== new URL(config.callback).origin) return new Response(null, { status: 403 });
  const user = await member();
  if (!user || user.is_anonymous) return new Response(null, { status: 401 });
  const jar = await cookies();
  const saved = readGoogleCookie(config.key, jar.get(googleCookie)?.value, googleConnection);
  let revoked = true;
  if (saved?.user === user.id) revoked = await revokeGoogleHealth(saved.refresh).catch(() => false);
  jar.delete(googleCookie);
  return NextResponse.redirect(new URL(`${page}?google=${revoked ? 'disconnected' : 'local-disconnect'}`, config.callback), 303);
}
