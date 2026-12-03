import { wrap } from '@/components/site/sections';
import { StudioLocator } from '@/components/site/StudioLocator';
import { STUDIOS } from '@/lib/site/studios';
import { getI18n } from '@/lib/i18n/server';
import { HTML_LANG } from '@/lib/i18n/config';

// "Find your local studio": a black and white map of the UK with every BAYSE studio on it, and a
// search that shows the closest one. Drawn by us: no map provider, nothing to load.

export async function StudioFinder() {
  const { t, locale } = await getI18n();
  // "Leeds, Cheltenham and Manchester" in English; each language joins a list its own way.
  const list = (names: string[]) => new Intl.ListFormat(HTML_LANG[locale], { style: 'long', type: 'conjunction' }).format(names);
  const open = STUDIOS.filter((s) => s.status === 'open');
  const opening = STUDIOS.filter((s) => s.status === 'opening');
  return (
    <section id="studios" className={`${wrap} scroll-mt-28 py-12`}>
      <p className="eyebrow">{t('In person')}</p>
      <h2 className="mt-2 text-[30px] sm:text-[40px]">{t('Find your local studio')}</h2>
      <p className="mt-3 max-w-[60ch] text-muted">
        {opening.length
          ? t('{n} BAYSE studios open, with {names} opening soon.', { n: open.length, names: list(opening.map((s) => s.name.replace('BAYSE ', ''))) })
          : t('{n} BAYSE studios open.', { n: open.length })}{' '}
        {t('Train in a studio on a £99 or £148 membership and BAYSE Foundation is included.')}
      </p>
      <StudioLocator />
    </section>
  );
}
