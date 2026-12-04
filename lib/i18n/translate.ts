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
