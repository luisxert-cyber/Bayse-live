'use client';
import { useI18n } from '@/lib/i18n/client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { liveSessionPath, roomPath } from '@/lib/live/session';
import { CalendarLink } from '@/components/live/CalendarLink';
import { buttonClass } from '@/components/ui/Button';
import { countdownText, currentSlot, phaseOf, whenLabel, type BarSlot } from '@/lib/daily/countdown';

function useLiveClock(serverNow: number, interval: number) {
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const id = setInterval(tick, interval);
    // Phones pause timers in the background. Update when the app is opened again.
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', tick); };
  }, [interval]);
  return now;
}

export function LiveCountdown({ slots, serverNow }: { slots: BarSlot[]; serverNow: number }) {
  const { t, locale } = useI18n();
  const now = useLiveClock(serverNow, 1000);

  const slot = currentSlot(slots, now);
  if (!slot) return null;
  const phase = phaseOf(slot, now);
  const left = countdownText(slot.startsMs - now);
  const when = whenLabel(slot, now, t, locale);
  const join = slot.mine && phase !== 'upcoming';
  const label = phase === 'on' ? t('Live now') : phase === 'open' ? t('Room open') : t('Next live');
  const spoken = phase === 'on' ? t('Live now: {name}. Open live classes', { name: slot.name }) : t('Next live class: {name}, {when}. Open live classes', { name: slot.name, when });

  const barClass = "block border-b border-stone hover:bg-stone/30";
  const content = (
    <span className="mx-auto flex min-h-[44px] w-full max-w-xl items-center gap-3 px-4 py-2 text-sm sm:px-6 md:max-w-3xl md:px-8 lg:max-w-5xl">
        <span className="relative flex h-2 w-2 shrink-0" aria-hidden>
          {phase !== 'upcoming' && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-ink opacity-60" />}
          <span className={`relative inline-flex h-2 w-2 rounded-full ${phase === 'upcoming' ? 'border border-ink' : 'bg-ink'}`} />
        </span>
        <span className="min-w-0 flex-1 truncate">
          <span className="text-xs font-bold uppercase tracking-[0.1em]">{label}</span>
          <span className="text-muted"> · {phase === 'upcoming' ? `${when} · ` : ''}{slot.name}{slot.mine ? ` · ✓ ${t('Booked')}` : ''}</span>
        </span>
        {phase === 'on'
          ? <span className="shrink-0 text-xs font-bold uppercase underline">{join ? t('Join') : t('See class')}</span>
          : (
            <span className="flex shrink-0 items-baseline gap-2">
              {phase === 'open' && <span className="shrink-0 text-xs font-bold uppercase underline">{join ? t('Join') : t('See class')}</span>}
              <span className="font-display text-base font-extrabold tabular-nums" aria-hidden>{left}</span>
            </span>
          )}
    </span>
  );
  // Start the embedded room from a full page load. The room still checks the booking and membership.
  return join
    ? <a href={roomPath(slot.classId, slot.date)} aria-label={`${t('Join live class')} · ${slot.name}`} data-live-countdown={phase} className={barClass}>{content}</a>
    : <Link href={liveSessionPath(slot.classId, slot.date)} aria-label={spoken} data-live-countdown={phase} className={barClass}>{content}</Link>;
}

export function NextBooking({ slots, serverNow }: { slots: BarSlot[]; serverNow: number }) {
  const { t, locale } = useI18n();
  const now = useLiveClock(serverNow, 5000);
  const slot = currentSlot(slots, now);
  const phase = slot ? phaseOf(slot, now) : null;

  return (
    <section aria-labelledby="next-live-booking" className="border border-stone bg-surface p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="next-live-booking" className="text-sm font-bold tracking-wide">{t('Your next live class')}</h2>
        <Link href="/live#bookings" className="text-sm font-semibold text-muted underline underline-offset-4 hover:text-ink">{t('My bookings')}</Link>
      </div>
      {slot ? (
        <>
          <p className="mt-3 text-sm text-muted">{whenLabel(slot, now, t, locale)} · {t('UK time')}{phase === 'open' ? ` · ${t('Room open')}` : phase === 'on' ? ` · ${t('Live now')}` : ''}</p>
          <p className="mt-1 break-words text-lg font-bold leading-tight">{slot.name}</p>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
            {phase === 'upcoming' ? (
              <Link href={liveSessionPath(slot.classId, slot.date)} className={`${buttonClass('secondary')} !px-4`}>{t('See class')}</Link>
            ) : (
              // The Zoom room needs a full page load.
              <a href={roomPath(slot.classId, slot.date)} className={`${buttonClass('solid')} !px-4`} data-join-live>{t('Join live class')}</a>
            )}
            <CalendarLink classId={slot.classId} date={slot.date} label={t('Add to calendar')} />
          </div>
        </>
      ) : (
        <Link href="/live#timetable" className="mt-2 inline-flex min-h-tap items-center text-sm font-semibold underline underline-offset-4">{t('See live timetable')} <span aria-hidden className="ml-2">↗</span></Link>
      )}
    </section>
  );
}
