'use client';
import { useActionState } from 'react';
import { Field } from '@/components/ui/Field';
import { FormError } from './FormError';
import { SubmitBar } from './SubmitBar';
import { useI18n } from '@/lib/i18n/client';
import { tx } from '@/lib/i18n/translate';

type Action = (prev: { error?: string } | undefined, form: FormData) => Promise<{ error?: string } | undefined>;

export function AccountForm({ action }: { action: Action }) {
  const [state, formAction] = useActionState(action, undefined);
  const { t, l } = useI18n();
  return (
    <form action={formAction} className="space-y-5">
      <FormError message={state?.error} />
      <Field id="email" name="email" type="email" label={t('Email')} autoComplete="email" required />
      <Field id="password" name="password" type="password" label={t('Password')} hint={t('At least 10 characters.')} autoComplete="new-password" required minLength={10} />
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" name="terms" required className="mt-0.5 h-5 w-5 accent-ink" />
        <span>{t('I agree to the terms and have read the privacy notice.')} <a href={l('/terms')} className="underline">{t('Terms')}</a> · <a href={l('/privacy')} className="underline">{t('Privacy')}</a></span>
      </label>
      <label className="flex items-start gap-3 text-sm text-muted">
        <input type="checkbox" name="marketing" className="mt-0.5 h-5 w-5 accent-ink" />
        <span>{t('Send me occasional BAYSE news and offers by email. Optional.')}</span>
      </label>
      <SubmitBar label={tx('Create my account')} />
    </form>
  );
}
