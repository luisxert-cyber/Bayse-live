// Turns English wording into the visitor's language. The English sentence itself is the key:
//   t('Start my 7-day free trial')            → 'Empieza mi prueba gratis de 7 días'
//   t('Unlimited live classes: up to {n} a week', { n: 27 })
// Anything not yet translated comes back in English.
export type Dictionary = Record<string, string>;
export type Vars = Record<string, string | number>;
export type Translate = (english: string, vars?: Vars) => string;

const fill = (text: string, vars?: Vars) =>
  vars ? text.replace(/\{(\w+)\}/g, (whole, name: string) => (name in vars ? String(vars[name]) : whole)) : text;

export function makeT(dictionary: Dictionary | null | undefined): Translate {
  return (english, vars) => fill(dictionary?.[english] ?? english, vars);
}

/**
 * Marks wording for translation where it is written down in a list, away from the screen that shows it:
 *   const LEVELS = [tx('Beginner'), tx('Intermediate')];   …and where it is shown:   {t(level)}
 * It changes nothing (the English is still the value); it is how the build check finds the phrase.
 */
export const tx = <T extends string>(english: T): T => english;

/**
 * Puts a whole list into the visitor's language in one go: every piece of wording inside `value` (however deeply
 * nested) is passed through t(). Anything that is not wording the dictionary knows (ids, links, numbers,
 * icons) comes back untouched. `vars` fills the {curly bracket} gaps, as with t().
 */
export function localise<T>(value: T, t: Translate, vars?: Vars): T {
  if (typeof value === 'string') return t(value, vars) as unknown as T;
  if (Array.isArray(value)) return value.map((item) => localise(item, t, vars)) as unknown as T;
  // Plain data only: a React element (an icon in a list) is left exactly as it is.
  if (value && typeof value === 'object' && !('$$typeof' in value) && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, localise(item, t, vars)])) as T;
  }
  return value;
}
