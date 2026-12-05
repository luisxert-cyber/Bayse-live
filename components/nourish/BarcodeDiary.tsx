'use client';

import { useId, useState, type FormEvent } from 'react';
import { addDiary } from '@/app/(member)/nourish/actions';
import { FormButton } from '@/components/ui/FormButton';
import { useI18n } from '@/lib/i18n/client';
import { foodBarcode, type PackagedFood } from '@/lib/nourish/barcode';

const field = 'min-h-11 min-w-0 border border-stone bg-bg px-3 text-base';
const meals = ['Breakfast', 'Lunch', 'Dinner', 'Snack'];

export function BarcodeDiary({ day, back, tracking }: { day: string; back: string; tracking: 'simple' | 'protein' | 'full' }) {
  const { t } = useI18n();
  const id = useId();
  const [code, setCode] = useState('');
  const [food, setFood] = useState<PackagedFood | null>(null);
  const [grams, setGrams] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function lookup(input: string) {
    const barcode = foodBarcode(input);
    if (!barcode) {
      setMessage(t('Enter a valid food barcode.'));
      return;
    }
    const response = await fetch(`/api/nourish/barcode?code=${barcode}`, { signal: AbortSignal.timeout(8000) });
    if (response.status === 404) {
      setMessage(t('Food not found. You can still add it manually below.'));
      return;
    }
    if (!response.ok) throw new Error('Lookup unavailable');
    setFood(await response.json() as PackagedFood);
  }

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFood(null);
    setGrams('');
    setMessage('');
    setBusy(true);
    try {
      await lookup(code);
    } catch {
      setMessage(t('Food lookup is unavailable. Try again or add it manually below.'));
    } finally {
      setBusy(false);
    }
  }

  async function scan(file: File) {
    if (busy) return;
    setFood(null);
    setGrams('');
    setMessage('');
    setBusy(true);
    const url = URL.createObjectURL(file);
    try {
      const { BrowserMultiFormatReader } = await import('@zxing/browser');
      const result = await new BrowserMultiFormatReader().decodeFromImageUrl(url);
      setCode(result.getText());
      try {
        await lookup(result.getText());
      } catch {
        setMessage(t('Food lookup is unavailable. Try again or add it manually below.'));
      }
    } catch {
      setMessage(t('Barcode could not be read. Enter the numbers below.'));
    } finally {
      URL.revokeObjectURL(url);
      setBusy(false);
    }
  }

  const portion = Number(grams);
  const validPortion = portion >= 1 && portion <= 500 && Number.isInteger(portion);
  const labels = { calories: t('Calories'), protein_g: t('Protein (g)'), carbs_g: t('Carbs (g)'), fat_g: t('Fat (g)') };
  const nutrients = food ? (Object.keys(labels) as Array<keyof typeof labels>).flatMap((key) => {
    const value = food.per100g[key];
    return value !== null && (tracking === 'full' || (tracking === 'protein' && key === 'protein_g'))
      ? [{ key, value: Math.round(value * portion / 100) }]
      : [];
  }) : [];

  return (
    <details className="space-y-3 border border-stone p-4">
      <summary className="cursor-pointer font-bold">{t('Scan to log')}</summary>
      <label className="grid gap-1 text-sm">
        {t('Photograph the barcode')}
        <input type="file" accept="image/*" capture="environment" disabled={busy} className="max-w-full text-sm"
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = '';
            if (file) void scan(file);
          }} />
      </label>
      <form onSubmit={search} className="grid gap-2">
        <label htmlFor={id} className="text-sm">{t('Food barcode')}</label>
        <div className="flex flex-wrap gap-2">
          <input id={id} value={code} onChange={(event) => { setCode(event.target.value); setFood(null); }} inputMode="numeric" maxLength={14} disabled={busy} className={`${field} flex-1`} />
          <button disabled={busy} className="min-h-11 border border-current px-3 text-sm">{t('Find food')}</button>
        </div>
      </form>
      <p role="status" className="text-sm text-muted">{busy ? t('Loading…') : message}</p>
      {food && <form action={addDiary} className="grid gap-2 border-t border-stone pt-3">
        <p className="font-semibold">{food.name}</p>
        <p className="text-xs text-muted">{t('Check the product and nutrition against the pack.')} <a className="underline" href="https://world.openfoodfacts.org/" target="_blank" rel="noreferrer">Open Food Facts</a></p>
        <input type="hidden" name="day" value={day} />
        <input type="hidden" name="back" value={back} />
        <input type="hidden" name="label" value={food.name} />
        <label className="grid gap-1 text-sm">{t('Meal')}<select name="meal" className={field}>{meals.map((meal) => <option key={meal} value={meal}>{t(meal)}</option>)}</select></label>
        {tracking !== 'simple' && <label className="grid gap-1 text-sm">{t('Portion in grams')}
          <input type="number" min={1} max={500} required value={grams} onChange={(event) => setGrams(event.target.value)} className={field} />
        </label>}
        {validPortion && nutrients.length > 0 && <dl className="grid grid-cols-2 gap-2 text-sm">
          {nutrients.map(({ key, value }) => <div key={key}>
            <dt className="text-muted">{labels[key]}</dt><dd>{value}{key === 'calories' ? ' kcal' : ' g'}</dd>
            <input type="hidden" name={key} value={value} />
          </div>)}
        </dl>}
        <FormButton disabled={tracking !== 'simple' && !validPortion} className="min-h-11 border border-current px-3 font-bold disabled:opacity-50">{t('Add to diary')}</FormButton>
      </form>}
    </details>
  );
}
