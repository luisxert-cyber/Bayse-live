'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useI18n } from '@/lib/i18n/client';
import { classHref, DURATIONS, filterClasses, type ClassEntry } from '@/lib/workouts/class-finder';
import { setClassSaved } from '@/app/(member)/train/save';
import { buttonClass } from '@/components/ui/Button';

const PAGE_SIZE = 9;
const INITIAL_FILTERS = { query: '', duration: '', style: '', level: '', matOnly: false };
const fieldClass = 'mt-1 block min-h-tap w-full rounded-none border border-stone bg-bg px-3 text-base text-ink focus:border-ink';

export function ClassFinder({ entries, initialSaved, savedOnly, short, canWatch }: {
  entries: ClassEntry[];
  initialSaved: string[] | null;
  savedOnly: boolean;
  short: boolean;
  canWatch: boolean;
}) {
  const { t } = useI18n();
  const [filters, setFilters] = useState({ ...INITIAL_FILTERS, duration: short ? 'short' : '' });
  const [saved, setSaved] = useState(() => new Set(initialSaved));
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const [limit, setLimit] = useState(PAGE_SIZE);

  const source = savedOnly ? entries.filter((entry) => saved.has(entry.key)) : entries;
  const styles = [...new Set(entries.map((entry) => entry.style))].sort();
  const levels = [...new Set(entries.map((entry) => entry.level))];
  const results = filterClasses(source, filters);

  function setFilter<K extends keyof typeof INITIAL_FILTERS>(field: K, value: (typeof INITIAL_FILTERS)[K]) {
    setFilters((current) => ({ ...current, [field]: value }));
    setLimit(PAGE_SIZE);
  }

  async function toggleSave(entry: ClassEntry) {
    const next = !saved.has(entry.key);
    setPending(entry.key);
    setError(false);
    try {
      if (!(await setClassSaved(entry.key, next))) {
        setError(true);
        return;
      }
      setSaved((current) => {
        const updated = new Set(current);
        if (next) updated.add(entry.key);
        else updated.delete(entry.key);
        return updated;
      });
    } catch {
      setError(true);
    } finally {
      setPending(null);
    }
  }

  const tabs = [
    { href: '/train#library', label: t('All classes'), active: !savedOnly },
    { href: '/train?view=saved#library', label: t('Saved classes'), active: savedOnly },
  ];

  return (
    <section id="library" aria-labelledby="library-title" className="scroll-mt-16 space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 id="library-title" className="text-[26px]">{t('Class library')}</h2>
        <nav aria-label={t('Class library')} className="flex min-w-0 flex-wrap gap-1">
          {tabs.map(({ href, label, active }) => (
            <Link key={href} href={href} scroll={false} aria-current={active ? 'page' : undefined} className={`${buttonClass(active ? 'solid' : 'secondary')} !px-3 !text-xs`}>{label}</Link>
          ))}
        </nav>
      </div>

      {(source.length > 0 || !savedOnly) && (
        <div className="space-y-3 border border-stone bg-surface p-4 sm:p-5">
          <label className="block text-sm font-medium">
            {t('Search classes')}
            <input className={fieldClass} type="search" value={filters.query} maxLength={100} onChange={(event) => setFilter('query', event.target.value)} placeholder={t('Class, instructor or focus')} />
          </label>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <label className="min-w-0 text-sm font-medium">{t('Duration')}
              <select className={fieldClass} value={filters.duration} onChange={(event) => setFilter('duration', event.target.value)}>
                <option value="">{t('Any length')}</option>
                {Object.entries(DURATIONS).map(([key, label]) => <option key={key} value={key}>{t(label)}</option>)}
              </select>
            </label>
            <label className="min-w-0 text-sm font-medium">{t('Style')}
              <select className={fieldClass} value={filters.style} onChange={(event) => setFilter('style', event.target.value)}>
                <option value="">{t('All styles')}</option>
                {styles.map((style) => <option key={style}>{style}</option>)}
              </select>
            </label>
            <label className="min-w-0 text-sm font-medium">{t('Level')}
              <select className={fieldClass} value={filters.level} onChange={(event) => setFilter('level', event.target.value)}>
                <option value="">{t('Any level')}</option>
                {levels.map((level) => <option key={level}>{level}</option>)}
              </select>
            </label>
            <label className="flex min-w-0 cursor-pointer items-center gap-2 self-end border border-stone bg-bg px-3 py-2 text-sm font-medium md:min-h-tap">
              <input type="checkbox" className="h-4 w-4 shrink-0" checked={filters.matOnly} onChange={(event) => setFilter('matOnly', event.target.checked)} />
              {t('Mat or no equipment')}
            </label>
          </div>
        </div>
      )}

      {error && <p role="alert" className="border border-stone p-3 text-sm">{t('Could not save your change. Please try again.')}</p>}

      {results.length > 0 ? (
        <>
          <p role="status" className="text-sm text-muted">{results.length === 1 ? t('1 class') : t('{n} classes', { n: results.length })}</p>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {results.slice(0, limit).map((entry) => {
              const isSaved = saved.has(entry.key);
              const locked = !entry.free && !canWatch;
              const format = entry.key.startsWith('video:') ? t('Filmed class') : t('Guided workout');
              return (
                <li key={entry.key} className="group relative border border-stone bg-surface hover:border-muted">
                  <Link href={locked ? '/you/membership' : classHref(entry.key)} className="block h-full" data-video-class={entry.key.startsWith('video:') ? '' : undefined}>
                    <div className="relative aspect-[2/1] overflow-hidden bg-bg">
                      <img src={entry.image ?? '/images/studio-movement.webp'} alt="" loading="lazy" className="h-full w-full object-cover transition group-hover:scale-[1.025]" />
                      <span className="absolute bottom-2 left-2 bg-black/90 px-2 py-1 text-xs font-bold text-white">{t('{n} min', { n: entry.minutes })}</span>
                    </div>
                    <div className="space-y-1 px-4 py-3">
                      <p className="text-xs font-medium text-muted">{format} · {entry.style} · {entry.level}</p>
                      <h3 className="text-lg font-bold leading-tight">{entry.title}</h3>
                      {entry.instructor && <p className="text-sm text-muted">{entry.instructor}</p>}
                      {entry.equipment.length > 0 && <p className="text-xs text-muted">{entry.equipment.map((item) => t(item)).join(' · ')}</p>}
                      {locked && <p className="text-xs font-bold">{t('Membership required')}</p>}
                    </div>
                  </Link>
                  {initialSaved !== null && (
                    <button type="button" aria-label={t('Save {name}', { name: entry.title })} aria-pressed={isSaved} disabled={pending !== null} onClick={() => toggleSave(entry)} className="absolute right-2 top-2 grid h-11 w-11 place-items-center rounded-full border border-white/40 bg-black/90 text-white hover:bg-black disabled:opacity-70">
                      <svg aria-hidden viewBox="0 0 24 24" fill={isSaved ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.7" className="h-5 w-5"><path d="M6 4h12v16l-6-4-6 4z" strokeLinejoin="round" /></svg>
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
          {results.length > limit && <button type="button" className={buttonClass('secondary')} onClick={() => setLimit((current) => current + PAGE_SIZE)}>{t('Show more classes')}</button>}
        </>
      ) : (
        <div role="status" className="space-y-3 border border-dashed border-stone p-5 text-sm text-muted">
          {savedOnly && !source.length ? (
            <>
              <p>{initialSaved === null ? t('Saved classes are unavailable right now.') : t('Save a class to find it here next time.')}</p>
              <Link href="/train#library" scroll={false} className="inline-flex min-h-tap items-center font-semibold text-ink underline">{t('Browse classes')}</Link>
            </>
          ) : (
            <>
              <p>{t('No classes match these filters.')}</p>
              <button type="button" onClick={() => { setFilters(INITIAL_FILTERS); setLimit(PAGE_SIZE); }} className="min-h-tap font-semibold text-ink underline">{t('Clear filters')}</button>
            </>
          )}
        </div>
      )}
    </section>
  );
}
