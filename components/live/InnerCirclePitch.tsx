import Link from 'next/link';
import { Card, buttonClass } from '@/components/ui';
import { PITCH, pitchTitle } from '@/lib/live/membership-pitch';
import type { Upsell } from '@/lib/live/drop-in';

/**
 * Shown to someone booking single live classes: what BAYSE Inner Circle adds and how the prices compare.
 * `upsell` comes from innerCircleUpsell, so members are never shown it and nobody is promised a second free trial.
 */
export function InnerCirclePitch({ upsell, when = 'before' }: { upsell: Upsell; when?: 'before' | 'after' }) {
  if (!upsell) return null;
  return (
    <Card data-upsell data-membership-pitch>
      <p className="eyebrow">BAYSE Inner Circle</p>
      <h2 className="mt-1 text-lg font-semibold">{pitchTitle(when)}</h2>
      <p className="mt-2 text-sm">{PITCH.maths}</p>
      <p className="mt-1 text-sm text-muted">{PITCH.perClass}</p>
      <ul className="mt-3 space-y-1 text-sm">
        {PITCH.benefits.map((b) => <li key={b} className="flex gap-2"><span aria-hidden>✓</span><span>{b}</span></li>)}
      </ul>
      <p className="mt-3 text-xs text-muted">{PITCH.singleOnly}</p>
      <Link href={upsell.href} className={`${buttonClass('solid', true)} mt-3`}>{upsell.cta}</Link>
    </Card>
  );
}
