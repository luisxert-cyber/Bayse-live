'use client';

import { useEffect, useState } from 'react';
import { buttonClass } from '@/components/ui';
import { useI18n } from '@/lib/i18n/client';
import { tx } from '@/lib/i18n/translate';

const MESSAGE = tx('I’m doing Pilates at home with The BAYSE Club. Here’s 7 days free:');

/** A member's personal Refer a friend link, with one-tap share (phones) and copy. */
export function ReferFriend({ link }: { link: string }) {
  const [copied, setCopied] = useState(false);
  const { t } = useI18n();
  const [canShare, setCanShare] = useState(false);
  useEffect(() => { setCanShare(typeof navigator !== 'undefined' && typeof navigator.share === 'function'); }, []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard blocked: the link is in the box to select by hand.
    }
  }
  async function share() {
    try {
      await navigator.share({ title: 'The BAYSE Club', text: t(MESSAGE), url: link });
    } catch {
      // Closed the share sheet: nothing to do.
    }
  }

  return (
    <div className="space-y-3" data-refer-friend>
      <label className="block text-sm">{t('Your link')}
        <input readOnly value={link} onFocus={(e) => e.currentTarget.select()} className="mt-1 block min-h-tap w-full rounded-2xl border border-stone bg-surface px-3 text-sm" />
      </label>
      <div className="flex flex-wrap gap-2">
        {canShare && <button type="button" onClick={share} className={buttonClass('solid')}>{t('Share link')}</button>}
        <button type="button" onClick={copy} className={buttonClass(canShare ? 'secondary' : 'solid')} aria-live="polite">{copied ? t('Copied') : t('Copy link')}</button>
      </div>
    </div>
  );
}
