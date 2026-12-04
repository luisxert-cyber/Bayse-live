// Puts classes, moves and programmes into the member's language. The lists themselves (catalog.ts, library.ts,
// builder.ts, stages.ts) are written in English; a screen passes what it shows through one of these with its t().
// In English every function hands back exactly what it was given.
//
// The translations are ordinary dictionary phrases, listed in lib/i18n/content.ts. A move with no translation yet
// (one members cannot play because it has no demo clip) simply shows in English.
import type { Translate } from '../i18n/translate';
import type { Exercise, Workout } from './catalog';
import type { StageProgramme } from './stages';

/** A move's name, cue and easier option. */
export const moveWords = (e: Pick<Exercise, 'name' | 'cue' | 'easier'>, t: Translate) => ({ name: t(e.name), cue: t(e.cue), easier: t(e.easier) });

/** A class's name, summary and focus. Wording that was put together from parts is put together again, part by part. */
export function classWords(w: Workout, t: Translate): { name: string; summary: string; focus: string } {
  const m = w.made;
  // Built by the member: "Mat Pilates: Core + Glutes & legs"
  if (m?.areas) {
    const areas = m.areas.map((a) => t(a));
    return {
      name: `${t(m.style ?? w.focus)}: ${areas.length > 2 ? t('your mix') : areas.join(' + ')}`,
      summary: `${t(m.blurb)} ${t('Built for {areas}.', { areas: areas.join(', ').toLowerCase() })}`,
      focus: areas.join(', '),
    };
  }
  // Ready-made: the style's line, then what it uses
  if (m) return { name: t(w.name), focus: t(w.focus), summary: `${t(m.blurb)} ${m.uses?.length ? t('Uses: {kit}.', { kit: m.uses.map((u) => t(u).toLowerCase()).join(', ') }) : t('No equipment.')}` };
  // A later week of a programme class: "Week 3: 10 seconds longer on every move and a second round of 2 moves. …"
  if (w.week) {
    const longer = w.week.seconds ? t('{n} seconds longer on every move', { n: w.week.seconds }) : null;
    const round = w.week.moves === 1 ? t('a second round of 1 move') : w.week.moves > 1 ? t('a second round of {n} moves', { n: w.week.moves }) : null;
    const how = longer && round ? t('{a} and {b}', { a: longer, b: round }) : longer ?? round ?? t('the same class');
    return { name: t(w.name), focus: t(w.focus), summary: t('Week {n}: {how}. {summary}', { n: w.week.n, how, summary: t(w.week.summary) }) };
  }
  return { name: t(w.name), summary: t(w.summary), focus: t(w.focus) };
}

/** The whole class in the member's language, ready to show or to hand to the player (its own cues included). */
export const localClass = (w: Workout, t: Translate): Workout => ({
  ...w, ...classWords(w, t),
  blocks: w.blocks.map((b) => ({ ...b, ...(b.cue ? { cue: t(b.cue) } : {}), ...(b.easier ? { easier: t(b.easier) } : {}) })),
});

/** A programme page's wording. The programme's name is a brand name and stays as it is. */
export const localProgramme = (p: StageProgramme, t: Translate): StageProgramme => ({
  ...p, tagline: t(p.tagline), about: t(p.about), note: t(p.note), adapt: p.adapt?.map((line) => t(line)), stop: p.stop?.map((line) => t(line)),
});
