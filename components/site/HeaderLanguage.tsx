'use client';
// The language button in the header: a globe and the language being read ("EN"). Tapping it opens a short
// list of the languages; choosing one remembers it and opens the same page in it, like the picker in the
// menu and the footer. Shown while the languages are switched on (LANGUAGES_LIVE in lib/i18n/config.ts).
// A globe, not flags: a flag is a country, and Spanish, French, German and Dutch are each spoken in several.
import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { LANGUAGES_LIVE, LOCALES, LOCALE_NAMES, HTML_LANG, isPublicPage, localePath, splitLocale, type Locale } from '@/lib/i18n/config';
import { useI18n } from '@/lib/i18n/client';
import { rememberLanguage } from './LanguageChooser';

export function HeaderLanguage() {
  const { locale, t } = useI18n();
  const pathname = usePathname() || '/';
  const { path } = splitLocale(pathname);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { setOpen(false); }, [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    const onTap = (e: PointerEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onTap);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('pointerdown', onTap); };
  }, [open]);
  if (!LANGUAGES_LIVE) return null;
  // A page with no address of its own in each language (sign-up, the member area) simply reloads in the new language.
  const target = (to: Locale) => (isPublicPage(path) ? localePath(to, path) : path);
  return (
    // Not shown on the very narrowest phones, where the header has no room: the menu and the footer still have it.
    <div ref={box} data-header-language className="relative hidden min-[340px]:block">
      <button type="button" aria-label={`${t('Language')}: ${LOCALE_NAMES[locale]}`} aria-haspopup="true" aria-expanded={open} onClick={() => setOpen((v) => !v)}
        className="inline-flex min-h-[38px] min-w-[30px] items-center justify-center gap-1 text-[12px] font-bold uppercase tracking-[0.02em] hover:text-muted sm:px-1 sm:text-[13px]">
        <svg viewBox="0 0 24 24" aria-hidden="true" className="h-[17px] w-[17px] shrink-0" fill="none" stroke="currentColor" strokeWidth="1.6">
          <circle cx="12" cy="12" r="9.2" />
          <path d="M2.8 12h18.4M12 2.8c2.6 2.5 3.9 5.6 3.9 9.2s-1.3 6.7-3.9 9.2c-2.6-2.5-3.9-5.6-3.9-9.2S9.4 5.3 12 2.8z" />
        </svg>
        <span className="hidden min-[400px]:inline">{locale}</span>
      </button>
      {open ? (
        <nav aria-label={t('Language')} className="absolute left-0 top-full z-30 mt-2 w-44 border border-stone bg-black py-1.5 shadow-[0_12px_30px_rgb(0_0_0/0.6)]">
          {LOCALES.map((code) => (
            // A full page load, not an in-app link, so every part of the page is redrawn in the new language.
            <a key={code} href={target(code)} hrefLang={HTML_LANG[code]} lang={HTML_LANG[code]} onClick={() => rememberLanguage(code)} aria-current={code === locale ? 'true' : undefined}
              className={`flex min-h-[44px] items-center justify-between px-4 text-[14px] ${code === locale ? 'font-bold text-ink' : 'text-muted hover:bg-white hover:text-black'}`}>
              <span>{LOCALE_NAMES[code]}</span>
              <span className="text-[11px] font-bold uppercase tracking-[0.08em] opacity-70">{code}</span>
            </a>
          ))}
        </nav>
      ) : null}
    </div>
  );
}
