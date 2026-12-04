'use client';
import { FormButton } from '@/components/ui/FormButton';
import { useActionState } from 'react';
import { Field } from '@/components/ui/Field';
import { buttonClass } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { updatePassword, type AuthState } from '@/app/sign-in/actions';
import { useI18n } from '@/lib/i18n/client';

export function ResetForm() {
  const [state, action, pending] = useActionState<AuthState, FormData>(updatePassword, undefined);
  const { t } = useI18n();
  return (
    <form action={action} className="space-y-4">
      {state?.error && <Notice tone="error">{t(state.error)}</Notice>}
      <Field id="password" name="password" type="password" label={t('New password')} autoComplete="new-password" required minLength={10} />
      <FormButton disabled={pending} className={buttonClass('primary', true)}>{pending ? t('Saving…') : t('Save password')}</FormButton>
    </form>
  );
}
