'use client';
import { FormButton } from '@/components/ui/FormButton';
import { useActionState } from 'react';
import { Field } from '@/components/ui/Field';
import { buttonClass } from '@/components/ui/Button';
import { deleteAccount, type YouState } from '@/app/(member)/you/actions';
import { useI18n } from '@/lib/i18n/client';

export function DeleteAccountForm() {
  const { t } = useI18n();
  const [state, action, pending] = useActionState<YouState, FormData>(deleteAccount, undefined);
  return (
    <form action={action} className="space-y-3">
      <p className="text-sm text-muted">{t('This permanently deletes your account, answers, wellness information and community content, and cancels any subscription. It cannot be undone.')}</p>
      <Field id="confirm" name="confirm" label={t('Type DELETE to confirm')} autoComplete="off" error={state?.error ? t(state.error) : undefined} />
      <FormButton disabled={pending} className={buttonClass('danger')}>{pending ? t('Deleting…') : t('Delete my account')}</FormButton>
    </form>
  );
}
