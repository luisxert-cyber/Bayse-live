'use client';
// Admin: recorded voice cues. One short audio file per move, plus three shared phrases, for each language.
// Recorded cues play instead of the device's built-in voice. English files sit at the top of the bucket and
// every other language in its own folder (see lib/workouts/voice.ts).
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { AVAILABLE } from '@/lib/workouts/catalog';
import { VOICE_BUCKET, VOICE_TYPES, loadVoice, resetVoice, voiceFolder } from '@/lib/workouts/voice';
import { LOCALES, LOCALE_NAMES, type Locale } from '@/lib/i18n/config';
import { dictionaryFor } from '@/lib/i18n/dictionaries';
import { makeT } from '@/lib/i18n/translate';

// What to say for the three shared lines, in each language.
const SHARED: Record<Locale, [string, string, string][]> = {
  en: [['_start', 'Start of class', 'Welcome. Let’s get started. Find your mat.'], ['_rest', 'Rest', 'Rest. Take a breath and get ready for the next move.'], ['_done', 'End of class', 'That’s it, well done. See you next time.']],
  es: [['_start', 'Start of class', 'Bienvenida. Vamos a empezar. Colócate en tu esterilla.'], ['_rest', 'Rest', 'Descansa. Respira y prepárate para el siguiente movimiento.'], ['_done', 'End of class', 'Eso es todo, bien hecho. Hasta la próxima.']],
  de: [['_start', 'Start of class', 'Willkommen. Los geht’s. Komm auf deine Matte.'], ['_rest', 'Rest', 'Pause. Atme durch und mach dich bereit für die nächste Übung.'], ['_done', 'End of class', 'Das war’s, gut gemacht. Bis zum nächsten Mal.']],
  fr: [['_start', 'Start of class', 'Bienvenue. On commence. Installe-toi sur ton tapis.'], ['_rest', 'Rest', 'Repos. Respire et prépare-toi pour le mouvement suivant.'], ['_done', 'End of class', 'C’est terminé, bravo. À la prochaine.']],
  it: [['_start', 'Start of class', 'Benvenuta. Cominciamo. Sistemati sul tappetino.'], ['_rest', 'Rest', 'Riposo. Fai un respiro e preparati al prossimo movimento.'], ['_done', 'End of class', 'Abbiamo finito, brava. Alla prossima.']],
  nl: [['_start', 'Start of class', 'Welkom. We gaan beginnen. Ga op je mat staan.'], ['_rest', 'Rest', 'Rust. Adem even en maak je klaar voor de volgende beweging.'], ['_done', 'End of class', 'Dat was het, goed gedaan. Tot de volgende keer.']],
};

export function VoiceManager() {
  const [locale, setLocale] = useState<Locale>('en');
  const [have, setHave] = useState<Map<string, string>>(new Map());
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const refresh = () => { resetVoice(); void loadVoice(locale).then(setHave); };
  useEffect(() => { resetVoice(); setHave(new Map()); void loadVoice(locale).then(setHave); }, [locale]);
  const t = makeT(dictionaryFor(locale));
  const folder = voiceFolder(locale);
  const moves = [...new Map(Object.values(AVAILABLE).map((e) => [e.move, e])).values()];
  // The script for each move is its name and cue as members see them in that language.
  const rows: [string, string, string][] = [...SHARED[locale], ...moves.map((e) => [e.move, e.name, `${t(e.name)}. ${t(e.cue)}`] as [string, string, string])];

  async function upload(key: string, f: File) {
    if (f.size > 2 * 1024 * 1024) { setMsg('Please keep each recording under 2 MB.'); return; }
    const ext = (f.name.split('.').pop() || 'mp3').toLowerCase();
    if (!VOICE_TYPES.includes(ext)) { setMsg('Use MP3, M4A, AAC or WAV.'); return; }
    setBusy(key);
    const store = createClient().storage.from(VOICE_BUCKET);
    await store.remove(VOICE_TYPES.filter((x) => x !== ext).map((x) => `${folder}${key}.${x}`));
    const { error } = await store.upload(`${folder}${key}.${ext}`, f, { upsert: true, contentType: f.type || 'audio/mpeg' });
    setBusy(null); setMsg(error ? `Upload failed: ${error.message}` : `Saved the ${LOCALE_NAMES[locale]} recording for ${key}.`); refresh();
  }
  async function remove(key: string) {
    setBusy(key);
    await createClient().storage.from(VOICE_BUCKET).remove(VOICE_TYPES.map((x) => `${folder}${key}.${x}`));
    setBusy(null); refresh();
  }
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">Voice cues</h2>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Language">
        {LOCALES.map((code) => (
          <button key={code} type="button" onClick={() => { setMsg(null); setLocale(code); }} aria-pressed={code === locale}
            className={`border px-3 py-1.5 text-xs font-bold uppercase ${code === locale ? 'border-ink bg-ink text-bg' : 'border-stone text-muted'}`}>{LOCALE_NAMES[code]}</button>
        ))}
      </div>
      <p className="max-w-[70ch] text-sm text-muted">Record each line on a phone (Voice Memos is fine), somewhere quiet, and upload it here. Recorded cues replace the phone&rsquo;s built-in voice in every class in that language. {have.size} of {rows.length} recorded in {LOCALE_NAMES[locale]}.</p>
      {msg && <p role="status" className="border border-stone px-3 py-2 text-sm">{msg}</p>}
      <ul className="divide-y divide-stone border-y border-stone">
        {rows.map(([key, label, script]) => (
          <li key={key} className="flex flex-wrap items-center gap-3 py-3 text-sm">
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{label} <span className="font-mono text-xs text-muted">{key}</span></p>
              <p className="text-muted">Say: {script}</p>
              {have.get(key) && <audio controls src={have.get(key)} className="mt-2 h-8 w-full max-w-xs" />}
            </div>
            <label className="cursor-pointer bg-ink px-3 py-1.5 text-xs font-bold uppercase text-bg">
              {busy === key ? 'Saving…' : have.has(key) ? 'Replace' : 'Upload'}
              <input type="file" accept="audio/*" className="sr-only" disabled={busy !== null} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void upload(key, f); }} />
            </label>
            {have.has(key) && <button type="button" onClick={() => remove(key)} className="text-xs text-muted underline">Remove</button>}
          </li>
        ))}
      </ul>
    </section>
  );
}
