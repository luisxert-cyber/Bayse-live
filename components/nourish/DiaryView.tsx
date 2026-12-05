import { FormButton } from '@/components/ui/FormButton';
import { BarcodeDiary } from '@/components/nourish/BarcodeDiary';
import Link from 'next/link';
import { buttonClass, Notice } from '@/components/ui';
import { dayLabel, shiftDay } from '@/lib/daily/day';
import { diaryTotals, type Tracking } from '@/lib/nourish/plan';
import type { Meal, Recipe } from '@/lib/nourish/recipes';
import { addDiary, removeDiary } from '@/app/(member)/nourish/actions';
import { getI18n } from '@/lib/i18n/server';
import { HTML_LANG } from '@/lib/i18n/config';
import { tx, type Translate } from '@/lib/i18n/translate';

export type DiaryRow = { id: string; day: string; meal: Meal; label: string; recipe_key: string | null; calories: number | null; protein_g: number | null; carbs_g: number | null; fat_g: number | null };
const MEALS: Meal[] = [tx('Breakfast'), tx('Lunch'), tx('Dinner'), tx('Snack')];
const field = 'min-h-[44px] w-full border border-stone bg-bg px-3 text-base';

function Bar({ label, total, target, unit, t }: { label: string; total: { value: number | null; partial: boolean }; target: number | null; unit: string; t: Translate }) {
  const { value, partial } = total;
  return (
    <div>
      <p className="flex flex-wrap items-baseline justify-between gap-x-2 text-sm"><span className="font-bold">{label}</span><span className="text-muted">{value === null ? t('Not logged') : target ? t('{value} of {goal}', { value: `${value}${unit}`, goal: `${target}${unit}` }) : `${value}${unit}`}</span></p>
      {partial && <p className="text-xs text-muted">{t('Some entries are missing this value.')}</p>}
      {target && value !== null && <div className="mt-1 h-1.5 bg-stone"><div className="h-full bg-ink" style={{ width: `${Math.min(100, (value / target) * 100)}%` }} /></div>}
    </div>
  );
}

/** One day of the food diary: what was eaten, totals for the member's chosen tracking style, and a form to add more. */
export async function DiaryView({ day, today, rows, loggedDays, tracking, proteinTarget, calorieTarget, recipes }: {
  day: string; today: string; rows: DiaryRow[] | null; loggedDays: Set<string> | null; tracking: Exclude<Tracking, 'none'>; proteinTarget: number | null; calorieTarget: number | null; recipes: Recipe[];
}) {
  const { t, locale } = await getI18n();
  const tag = HTML_LANG[locale];
  const back = `/nourish?tab=diary${day === today ? '' : `&d=${day}`}`;
  const totals = rows ? diaryTotals(rows) : null;
  const week = Array.from({ length: 7 }, (_, i) => shiftDay(today, i - 6));
  const streak = (() => { let n = 0; for (let d = loggedDays?.has(today) ? today : shiftDay(today, -1); loggedDays?.has(d); d = shiftDay(d, -1)) n++; return n; })();
  const numbers = (r: DiaryRow) => tracking === 'full'
    ? [r.calories != null ? `${r.calories} kcal` : null, r.protein_g != null ? `${r.protein_g}g ${t('protein')}` : null, r.carbs_g != null ? `${r.carbs_g}g ${t('carbs')}` : null, r.fat_g != null ? `${r.fat_g}g ${t('fat')}` : null].filter(Boolean).join(' · ')
    : tracking === 'protein' && r.protein_g != null ? `${r.protein_g}g ${t('protein')}` : '';
  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <Link href={`/nourish?tab=diary&d=${shiftDay(day, -1)}`} className="inline-grid min-h-11 min-w-11 place-items-center border border-stone text-sm" aria-label={t('Previous day')}>←</Link>
        <p className="text-center"><span className="block font-bold uppercase tracking-[0.06em]">{day === today ? t('Today') : dayLabel(day, tag)}</span>{day === today && <span className="block text-xs text-muted">{dayLabel(day, tag)}</span>}</p>
        {day < today ? <Link href={`/nourish?tab=diary&d=${shiftDay(day, 1)}`} className="inline-grid min-h-11 min-w-11 place-items-center border border-stone text-sm" aria-label={t('Next day')}>→</Link> : <span className="w-11" />}
      </div>

      <div className="border border-stone p-4">
        <div className="flex flex-wrap items-center justify-between gap-2"><p className="eyebrow">{t('Last 7 days')}</p><p className="text-xs text-muted">{!loggedDays ? t('Diary streak unavailable') : streak ? t('{n}-day streak', { n: streak }) : t('Log today to start a streak')}</p></div>
        <ul className="mt-3 grid grid-cols-7 gap-1 text-center">
          {week.map((d) => (
            <li key={d}><Link href={`/nourish?tab=diary&d=${d}`} aria-current={d === day ? 'date' : undefined} aria-label={`${dayLabel(d, tag)}${loggedDays?.has(d) ? ` · ${t('Logged')}` : ''}`} className={`block min-h-11 border py-2 text-xs ${d === day ? 'border-ink' : 'border-stone'} ${loggedDays?.has(d) ? 'bg-ink font-bold text-bg' : 'text-muted'}`}>{new Intl.DateTimeFormat(tag, { timeZone: 'UTC', weekday: 'short' }).format(new Date(`${d}T00:00:00Z`))}{loggedDays && <span aria-hidden className="block">{loggedDays.has(d) ? '✓' : '·'}</span>}</Link></li>
          ))}
        </ul>
      </div>

      {totals && tracking !== 'simple' && (
        <div className="grid gap-3 border border-stone p-4 sm:grid-cols-2">
          {tracking === 'full' && <Bar label={t('Calories')} total={totals.calories} target={calorieTarget} unit=" kcal" t={t} />}
          <Bar label={t('Protein')} total={totals.protein} target={proteinTarget} unit="g" t={t} />
          {tracking === 'full' && <Bar label={t('Carbs')} total={totals.carbs} target={null} unit="g" t={t} />}
          {tracking === 'full' && <Bar label={t('Fat')} total={totals.fat} target={null} unit="g" t={t} />}
          {rows?.some((row) => row.recipe_key) && <p className="text-xs text-muted sm:col-span-2">{t('Recipe nutrition values are estimates.')}</p>}
        </div>
      )}

      {!rows && <Notice tone="warning">{t('The food diary couldn’t load for this date. Please try again shortly.')}</Notice>}
      {rows && MEALS.map((meal) => {
        const list = rows.filter((r) => r.meal === meal);
        return (
          <div key={meal}>
            <p className="eyebrow">{t(meal)}</p>
            {list.length ? (
              <ul className="mt-1 divide-y divide-stone border-y border-stone">
                {list.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-3 py-2">
                    <span className="min-w-0"><span className="block font-semibold">{r.label}</span>{numbers(r) && <span className="block text-sm text-muted">{numbers(r)}</span>}</span>
                    <form action={removeDiary}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="back" value={back} /><FormButton className="text-xs text-muted underline">{t('Remove')}</FormButton></form>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-1 text-sm text-muted">{t('Nothing logged.')}</p>}
          </div>
        );
      })}

      {rows && <BarcodeDiary day={day} back={back} tracking={tracking} />}
      {rows && <form action={addDiary} className="space-y-3 border border-ink p-4">
        <input type="hidden" name="day" value={day} /><input type="hidden" name="back" value={back} />
        <p className="font-bold">{day === today ? t('Add to today') : t('Add to {day}', { day: dayLabel(day, tag) })}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1 text-sm"><span>{t('Meal')}</span>
            <select name="meal" defaultValue="Breakfast" className={field}>{MEALS.map((m) => <option key={m} value={m}>{t(m)}</option>)}</select></label>
          <label className="grid gap-1 text-sm"><span>{t('A BAYSE recipe')}</span>
            <select name="recipe_key" defaultValue="" className={field}><option value="">{t('Not a BAYSE recipe')}</option>{recipes.map((r) => <option key={r.key} value={r.key}>{t(r.name)}</option>)}</select></label>
        </div>
        <label className="grid gap-1 text-sm"><span>{t('Or type what you had')}</span>
          <input name="label" maxLength={120} placeholder={t('e.g. Chicken salad sandwich')} className={field} /></label>
        {tracking !== 'simple' && (
          <div className={`grid gap-3 ${tracking === 'full' ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-1 sm:grid-cols-2'}`}>
            {tracking === 'full' && <label className="grid gap-1 text-sm"><span>{t('Calories')}</span><input name="calories" type="number" inputMode="numeric" min={0} max={5000} className={field} /></label>}
            <label className="grid gap-1 text-sm"><span>{t('Protein (g)')}</span><input name="protein_g" type="number" inputMode="numeric" min={0} max={500} className={field} /></label>
            {tracking === 'full' && <label className="grid gap-1 text-sm"><span>{t('Carbs (g)')}</span><input name="carbs_g" type="number" inputMode="numeric" min={0} max={1000} className={field} /></label>}
            {tracking === 'full' && <label className="grid gap-1 text-sm"><span>{t('Fat (g)')}</span><input name="fat_g" type="number" inputMode="numeric" min={0} max={500} className={field} /></label>}
          </div>
        )}
        {tracking !== 'simple' && <p className="text-xs text-muted">{t('Pick a BAYSE recipe and the numbers for one serving are filled in for you (approximate). For anything else, add the numbers from the pack if you want them counted.')}</p>}
        <FormButton className={buttonClass('solid')}>{t('Add')}</FormButton>
      </form>}
      <p className="text-xs text-muted">{t('Private to you: nobody at BAYSE and no other member can see your diary.')} <Link href="/nourish?tab=plan&edit=1" className="underline">{t('Change how I track, or stop tracking')}</Link>. {t('General guidance, not medical advice.')}</p>
    </section>
  );
}
