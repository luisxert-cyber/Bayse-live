import { FormButton } from '@/components/ui/FormButton';
import Link from 'next/link';
import { buttonClass } from '@/components/ui';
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

function Bar({ label, value, target, unit, t }: { label: string; value: number; target: number | null; unit: string; t: Translate }) {
  return (
    <div>
      <p className="flex items-baseline justify-between text-sm"><span className="font-bold">{label}</span><span className="text-muted">{target ? t('{value} of {goal}', { value: `${value}${unit}`, goal: `${target}${unit}` }) : `${value}${unit}`}</span></p>
      {target ? <div className="mt-1 h-1.5 bg-stone"><div className="h-full bg-white" style={{ width: `${Math.min(100, (value / target) * 100)}%` }} /></div> : null}
    </div>
  );
}

/** One day of the food diary: what was eaten, totals for the member's chosen tracking style, and a form to add more. */
export async function DiaryView({ day, today, rows, loggedDays, tracking, proteinTarget, calorieTarget, recipes }: {
  day: string; today: string; rows: DiaryRow[]; loggedDays: Set<string>; tracking: Exclude<Tracking, 'none'>; proteinTarget: number | null; calorieTarget: number | null; recipes: Recipe[];
}) {
  const { t, locale } = await getI18n();
  const tag = HTML_LANG[locale];
  const back = `/nourish?tab=diary${day === today ? '' : `&d=${day}`}`;
  const totals = diaryTotals(rows);
  const week = Array.from({ length: 7 }, (_, i) => shiftDay(today, i - 6));
  const streak = (() => { let n = 0; for (let d = loggedDays.has(today) ? today : shiftDay(today, -1); loggedDays.has(d); d = shiftDay(d, -1)) n++; return n; })();
  const numbers = (r: DiaryRow) => tracking === 'full'
    ? [r.calories != null ? `${r.calories} kcal` : null, r.protein_g != null ? `${r.protein_g}g ${t('protein')}` : null, r.carbs_g != null ? `${r.carbs_g}g ${t('carbs')}` : null, r.fat_g != null ? `${r.fat_g}g ${t('fat')}` : null].filter(Boolean).join(' · ')
    : tracking === 'protein' && r.protein_g != null ? `${r.protein_g}g ${t('protein')}` : '';
  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <Link href={`/nourish?tab=diary&d=${shiftDay(day, -1)}`} className="border border-stone px-3 py-2 text-sm" aria-label={t('Previous day')}>←</Link>
        <p className="text-center"><span className="block font-bold uppercase tracking-[0.06em]">{day === today ? t('Today') : dayLabel(day, tag)}</span>{day === today && <span className="block text-xs text-muted">{dayLabel(day, tag)}</span>}</p>
        {day < today ? <Link href={`/nourish?tab=diary&d=${shiftDay(day, 1)}`} className="border border-stone px-3 py-2 text-sm" aria-label={t('Next day')}>→</Link> : <span className="w-10" />}
      </div>

      <div className="border border-stone p-4">
        <div className="flex items-center justify-between"><p className="eyebrow">{t('Last 7 days')}</p><p className="text-xs text-muted">{streak ? t('{n}-day streak', { n: streak }) : t('Log today to start a streak')}</p></div>
        <ul className="mt-3 grid grid-cols-7 gap-1 text-center">
          {week.map((d) => (
            <li key={d}><Link href={`/nourish?tab=diary&d=${d}`} className={`block border py-2 text-xs ${d === day ? 'border-ink' : 'border-stone'} ${loggedDays.has(d) ? 'bg-ink font-bold text-bg' : 'text-muted'}`}>{new Intl.DateTimeFormat(tag, { timeZone: 'UTC', weekday: 'short' }).format(new Date(`${d}T00:00:00Z`))}<span className="block">{loggedDays.has(d) ? '✓' : '·'}</span></Link></li>
          ))}
        </ul>
      </div>

      {tracking !== 'simple' && (
        <div className="grid gap-3 border border-stone p-4 sm:grid-cols-2">
          {tracking === 'full' && <Bar label={t('Calories')} value={totals.calories} target={calorieTarget} unit="" t={t} />}
          <Bar label={t('Protein')} value={totals.protein} target={proteinTarget} unit="g" t={t} />
          {tracking === 'full' && <Bar label={t('Carbs')} value={totals.carbs} target={null} unit="g" t={t} />}
          {tracking === 'full' && <Bar label={t('Fat')} value={totals.fat} target={null} unit="g" t={t} />}
        </div>
      )}

      {MEALS.map((meal) => {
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

      <form action={addDiary} className="space-y-3 border border-ink p-4">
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
      </form>
      <p className="text-xs text-muted">{t('Private to you: nobody at BAYSE and no other member can see your diary.')} <Link href="/nourish?tab=plan&edit=1" className="underline">{t('Change how I track, or stop tracking')}</Link>. {t('General guidance, not medical advice.')}</p>
    </section>
  );
}
