import { FormButton } from '@/components/ui/FormButton';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { Notice, buttonClass } from '@/components/ui';
import { RECIPES, TAG_LABELS, ALLERGEN_LABELS } from '@/lib/nourish/recipes';
import { toggleSave, addIngredients, addDiary } from '../actions';
import { ukToday } from '@/lib/daily/day';
import { isTracking } from '@/lib/nourish/plan';
import { getI18n } from '@/lib/i18n/server';
import { tx } from '@/lib/i18n/translate';
import { recipeOrigin, recipeReturn } from '@/lib/nourish/navigation';

export const dynamic = 'force-dynamic';

export default async function RecipePage({ params, searchParams }: { params: Promise<{ key: string }>; searchParams: Promise<{ e?: string; ok?: string; from?: string }> }) {
  const { t } = await getI18n();
  const { key } = await params;
  const r = RECIPES.find((x) => x.key === key);
  if (!r) notFound();
  const user = await requireUser(`/nourish/${key}`);
  const sp = await searchParams;
  const supabase = await createClient();
  const { data: allowed } = await supabase.rpc('has_entitlement', { k: 'nutrition' });
  if (allowed !== true) redirect('/nourish');
  const { data: saved } = await supabase.from('nourish_saved').select('recipe_key').eq('user_id', user.id).eq('recipe_key', key).maybeSingle();
  const { data: settings } = await supabase.from('nourish_settings').select('tracking').eq('user_id', user.id).maybeSingle();
  const tracking = settings && isTracking(String(settings.tracking)) ? String(settings.tracking) : 'none';
  const today = ukToday();
  const origin = recipeOrigin(sp.from);
  const back = `/nourish/${key}${origin ? `?from=${origin}` : ''}`;
  const returnLabel = origin === 'plan' ? t('My plan') : origin === 'saved' ? t('Saved') : t('Recipes');
  return (
    <main className="page space-y-5">
      <Link href={recipeReturn(origin)} className="inline-flex min-h-11 items-center gap-2 text-sm text-muted hover:text-ink"><span aria-hidden>←</span>{returnLabel}</Link>
      <div>
        <p className="eyebrow">{t(r.meal)} · {t('{n} min', { n: r.minutes })} · {t('serves {n}', { n: r.serves })}</p>
        <h1 className="mt-2 text-[30px] leading-none">{t(r.name)}</h1>
        <p className="mt-3 flex flex-wrap gap-1.5">{r.tags.map((k) => <span key={k} className="border border-stone px-2 py-0.5 text-xs">{t(TAG_LABELS[k])}</span>)}</p>
      </div>
      {sp.e && <Notice tone="error">{t('Sorry, that didn’t save. Please try again.')}</Notice>}
      {sp.ok === 'ingredients' && <Notice tone="success" title={t('Ingredients added to your shopping list.')}><Link href="/nourish?tab=list" className="inline-flex min-h-11 items-center font-semibold text-ink underline">{t('Shopping list')}</Link></Notice>}
      <div className="flex flex-wrap gap-2">
        <form action={toggleSave}><input type="hidden" name="key" value={r.key} /><input type="hidden" name="on" value={saved ? '1' : '0'} /><input type="hidden" name="back" value={back} />
          <FormButton className={buttonClass(saved ? 'solid' : 'primary')}>{saved ? `♥ ${t('Saved')}` : `♡ ${t('Save')}`}</FormButton></form>
        <form action={addIngredients}><input type="hidden" name="key" value={r.key} /><input type="hidden" name="back" value={back} />
          <FormButton className={buttonClass('secondary')}>{t('Add ingredients to my list')}</FormButton></form>
      </div>
      {tracking !== 'none' && (
        <form action={addDiary} className="flex flex-wrap items-end gap-2 border border-stone p-3">
          <input type="hidden" name="recipe_key" value={r.key} /><input type="hidden" name="day" value={today} /><input type="hidden" name="back" value={`/nourish?tab=diary&d=${today}`} />
          <label className="grid gap-1 text-sm"><span className="text-muted">{t('Add to today’s food diary as')}</span>
            <select name="meal" defaultValue={r.meal} className="min-h-[44px] border border-stone bg-bg px-3 text-base">{[tx('Breakfast'), tx('Lunch'), tx('Dinner'), tx('Snack')].map((m) => <option key={m} value={m}>{t(m)}</option>)}</select></label>
          <FormButton className={buttonClass('secondary')}>{t('Add to diary')}</FormButton>
        </form>
      )}
      {r.video && (
        <section>
          <p className="eyebrow">{t('Watch it being made')}</p>
          <div className="mt-2 aspect-video w-full border border-stone bg-surface">
            <iframe src={`https://www.youtube-nocookie.com/embed/${r.video.id}?rel=0`} title={t('Video: a recipe like {name}', { name: t(r.name) })} loading="lazy" allowFullScreen
              allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; web-share" referrerPolicy="strict-origin-when-cross-origin" className="h-full w-full" />
          </div>
          <p className="mt-2 text-xs text-muted">{t('A free YouTube video by {name}, showing a very similar recipe. Quantities and steps may differ a little from ours below: follow the BAYSE recipe for the shopping list and the numbers.', { name: r.video.by })}</p>
        </section>
      )}
      <div className="grid gap-6 md:grid-cols-2">
      <section>
        <p className="eyebrow">{t('Ingredients')}</p>
        <ul className="mt-2 divide-y divide-stone border-y border-stone">{r.ingredients.map((i) => <li key={i} className="py-2">{t(i)}</li>)}</ul>
      </section>
      <section>
        <p className="eyebrow">{t('Method')}</p>
        <ol className="mt-2 space-y-3">{r.steps.map((s, i) => <li key={i} className="flex gap-3"><span className="font-bold text-muted">{i + 1}</span><span>{t(s)}</span></li>)}</ol>
      </section>
      </div>
      <section>
        <p className="eyebrow">{t('Per serving (approximate)')}</p>
        <dl className="mt-2 grid grid-cols-4 gap-px border border-stone bg-stone text-center">
          {[[r.per.kcal, 'kcal'], [`${r.per.protein}g`, t('protein')], [`${r.per.carbs}g`, t('carbs')], [`${r.per.fat}g`, t('fat')]].map(([n, l]) => (
            <div key={l as string} className="bg-bg px-2 py-3"><dd className="text-lg font-bold leading-none">{n}</dd><dt className="mt-1 text-xs text-muted">{l}</dt></div>
          ))}
        </dl>
      </section>
      <p className="text-xs text-muted">{r.allergens.length ? t('Contains: {items}.', { items: r.allergens.map((a) => t(ALLERGEN_LABELS[a])).join(', ') }) : t('No common allergens in the main ingredients.')} {t('Always check your labels. General guidance, not medical advice.')}</p>
    </main>
  );
}
