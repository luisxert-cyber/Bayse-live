export type PackagedFood = {
  name: string;
  per100g: Record<'calories' | 'protein_g' | 'carbs_g' | 'fat_g', number | null>;
};

export function foodBarcode(value: string): string | null {
  const code = value.trim();
  if (!/^(?:\d{8}|\d{12,14})$/.test(code) || /^0+$/.test(code)) return null;
  const sum = [...code.slice(0, -1)].reverse().reduce((total, digit, i) => total + Number(digit) * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - sum % 10) % 10 === Number(code.at(-1)) ? code : null;
}

export function packagedFood(product: unknown): PackagedFood | null {
  if (!product || typeof product !== 'object') return null;
  const item = product as { product_name?: unknown; nutriments?: Record<string, unknown> };
  const name = typeof item.product_name === 'string' ? item.product_name.trim().slice(0, 120) : '';
  if (!name) return null;
  const value = (key: string, max: number) => {
    const n = item.nutriments?.[key];
    return typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= max ? n : null;
  };
  return { name, per100g: { calories: value('energy-kcal_100g', 1000), protein_g: value('proteins_100g', 100), carbs_g: value('carbohydrates_100g', 100), fat_g: value('fat_100g', 100) } };
}
