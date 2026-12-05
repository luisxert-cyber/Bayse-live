'use client';
// Interactive timer workout: illustrated instructor, countdown ring, rest breaks, next up,
// optional voice cues (speech synthesis) and beeps for the last three seconds.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { MoveMedia } from './MoveMedia';
import { loadVoice } from '@/lib/workouts/voice';
import { EXERCISES, workoutMinutes, type Workout } from '@/lib/workouts/catalog';
import { buttonClass } from '@/components/ui';
import { useI18n } from '@/lib/i18n/client';
import { HTML_LANG } from '@/lib/i18n/config';
import { classWords, moveWords } from '@/lib/workouts/wording';

// `cue` and `easier` are set when the class has its own wording for a move (for example in pregnancy).
type Step = { kind: 'work' | 'rest'; ex: string; seconds: number; cue?: string; easier?: string };

function beep(ctx: AudioContext | null, high = false) {
  if (!ctx) return;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.frequency.value = high ? 880 : 520; g.gain.value = 0.08;
  o.connect(g).connect(ctx.destination); o.start(); o.stop(ctx.currentTime + (high ? 0.35 : 0.12));
}
// Prefer the most natural-sounding voice the device has: neural/"Natural" (Edge, Windows), Premium/Enhanced
// (iPhone, Mac, when downloaded), Google's online voices (Chrome), then any British woman's voice.
const FEMALE = /(female|woman|serena|kate|stephanie|martha|sonia|libby|maisie|hazel|susan|fiona|moira|tessa|karen|samantha|victoria|allison|ava|zira|amy|emma|olivia|jenny|aria|ava)/i;
const MALE = /(\bmale\b|daniel|arthur|oliver|george|ryan|thomas|alex|fred|rishi|aaron|guy|david|mark|james|liam)/i;
const QUALITY = (n: string) => (/natural|neural/i.test(n) ? 6 : /premium/i.test(n) ? 5 : /enhanced/i.test(n) ? 4 : /google/i.test(n) ? 3 : /siri/i.test(n) ? 3 : 0);
// The voice has to speak the language the cues are written in, so one is chosen per language ("en-GB", "es-ES"…).
// If the device has no voice for that language, none is chosen and the browser is left to find one for it.
let chosen: Record<string, SpeechSynthesisVoice | null> = {};
function pickVoice(lang: string): SpeechSynthesisVoice | null {
  if (chosen[lang]) return chosen[lang];
  const vs = window.speechSynthesis.getVoices();
  if (!vs.length) return null;
  const [language, region] = lang.toLowerCase().split('-');
  const tag = (v: SpeechSynthesisVoice) => v.lang.toLowerCase().replace('_', '-');
  const score = (v: SpeechSynthesisVoice) =>
    (tag(v) === `${language}-${region}` ? 20 : language === 'en' && /^en-(ie|au)$/.test(tag(v)) ? 8 : 0)
    + QUALITY(v.name) * 10 + (FEMALE.test(v.name) ? 15 : 0) - (MALE.test(v.name.replace(/female/i, '')) ? 60 : 0) + (v.localService ? 0 : 2);
  chosen[lang] = vs.filter((v) => tag(v).split('-')[0] === language).sort((x, y) => score(y) - score(x))[0] ?? null;
  return chosen[lang];
}
let rec: HTMLAudioElement | null = null;
/** Play a recorded cue if there is one; returns false so the caller can fall back to the built-in voice. */
function playRecorded(urls: Map<string, string>, keys: string[], on: boolean): boolean {
  if (!on) return false;
  const list = keys.map((k) => urls.get(k)).filter(Boolean) as string[];
  if (!list.length) return false;
  try {
    window.speechSynthesis?.cancel();
    rec?.pause();
    let n = 0;
    const next = () => { if (n >= list.length) return; rec = new Audio(list[n++]); rec.onended = next; void rec.play().catch(() => {}); };
    next();
    return true;
  } catch { return false; }
}
function stopRecorded() { try { rec?.pause(); } catch { /* ignore */ } }

function say(text: string, on: boolean, lang = 'en-GB') {
  if (!on || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const v = pickVoice(lang);
    if (v) { u.voice = v; u.lang = v.lang; } else u.lang = lang;
    u.rate = 0.95; u.pitch = 1.0;
    window.speechSynthesis.speak(u);
  } catch { /* voice is optional */ }
}

export function WorkoutPlayer({ workout, onComplete, exitHref, exitLabel, onExit }: { workout: Workout; onComplete?: () => Promise<boolean | void> | boolean | void; exitHref: string; exitLabel?: string; onExit?: () => void }) {
  const { t, locale } = useI18n();
  // Cues are spoken in the member's language: a recording in that language where there is one (lib/workouts/voice.ts),
  // otherwise the device's own voice reads the translated cue.
  const lang = HTML_LANG[locale];
  const move = (key: string) => ({ ...EXERCISES[key], ...moveWords(EXERCISES[key], t) });
  const name = classWords(workout, t).name;
  const steps = useMemo<Step[]>(() => workout.blocks.flatMap((b, i) => {
    const s: Step[] = [{ kind: 'work', ex: b.ex, seconds: b.seconds, cue: b.cue, easier: b.easier }];
    if (i < workout.blocks.length - 1 && workout.rest > 0) s.push({ kind: 'rest', ex: workout.blocks[i + 1].ex, seconds: workout.rest });
    return s;
  }), [workout]);

  const [started, setStarted] = useState(false);
  const [paused, setPaused] = useState(false);
  const [i, setI] = useState(0);
  const [left, setLeft] = useState(steps[0].seconds);
  const [done, setDone] = useState(false);
  const [completion, setCompletion] = useState<'pending' | 'saved' | 'failed' | 'local'>('pending');
  const [voice, setVoice] = useState(true);
  const [recorded, setRecorded] = useState<Map<string, string>>(new Map());
  useEffect(() => { void loadVoice(locale).then(setRecorded); }, [locale]);
  const [sound, setSound] = useState(true);
  const audio = useRef<AudioContext | null>(null);
  const saved = useRef(false);

  const step = steps[i];
  const ex = move(step.ex);
  const cue = step.cue ? t(step.cue) : ex.cue;
  const easier = step.easier ? t(step.easier) : ex.easier;
  const nextWork = steps.slice(i + 1).find((s) => s.kind === 'work');
  const totalLeft = steps.slice(i + 1).reduce((n, s) => n + s.seconds, 0) + left;

  const go = useCallback((to: number) => {
    if (to >= steps.length) { setDone(true); if (!playRecorded(recorded, ['_done'], voice)) say(t('Workout complete. Well done.'), voice, lang); return; }
    const s = steps[Math.max(0, to)];
    setI(Math.max(0, to)); setLeft(s.seconds);
    const e = move(s.ex);
    // A recorded cue is the general wording for the move, so a class with its own wording is always read out instead.
    const played = s.kind === 'rest' ? playRecorded(recorded, ['_rest'], voice) : s.cue ? false : playRecorded(recorded, [e.move], voice);
    if (!played) say(s.kind === 'rest' ? t('Rest. Next, {name}.', { name: e.name }) : `${e.name}. ${s.cue ? t(s.cue) : e.cue}`, voice, lang);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `move` and `t` only change with the language
  }, [steps, voice, recorded, lang]);

  useEffect(() => {
    if (!started || paused || done) return;
    const id = setInterval(() => {
      setLeft((l) => {
        if (l <= 4 && l > 1 && sound) beep(audio.current);
        if (l <= 1) { if (sound) beep(audio.current, true); setTimeout(() => go(i + 1), 0); return 0; }
        return l - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [started, paused, done, i, go, sound]);

  useEffect(() => {
    if (!done || saved.current || !onComplete) return;
    saved.current = true;
    void Promise.resolve().then(onComplete).then(
      (result) => setCompletion(result === true ? 'saved' : result === false ? 'failed' : 'local'),
      () => setCompletion('failed'),
    );
  }, [done, onComplete]);

  // Keep the screen awake during a workout where the browser allows it.
  useEffect(() => {
    if (!started || done) return;
    let lock: { release: () => Promise<void> } | null = null;
    (navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock?.request('screen').then((l) => { lock = l; }).catch(() => {});
    return () => { lock?.release().catch(() => {}); };
  }, [started, done]);

  // Stop talking if the player is closed mid-class.
  useEffect(() => () => { stopRecorded(); try { window.speechSynthesis?.cancel(); } catch { /* optional */ } }, []);

  // Voices load asynchronously in some browsers.
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const load = () => { chosen = {}; pickVoice(lang); };
    window.speechSynthesis.addEventListener?.('voiceschanged', load);
    load();
    return () => window.speechSynthesis.removeEventListener?.('voiceschanged', load);
  }, [lang]);

  const begin = () => {
    try { audio.current = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)(); } catch { audio.current = null; }
    setStarted(true);
    const first = move(steps[0].ex);
    const own = steps[0].cue;
    if (own || !playRecorded(recorded, ['_start', first.move].filter((k) => recorded.has(k)), voice)) say(`${t('{workout}. First up, {name}.', { workout: name, name: first.name })} ${own ? t(own) : first.cue}`, voice, lang);
  };

  const pct = step.seconds ? 1 - left / step.seconds : 0;
  const R = 52, C = 2 * Math.PI * R;
  const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

  if (done) {
    const saving = !!onComplete && completion === 'pending';
    const doneLabel = exitLabel ?? t('Done');
    return (
      <div className="rounded-3xl border border-stone bg-surface p-6 text-center">
        <p className="eyebrow">{t('Workout complete')}</p>
        <h2 className="mt-2 text-[32px]">{t('Well done!')}</h2>
        <p className="mt-2 text-muted">{name} · {t('{n} minutes', { n: workoutMinutes(workout) })}</p>
        {onComplete && completion !== 'local' && (
          <p role="status" className="mt-1 text-sm text-muted">
            {saving ? t('Saving…') : completion === 'failed' ? t('We couldn’t save this workout to your progress.') : t('added to your weekly progress')}
          </p>
        )}
        <div className="mx-auto mt-4 max-w-[320px] overflow-hidden rounded-2xl"><MoveMedia move="childs" /></div>
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          {saving || onExit ? <button type="button" disabled={saving} onClick={onExit} className={buttonClass('primary')}>{doneLabel}</button> : <Link href={exitHref} className={buttonClass('primary')}>{doneLabel}</Link>}
          <button type="button" disabled={saving} onClick={() => { saved.current = false; setCompletion('pending'); setDone(false); setStarted(false); setI(0); setLeft(steps[0].seconds); }} className={buttonClass('secondary')}>{t('Do it again')}</button>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-3xl border border-stone bg-surface p-4 sm:p-6">
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="font-semibold">{step.kind === 'rest' ? t('Rest') : t('Move {n} of {total}', { n: steps.slice(0, i + 1).filter((s) => s.kind === 'work').length, total: workout.blocks.length })}</span>
        <span className="text-muted">{t('{time} left', { time: mmss(totalLeft) })}</span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-stone"><div className="h-full rounded-full bg-ink transition-[width]" style={{ width: `${((i + pct) / steps.length) * 100}%` }} /></div>

      <div className="relative mt-3 overflow-hidden rounded-2xl bg-bg">
        <MoveMedia move={step.kind === 'rest' ? 'childs' : ex.move} playing={started && !paused} className="block w-full" />
        {step.kind === 'rest' && <span className="absolute left-3 top-3 rounded-full bg-ink px-3 py-1 text-xs font-bold text-bg">{t('Rest · next {name}', { name: ex.name })}</span>}
      </div>

      <div className="mt-4 flex items-center gap-4">
        <svg viewBox="0 0 120 120" className="h-24 w-24 shrink-0" aria-hidden>
          <circle cx="60" cy="60" r={R} fill="none" stroke="rgb(var(--stone))" strokeWidth="9" />
          <circle cx="60" cy="60" r={R} fill="none" stroke="rgb(var(--ink))" strokeWidth="9" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - pct)} transform="rotate(-90 60 60)" style={{ transition: 'stroke-dashoffset 1s linear' }} />
          <text x="60" y="68" textAnchor="middle" fontSize="28" fontWeight="800" fill="rgb(var(--ink))">{left}</text>
        </svg>
        <div className="min-w-0" aria-live="polite">
          <h2 className="text-[24px] leading-tight">{step.kind === 'rest' ? t('Breathe') : ex.name}</h2>
          <p className="mt-1 text-sm">{step.kind === 'rest' ? t('Get ready for {name}.', { name: ex.name }) : cue}</p>
          {step.kind === 'work' && <p className="mt-1 text-xs text-muted">{t('Easier:')} {easier}</p>}
        </div>
      </div>

      {nextWork && step.kind === 'work' && <p className="mt-3 text-sm text-muted">{t('Next up:')} <span className="font-semibold text-ink">{t(EXERCISES[nextWork.ex].name)}</span></p>}

      <div className="mt-5 flex flex-wrap items-center gap-2">
        {!started
          ? <button type="button" onClick={begin} className={`${buttonClass("primary")} flex-1 whitespace-nowrap`}>{t('Start workout')}</button>
          : <button type="button" onClick={() => { setPaused((p) => !p); if (!paused) { window.speechSynthesis?.cancel(); stopRecorded(); } }} className={`${buttonClass('primary')} flex-1`}>{paused ? t('Resume') : t('Pause')}</button>}
        <button type="button" onClick={() => go(i - 1)} disabled={!started || i === 0} className={buttonClass('secondary')} aria-label={t('Previous')}>{t('‹ Back')}</button>
        <button type="button" onClick={() => go(i + 1)} disabled={!started} className={buttonClass('secondary')} aria-label={t('Skip')}>{t('Skip ›')}</button>
      </div>
      <div className="mt-3 flex gap-4 text-sm text-muted">
        <label className="flex items-center gap-2"><input type="checkbox" checked={voice} onChange={(e) => setVoice(e.target.checked)} className="h-4 w-4 accent-ink" />{t('Voice cues')}</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={sound} onChange={(e) => setSound(e.target.checked)} className="h-4 w-4 accent-ink" />{t('Beeps')}</label>
      </div>
      <p className="mt-4 text-xs text-muted">{t('Stop if anything hurts. If you are pregnant, postnatal or injured, check with your doctor or physio first.')}</p>
    </div>
  );
}
