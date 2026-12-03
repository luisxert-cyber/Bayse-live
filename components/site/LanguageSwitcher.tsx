'use client';
// The language picker, in the menu and the footer. Hidden until the languages are launched
// (LANGUAGES_LIVE in lib/i18n/config.ts). Choosing a language remembers it, then opens the same page in it.
import { usePathname } from 'next/navigation';
import { LANGUAGES_LIVE, LOCALES, LOCALE_COOKIE, LOCALE_NAMES, HTML_LANG, isPublicPage, localePath, splitLocale, type Locale } from '@/lib/i18n/config';
import { useI18n } from '@/lib/i18n/client';

export function LanguageSwitcher({ className = '' }: { className?: string }) {
  const { locale, t } = useI18n();
  const { path } = splitLocale(usePathname() || '/');
  if (!LANGUAGES_LIVE) return null;
  // A page with no address of its own in each language (sign-up, the member area) simply reloads in the new language.
  const target = (to: Locale) => (isPublicPage(path) ? localePath(to, path) : path);
  const remember = (to: Locale) => {
    const shared = location.hostname.replace(/^www\./, '') === 'thebayseclub.com' ? '; domain=thebayseclub.com' : '';
    document.cookie = `${LOCALE_COOKIE}=${to}; path=/; max-age=31536000; samesite=lax${location.protocol === 'https:' ? '; secure' : ''}${shared}`;
  };
  return (
    <nav aria-label={t('Language')} className={`flex flex-wrap gap-x-4 gap-y-2 text-[13px] ${className}`}>
      {LOCALES.map((code) => (
        // A full page load, not an in-app link, so every part of the page is redrawn in the new language.
        <a key={code} href={target(code)} hrefLang={HTML_LANG[code]} lang={HTML_LANG[code]} onClick={() => remember(code)} aria-current={code === locale ? 'true' : undefined}
          className={code === locale ? 'font-bold text-ink underline underline-offset-4' : 'text-muted hover:text-ink'}>{LOCALE_NAMES[code]}</a>
      ))}
    </nav>
  );
}
