'use client';
import { useFormStatus } from 'react-dom';
import { buttonClass } from '@/components/ui/Button';
import { useI18n } from '@/lib/i18n/client';
import { tx } from '@/lib/i18n/translate';

/** Sticky bottom actions. "Skip" submits the same form with skip=1 so the server records the skip. */
// `label` and `skipLabel` are given in English and shown in the visitor's language.
export function SubmitBar({ label = tx('Continue'), skippable = false, skipLabel = tx('Skip for now') }: { label?: string; skippable?: boolean; skipLabel?: string }) {
  const { pending } = useFormStatus();
  const { t } = useI18n();
  return (
    <div data-submit-bar className="sticky bottom-0 -mx-4 mt-6 border-t border-stone/70 bg-bg/95 px-4 pb-[calc(16px+env(safe-area-inset-bottom))] pt-4 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0">
      <button type="submit" disabled={pending} className={buttonClass('primary', true)}>{pending ? t('Saving…') : t(label)}</button>
      {skippable && (
        <button type="submit" name="skip" value="1" formNoValidate disabled={pending} className="mt-2 block w-full py-2 text-center text-sm text-muted hover:text-ink">
          {t(skipLabel)}
        </button>
      )}
    </div>
  );
}
