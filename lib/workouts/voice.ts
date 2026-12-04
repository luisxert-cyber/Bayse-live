'use client';
// Recorded voice cues from the "move-voice" bucket: <move>.mp3 (or .m4a/.wav/.aac) for each move, and the shared
// phrases _start, _rest and _done. English recordings sit at the top of the bucket; every other language has its
// own folder ("es/bridge.mp3"). Loaded once per language per page. Where a language has no recording for a line,
// the player reads it with the device's built-in voice instead.
import { createClient } from '@/lib/supabase/client';

export const VOICE_BUCKET = 'move-voice';
export const VOICE_TYPES = ['mp3', 'm4a', 'wav', 'aac'];
/** Where a language's recordings live in the bucket: '' for English, 'es/' for Spanish and so on. */
export const voiceFolder = (locale: string) => (locale === 'en' ? '' : `${locale}/`);

const cache: Record<string, Promise<Map<string, string>>> = {};

export function loadVoice(locale = 'en'): Promise<Map<string, string>> {
  cache[locale] ??= (async () => {
    const map = new Map<string, string>();
    try {
      const folder = voiceFolder(locale);
      const store = createClient().storage.from(VOICE_BUCKET);
      const { data } = await store.list(folder.replace(/\/$/, ''), { limit: 1000 });
      for (const f of data ?? []) {
        const m = /^([a-z0-9_-]+)\.(mp3|m4a|wav|aac)$/i.exec(f.name);
        if (m) map.set(m[1].toLowerCase(), `${store.getPublicUrl(`${folder}${f.name}`).data.publicUrl}?v=${encodeURIComponent(f.updated_at ?? '')}`);
      }
    } catch { /* built-in voice is the fallback */ }
    return map;
  })();
  return cache[locale];
}
export const resetVoice = () => { for (const key of Object.keys(cache)) delete cache[key]; };
