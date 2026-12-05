import { FormButton } from '@/components/ui/FormButton';
import { report, block } from '@/app/(member)/community/actions';
import { getI18n } from '@/lib/i18n/server';

/** "…" menu on someone else's content: report it, or block the person. No JavaScript needed. */
export async function ReportBlock({ targetType, targetId, userId, name, back }: { targetType: string; targetId: string; userId?: string; name: string; back: string }) {
  const { t } = await getI18n();
  const reasonId = `report-reason-${targetType}-${targetId}`;
  return (
    <details className="relative shrink-0">
      <summary aria-label={t('More options')} className="grid min-h-11 min-w-11 cursor-pointer list-none place-items-center rounded-full text-lg leading-none text-muted hover:text-ink">…</summary>
      <div className="absolute right-0 z-10 mt-1 w-64 space-y-3 rounded-2xl border border-stone bg-bg p-3 text-sm shadow-[0_20px_40px_-20px_rgba(0,0,0,0.35)]">
        <form action={report} className="space-y-2">
          <input type="hidden" name="target_type" value={targetType} /><input type="hidden" name="target_id" value={targetId} /><input type="hidden" name="back" value={back} />
          <label htmlFor={reasonId} className="block font-semibold">{t('Report this')}</label>
          <select id={reasonId} name="reason" required defaultValue="" className="w-full rounded-[10px] border border-stone bg-surface px-2 py-2">
            <option value="" disabled>{t('Choose a reason')}</option>
            <option value="harassment">{t('Harassment or bullying')}</option>
            <option value="unsafe">{t('Unsafe or threatening')}</option>
            <option value="inappropriate">{t('Inappropriate')}</option>
            <option value="privacy">{t('Shares private information')}</option>
            <option value="spam">{t('Spam or selling')}</option>
            <option value="other">{t('Something else')}</option>
          </select>
          <label className="block"><span className="sr-only">{t('Anything else? (optional)')}</span>
          <input name="details" maxLength={1000} placeholder={t('Anything else? (optional)')} className="w-full rounded-[10px] border border-stone bg-surface px-2 py-2" /></label>
          <FormButton className="w-full rounded-full bg-ink py-2 font-bold text-bg">{t('Send report')}</FormButton>
        </form>
        {userId && (
          <form action={block}>
            <input type="hidden" name="user_id" value={userId} /><input type="hidden" name="back" value={back} />
            <FormButton className="w-full rounded-full border border-stone py-2">{t('Block {name}', { name })}</FormButton>
          </form>
        )}
      </div>
    </details>
  );
}
