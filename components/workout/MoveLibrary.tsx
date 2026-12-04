'use client';
// Browse every move: search, filter by style, area and equipment, tap to see it animated with cues.
import { useMemo, useState } from 'react';
import { AVAILABLE as EXERCISES, EXERCISES as EVERY_MOVE, type Area, type Exercise, type Style } from '@/lib/workouts/catalog';
import { AREA_LABELS, STYLES, EQUIPMENT_LABELS, type Equipment } from '@/lib/workouts/builder';
import { MoveThumb } from './MoveThumb';
import { MoveMedia } from './MoveMedia';
import { useI18n } from '@/lib/i18n/client';
import { moveWords } from '@/lib/workouts/wording';

const LEVEL = ['', 'Beginner', 'Intermediate', 'Advanced'];
const Chip = ({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) => (
  <button type="button" aria-pressed={on} onClick={onClick} className="min-h-[34px] shrink-0 rounded-full border border-stone bg-surface px-3 text-sm aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:font-bold aria-pressed:text-bg">{children}</button>
);

export function MoveLibrary() {
  const { t } = useI18n();
  // Names, cues and easier options in the member's language, so the list sorts and searches in it too.
  const all = useMemo(() => Object.values(EXERCISES).map((e) => ({ ...e, ...moveWords(e, t) })).sort((a, b) => a.name.localeCompare(b.name)), [t]);
  const [q, setQ] = useState('');
  const [style, setStyle] = useState<Style | 'all'>('all');
  const [area, setArea] = useState<Area | 'all'>('all');
  const [eq, setEq] = useState<Equipment | 'none' | 'all'>('all');
  const [open, setOpen] = useState<string | null>(null);
  // Moves that are written and coached but whose demo has not been filmed yet. Shown as "Available soon".
  const soonAll = useMemo(() => Object.values(EVERY_MOVE).filter((e) => !(e.key in EXERCISES)).map((e) => ({ ...e, name: t(e.name) })).sort((a, b) => a.name.localeCompare(b.name)), [t]);
  const matches = (e: Exercise) =>
    (style === 'all' || (e.styles ?? []).includes(style)) &&
    (area === 'all' || e.areas.includes(area)) &&
    (eq === 'all' || (eq === 'none' ? !e.prop : e.prop === eq)) &&
    (!q || e.name.toLowerCase().includes(q.toLowerCase()));
  const shown = all.filter(matches);
  const soon = soonAll.filter(matches);
  const sel = open ? EXERCISES[open] : null;

  return (
    <div className="space-y-4">
      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Search {n} moves', { n: all.length + soonAll.length })} aria-label={t('Search moves')} className="min-h-[44px] w-full rounded-[10px] border border-stone bg-surface px-3 text-base" />
      <div className="flex gap-2 overflow-x-auto pb-1"><Chip on={style === 'all'} onClick={() => setStyle('all')}>{t('All styles')}</Chip>{(Object.keys(STYLES) as Style[]).map((s) => <Chip key={s} on={style === s} onClick={() => setStyle(s)}>{t(STYLES[s].label)}</Chip>)}</div>
      <div className="flex gap-2 overflow-x-auto pb-1"><Chip on={area === 'all'} onClick={() => setArea('all')}>{t('All areas')}</Chip>{(Object.keys(AREA_LABELS) as Area[]).map((a) => <Chip key={a} on={area === a} onClick={() => setArea(a)}>{t(AREA_LABELS[a])}</Chip>)}</div>
      <div className="flex gap-2 overflow-x-auto pb-1"><Chip on={eq === 'all'} onClick={() => setEq('all')}>{t('Any kit')}</Chip><Chip on={eq === 'none'} onClick={() => setEq('none')}>{t('Mat only')}</Chip>{(Object.keys(EQUIPMENT_LABELS) as Equipment[]).map((k) => <Chip key={k} on={eq === k} onClick={() => setEq(k)}>{t(EQUIPMENT_LABELS[k])}</Chip>)}</div>
      <p className="text-sm text-muted">{shown.length === 1 ? t('1 move ready now') : t('{n} moves ready now', { n: shown.length })}{soon.length ? ` · ${t('{n} more available soon', { n: soon.length })}` : ''}</p>

      {sel && (
        <div className="rounded-3xl border border-ink bg-surface p-4">
          <div className="flex items-start justify-between gap-3">
            <div><p className="font-display text-xl font-extrabold uppercase leading-tight">{sel.name}</p><p className="text-sm text-muted">{t(LEVEL[sel.level])} · {sel.areas.map((a) => t(AREA_LABELS[a])).join(', ')}</p></div>
            <button type="button" onClick={() => setOpen(null)} aria-label={t('Close')} className="grid h-9 w-9 place-items-center rounded-full border border-stone">✕</button>
          </div>
          <div className="mt-3 rounded-2xl bg-bg"><MoveMedia move={sel.move} className="block w-full" /></div>
          <p className="mt-3 text-sm">{sel.cue}</p>
          <p className="mt-1 text-xs text-muted">{t('Easier:')} {sel.easier}</p>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {shown.map((e) => (
          <button key={e.key} type="button" onClick={() => { setOpen(e.key); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className="rounded-2xl border border-stone bg-surface p-2 text-left hover:border-ink">
            <div className="rounded-xl bg-bg"><MoveThumb move={e.move} t={0.75} className="block w-full" /></div>
            <p className="mt-1.5 text-sm font-semibold leading-tight">{e.name}</p>
            <p className="text-xs text-muted">{LEVEL[e.level]}</p>
          </button>
        ))}
      </div>

      {soon.length > 0 && (
        <section className="space-y-2 pt-4" data-moves-soon>
          <h2 className="text-sm font-bold uppercase tracking-[0.1em]">{t('Available soon')}</h2>
          <p className="text-sm text-muted">{t('These moves are being filmed with BAYSE instructors. Each one joins the library and the workout builder as soon as its demo is ready.')}</p>
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            {soon.map((e) => (
              <li key={e.key} className="border border-dashed border-stone p-3 text-muted">
                <p className="text-sm font-semibold leading-tight">{e.name}</p>
                <p className="mt-0.5 text-xs">{LEVEL[e.level]}</p>
                <p className="mt-2 text-[10px] font-bold uppercase tracking-[0.1em]">{t('Available soon')}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
