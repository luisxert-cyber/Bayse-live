'use client';
import { FormButton } from '@/components/ui/FormButton';
import { useActionState } from 'react';
import { Field } from '@/components/ui/Field';
import { buttonClass } from '@/components/ui/Button';
import { updateProfile, type YouState } from '@/app/(member)/you/actions';
import { useI18n } from '@/lib/i18n/client';

export function ProfileForm({ firstName, displayName }: { firstName: string; displayName: string }) {
  const { t } = useI18n();
  const [state, action, pending] = useActionState<YouState, FormData>(updateProfile, undefined);
  return (
    <form action={action} className="space-y-4">
      <Field id="first_name" name="first_name" label={t('First name')} defaultValue={firstName} required maxLength={60} />
      <Field id="display_name" name="display_name" label={t('Community display name')} defaultValue={displayName} required minLength={2} maxLength={40} />
      <div className="flex items-center gap-3">
        <FormButton disabled={pending} className={buttonClass('secondary')}>{pending ? t('Saving…') : t('Save')}</FormButton>
        {state?.ok && <span role="status" className="text-sm text-sage">{t(state.ok)}</span>}
        {state?.error && <span role="alert" className="text-sm text-clay">{t(state.error)}</span>}
      </div>
    </form>
  );
}
