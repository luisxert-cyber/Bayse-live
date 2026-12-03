'use client';
// The first thing a new visitor does: choose a language. Shown once, before anything else, to someone who
// has not chosen yet (the root layout decides that). The language their phone or computer is set to is
// offered first. The choice is remembered and can be changed any time from the menu or the footer.
// Drawn only in the browser, so search engines read the page itself and not this question.
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { CHOOSE_LANGUAGE, DEFAULT_LOCALE, HTML_LANG, LOCALES, LOCALE_COOKIE, LOCALE_NAMES, isPublicPage, localePath, splitLocale, type Locale } from '@/lib/i18n/config';
import { useI18n } from '@/lib/i18n/client';
import { Wordmark } from '@/components/ui';

export function rememberLanguage(code: Locale) {
  const shared = location.hostname.replace(/^www\./, '') === 'thebayseclub.com' ? '; domain=thebayseclub.com' : '';
  document.cookie = `${LOCALE_COOKIE}=${code}; path=/; max-age=31536000; samesite=lax${location.protocol === 'https:' ? '; secure' : ''}${shared}`;
}

export function LanguageChooser({ suggested }: { suggested: Locale }) {
  const { locale } = useI18n();
  const { path } = splitLocale(usePathname() || '/');
  const [open, setOpen] = useState(false);
  // Not inside the sign-up window (a page within the page): the visitor is asked once, on the page itself.
  useEffect(() => { setOpen(window.self === window.top); }, []);
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [open]);
  if (!open) return null;

  const order = [suggested, ...LOCALES.filter((code) => code !== suggested)];
  const choose = (code: Locale) => {
    rememberLanguage(code);
    // Already reading in that language: carry straight on. Otherwise open the same page in the chosen one.
    if (code === locale) { setOpen(false); return; }
    const search = window.location.search + window.location.hash;
    window.location.assign((isPublicPage(path) ? localePath(code, path) : path) + search);
  };
  return (
    <div role="dialog" aria-modal="true" aria-label={CHOOSE_LANGUAGE[suggested]} data-language-chooser
      className="fixed inset-0 z-[60] flex flex-col items-center justify-center overflow-y-auto bg-black px-5 text-white"
      style={{ paddingTop: 'max(24px, env(safe-area-inset-top))', paddingBottom: 'max(24px, env(safe-area-inset-bottom))' }}>
      <div className="w-full max-w-sm">
        <Wordmark className="mx-auto h-8" />
        <h2 className="mt-8 text-center text-[28px] leading-tight">{CHOOSE_LANGUAGE[suggested]}</h2>
        {suggested !== DEFAULT_LOCALE ? <p className="mt-2 text-center text-sm text-white/70" lang="en-GB">{CHOOSE_LANGUAGE.en}</p> : null}
        <ul className="mt-7 grid gap-3">
          {order.map((code, i) => (
            <li key={code}>
              <button type="button" lang={HTML_LANG[code]} onClick={() => choose(code)} data-language={code}
                className={`flex min-h-[56px] w-full items-center justify-center px-5 text-base font-bold uppercase tracking-[0.04em] ${i === 0 ? 'bg-white text-black hover:opacity-90' : 'border border-white/70 hover:bg-white hover:text-black'}`}>
                {LOCALE_NAMES[code]}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
