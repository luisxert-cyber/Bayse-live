import 'server-only';
import { createSign } from 'node:crypto';

export function muxPlaybackId(value: string) {
  try {
    const url = new URL(value);
    if (url.origin === 'https://player.mux.com' && !url.search && !url.hash) {
      return url.pathname.match(/^\/([A-Za-z0-9]{12,128})$/)?.[1] ?? null;
    }
  } catch {}
  return null;
}

export async function canUseSignedMuxPlayback(id: string) {
  const token = process.env.MUX_TOKEN_ID;
  const secret = process.env.MUX_TOKEN_SECRET;
  if (!token || !secret || !process.env.MUX_SIGNING_KEY_ID || !process.env.MUX_SIGNING_PRIVATE_KEY) return false;
  try {
    const response = await fetch(`https://api.mux.com/video/v1/playback-ids/${id}`, {
      headers: { Authorization: `Basic ${Buffer.from(`${token}:${secret}`).toString('base64')}` },
      cache: 'no-store', signal: AbortSignal.timeout(5000), redirect: 'error',
    });
    if (!response.ok) return false;
    const result = await response.json() as { data?: { policy?: unknown; object?: { type?: unknown } } };
    return result.data?.policy === 'signed' && result.data.object?.type === 'asset';
  } catch {
    return false;
  }
}

export function signedMuxEmbed(id: string, minutes: number): string | null {
  const kid = process.env.MUX_SIGNING_KEY_ID;
  const key = process.env.MUX_SIGNING_PRIVATE_KEY;
  if (!kid || !key) return null;
  try {
    const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid })).toString('base64url');
    const payload = Buffer.from(JSON.stringify({ sub: id, aud: 'v', kid, exp: Math.floor(Date.now() / 1000) + (minutes + 15) * 60 })).toString('base64url');
    const unsigned = `${header}.${payload}`;
    const signature = createSign('RSA-SHA256').update(unsigned).sign(Buffer.from(key, 'base64'), 'base64url');
    const url = new URL(`https://player.mux.com/${id}`);
    url.searchParams.set('playback-token', `${unsigned}.${signature}`);
    return url.toString();
  } catch {
    return null;
  }
}
