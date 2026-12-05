import 'server-only';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { z } from 'zod';
import { shiftDay, ukToday } from '@/lib/daily/day';

export const googleScope = 'https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly';
export const googleCookie = 'bayse-google-health';
export const googleFlowCookie = 'bayse-google-health-connect';
export const googleCookieOptions = { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/' } as const;
const transport = { cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(5000) } as const;

export function googleHealthConfig() {
  const clientId = process.env.GOOGLE_HEALTH_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_HEALTH_CLIENT_SECRET;
  const callback = process.env.GOOGLE_HEALTH_REDIRECT_URI;
  const key = Buffer.from(process.env.GOOGLE_HEALTH_COOKIE_KEY ?? '', 'base64');
  return clientId && clientSecret && callback && key.length === 32 ? { clientId, clientSecret, callback, key } : null;
}

type Configuration = NonNullable<ReturnType<typeof googleHealthConfig>>;

export function sealGoogleCookie(key: Buffer, value: unknown) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, nonce);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()]);
  return Buffer.concat([nonce, cipher.getAuthTag(), encrypted]).toString('base64url');
}

export function readGoogleCookie<T>(key: Buffer, value: string | undefined, schema: z.ZodType<T>): T | null {
  if (!value || value.length > 3800) return null;
  try {
    const bytes = Buffer.from(value, 'base64url');
    const decipher = createDecipheriv('aes-256-gcm', key, bytes.subarray(0, 12));
    decipher.setAuthTag(bytes.subarray(12, 28));
    const decoded = schema.safeParse(JSON.parse(Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString('utf8')));
    return decoded.success ? decoded.data : null;
  } catch {
    return null;
  }
}

export const googleConnection = z.object({ user: z.string(), refresh: z.string().min(1).max(2100), expires: z.number() });

export async function googleTokens(config: Configuration, args: Record<string, string>) {
  const response = await fetch('https://oauth2.googleapis.com/token', {
    ...transport, method: 'POST', body: new URLSearchParams({ client_id: config.clientId, client_secret: config.clientSecret, ...args }),
  });
  const result = await response.json().catch(() => null) as { access_token?: string; refresh_token?: string; scope?: string; error?: string } | null;
  return response.ok && typeof result?.access_token === 'string' ? result : null;
}

export async function revokeGoogleHealth(token: string) {
  const response = await fetch('https://oauth2.googleapis.com/revoke', {
    ...transport, method: 'POST', body: new URLSearchParams({ token }),
  });
  return response.ok;
}

export async function wearableCalories(config: Configuration, refresh: string): Promise<number | null> {
  const tokens = await googleTokens(config, { refresh_token: refresh, grant_type: 'refresh_token' });
  if (!tokens?.access_token) throw new Error('Google connection unavailable');
  const date = (day: string) => {
    const [year, month, dayOfMonth] = day.split('-').map(Number);
    return { date: { year, month, day: dayOfMonth } };
  };
  const today = ukToday();
  const response = await fetch('https://health.googleapis.com/v4/users/me/dataTypes/active-energy-burned/dataPoints:dailyRollUp', {
    ...transport, method: 'POST',
    headers: { Authorization: `Bearer ${tokens.access_token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      range: { start: date(today), end: date(shiftDay(today, 1)) },
      windowSizeDays: 1, pageSize: 1, dataSourceFamily: 'users/me/dataSourceFamilies/google-wearables',
    }),
  });
  if (!response.ok) throw new Error('Google data unavailable');
  const result = await response.json() as { rollupDataPoints?: { activeEnergyBurned?: { kcalSum?: unknown } }[] };
  const calories = result.rollupDataPoints?.[0]?.activeEnergyBurned?.kcalSum;
  return typeof calories === 'number' && Number.isFinite(calories) && calories >= 0 ? Math.round(calories) : null;
}
