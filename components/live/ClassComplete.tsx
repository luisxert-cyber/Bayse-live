'use client';
import { useState } from 'react';
import { Wordmark } from '@/components/ui/Wordmark';

/** The screen after a class: "Class complete", a star rating, and the next live class. */
export function ClassComplete({ session, name, next, rejoinHref, upsell = null }: { session: string; name: string; next: { name: string; when: string } | null; rejoinHref: string | null; upsell?: { text: string; cta: string; href: string } | null }) {
  const [stars, setStars] = useState(0);
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'failed'>('idle');

  async function rate(n: number) {
    if (state === 'saving') return;
    setStars(n);
    setState('saving');
    try {
      const res = await fetch('/api/live/rate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ session, stars: n }), credentials: 'same-origin' });
      const json = (await res.json().catch(() => null)) as { ok?: boolean } | null;
      setState(res.ok && json?.ok ? 'saved' : 'failed');
    } catch { setState('failed'); }
  }

  return (
    <main className="live-room flex min-h-dvh flex-col" style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }} data-live-room="complete">
      <div className="flex h-[56px] shrink-0 items-center border-b border-stone px-5"><Wordmark className="h-4 sm:h-5" /></div>
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-6 py-10 text-center">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[rgb(var(--blush))]">{name}</p>
        <h1 className="mt-3 text-4xl leading-tight">Class complete</h1>
        <p className="mt-3 text-muted">Well done for showing up today.</p>

        <div className="mt-10">
          <p className="text-sm font-semibold">How was your class?</p>
          <div className="mt-3 flex justify-center gap-2" role="group" aria-label="Rate this class out of 5">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} type="button" onClick={() => void rate(n)} aria-label={`${n} star${n === 1 ? '' : 's'}`} aria-pressed={stars === n}
                className={`flex h-12 w-12 items-center justify-center text-3xl leading-none ${n <= stars ? 'text-[rgb(var(--blush))]' : 'text-stone'}`} data-star={n}>★</button>
            ))}
          </div>
          <p className="mt-2 min-h-[1.25rem] text-xs text-muted" role="status">
            {state === 'saved' ? 'Thank you. Your rating is saved.' : state === 'failed' ? 'We could not save your rating. Try again in a moment.' : state === 'saving' ? 'Saving…' : ''}
          </p>
        </div>

        {upsell && (
          // After a single class: the way into Inner Circle (the free trial, for anyone who has not had one).
          <div className="mt-8 border border-stone p-5" data-upsell>
            <p className="text-lg font-semibold">{upsell.text}</p>
            <p className="mt-1 text-sm text-muted">Inner Circle includes every live class, on-demand Pilates and a personal plan.</p>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href={upsell.href} className="mt-4 inline-flex min-h-[52px] w-full items-center justify-center bg-[rgb(var(--blush))] px-6 text-sm font-bold uppercase tracking-[0.04em] text-[rgb(var(--bg))]">{upsell.cta}</a>
          </div>
        )}

        <div className="mt-8 border-t border-stone pt-6">
          {next ? (
            <>
              <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted">Next live class</p>
              <p className="mt-1 text-lg font-semibold">{next.name}</p>
              <p className="text-sm text-muted">{next.when}</p>
            </>
          ) : <p className="text-sm text-muted">See what is coming up on the timetable.</p>}
          {/* Plain links: a full page load back into the member app. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/live" className={`mt-4 inline-flex min-h-[52px] w-full items-center justify-center px-6 text-sm font-bold uppercase tracking-[0.04em] ${upsell ? 'border border-stone' : 'bg-[rgb(var(--blush))] text-[rgb(var(--bg))]'}`}>{next ? 'Book your next class' : 'See live classes'}</a>
          {rejoinHref && <a href={rejoinHref} className="mt-3 inline-block px-2 py-2 text-sm text-muted underline">Left by mistake? Go back into class</a>}
        </div>
      </div>
    </main>
  );
}
