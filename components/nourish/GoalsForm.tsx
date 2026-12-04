import { FormButton } from '@/components/ui/FormButton';
import { buttonClass } from '@/components/ui';
import { GOALS, TRACKING, type Goal, type Tracking } from '@/lib/nourish/plan';
import { saveGoals } from '@/app/(member)/nourish/actions';
import { getI18n } from '@/lib/i18n/server';

export type NourishSettings = { goals: Goal[]; tracking: Tracking; protein_target: number | null; calorie_target: number | null };

/** Asks what the member wants from their food, and how (or whether) they want to keep track. Works without JavaScript. */
export async function GoalsForm({ settings, back }: { settings: NourishSettings | null; back: string }) {
  const { t } = await getI18n();
  const tracking = settings?.tracking ?? 'none';
  return (
    <form action={saveGoals} className="space-y-5 border border-stone p-4">
      <input type="hidden" name="back" value={back} />
      <fieldset>
        <legend className="font-bold">{t('What would you like from your food?')}</legend>
        <p className="mt-1 text-sm text-muted">{t('Pick as many as you like. Your weekly plan leans towards them.')}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {(Object.keys(GOALS) as Goal[]).map((g) => (
            <label key={g} className="cursor-pointer border border-stone px-3 py-2 text-sm has-[:checked]:border-ink has-[:checked]:bg-ink has-[:checked]:text-bg">
              <input type="checkbox" name="goals" value={g} defaultChecked={settings?.goals.includes(g) ?? false} className="sr-only" />{t(GOALS[g].label)}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="font-bold">{t('Would you like to keep track of what you eat?')}</legend>
        <p className="mt-1 text-sm text-muted">{t('Completely up to you, and you can change it at any time.')}</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {(Object.keys(TRACKING) as Tracking[]).map((k) => (
            <label key={k} className="flex cursor-pointer items-start gap-3 border border-stone p-3 has-[:checked]:border-ink">
              <input type="radio" name="tracking" value={k} defaultChecked={tracking === k} className="mt-1 h-4 w-4 accent-ink" />
              <span><span className="block font-bold">{t(TRACKING[k].label)}</span><span className="block text-sm text-muted">{t(TRACKING[k].about)}</span></span>
            </label>
          ))}
        </div>
      </fieldset>
      <details className="border border-stone p-3" open={Boolean(settings?.protein_target || settings?.calorie_target)}>
        <summary className="cursor-pointer text-sm font-bold">{t('Add my own daily targets (optional)')}</summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1 text-sm"><span>{t('Protein a day (g)')}</span>
            <input name="protein_target" type="number" inputMode="numeric" min={20} max={300} defaultValue={settings?.protein_target ?? ''} className="min-h-[44px] border border-stone bg-bg px-3 text-base" /></label>
          <label className="grid gap-1 text-sm"><span>{t('Calories a day')}</span>
            <input name="calorie_target" type="number" inputMode="numeric" min={1200} max={6000} defaultValue={settings?.calorie_target ?? ''} className="min-h-[44px] border border-stone bg-bg px-3 text-base" /></label>
        </div>
        <p className="mt-2 text-xs text-muted">{t('BAYSE never sets a calorie target for you. Only add numbers a doctor, dietitian or qualified coach has agreed with you, or leave them blank. Protein is used if you track protein or macros; calories only if you track calories and macros.')}</p>
      </details>
      <FormButton className={buttonClass('solid')}>{settings ? t('Save') : t('Build my plan')}</FormButton>
    </form>
  );
}
