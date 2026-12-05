import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/admin';
import { ukToday } from '@/lib/daily/day';

const challenge = z.object({ plainToken: z.string().min(1).max(128) });
const recording = z.object({
  account_id: z.string(),
  object: z.object({
    id: z.union([z.number(), z.string()]).transform(String).pipe(z.string().regex(/^\d{9,12}$/)),
    uuid: z.string().min(1).max(128),
    start_time: z.string().datetime(),
    recording_files: z.array(z.object({ file_type: z.string(), recording_type: z.string().optional(), status: z.string().optional() })),
  }),
});

export async function POST(request: Request) {
  const secret = process.env.ZOOM_RECORDING_WEBHOOK_SECRET;
  const account = process.env.ZOOM_S2S_ACCOUNT_ID;
  if (!secret || !account) return new Response(null, { status: 503 });
  const raw = await request.text();
  let event: { event?: unknown; payload?: unknown };
  try {
    const input: unknown = JSON.parse(raw);
    if (!input || typeof input !== 'object') return new Response(null, { status: 400 });
    event = input;
  } catch {
    return new Response(null, { status: 400 });
  }

  if (event.event === 'endpoint.url_validation') {
    const token = challenge.safeParse(event.payload);
    if (!token.success) return new Response(null, { status: 400 });
    const plainToken = token.data.plainToken;
    return NextResponse.json({ plainToken, encryptedToken: createHmac('sha256', secret).update(plainToken).digest('hex') });
  }
  const stamp = request.headers.get('x-zm-request-timestamp') ?? '';
  const signature = request.headers.get('x-zm-signature') ?? '';
  if (!/^\d{10}$/.test(stamp) || Math.abs(Date.now() / 1000 - Number(stamp)) > 300 || !/^v0=[a-f0-9]{64}$/.test(signature)) {
    return new Response(null, { status: 401 });
  }
  const expected = createHmac('sha256', secret).update(`v0:${stamp}:${raw}`).digest('hex');
  if (!timingSafeEqual(Buffer.from(signature.slice(3)), Buffer.from(expected))) return new Response(null, { status: 401 });
  if (event.event !== 'recording.completed') return new Response(null, { status: 204 });
  const parsed = recording.safeParse(event.payload);
  if (!parsed.success) return new Response(null, { status: 400 });
  const { account_id, object } = parsed.data;
  if (account_id !== account) return new Response(null, { status: 403 });
  if (!object.recording_files.some((file) => file.file_type === 'MP4' && file.status === 'completed')) return new Response(null, { status: 204 });

  const db = createAdminClient();
  const { data: links, error: lookupError } = await db.from('live_class_links').select('class_id,live_classes(name,minutes)').eq('zoom_meeting_id', object.id).limit(2);
  if (lookupError) return new Response(null, { status: 503 });
  const klass = links?.length === 1 ? links[0].live_classes as unknown as { name: string; minutes: number } | null : null;
  if (!klass || typeof klass.name !== 'string') return new Response(null, { status: 204 });
  const day = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', dateStyle: 'medium' }).format(new Date(object.start_time));
  const slug = `live-replay-${links![0].class_id}-${ukToday(new Date(object.start_time))}-${createHash('sha256').update(object.uuid).digest('hex').slice(0, 16)}`;
  const { error } = await db.from('video_classes').upsert({
    slug, title: `${klass.name} · ${day}`.slice(0, 80), minutes: klass.minutes, status: 'draft', free: false,
  }, { onConflict: 'slug', ignoreDuplicates: true });
  return new Response(null, { status: error ? 503 : 204 });
}
