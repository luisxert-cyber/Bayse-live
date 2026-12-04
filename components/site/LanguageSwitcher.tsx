'use client';
// The language picker, in the menu and the footer. Shown while the languages are switched on
// (LANGUAGES_LIVE in lib/i18n/config.ts). Choosing a language remembers it, then opens the same page in it.
import { usePathname } from 'next/navigation';
import { LANGUAGES_LIVE, LOCALES, LOCALE_NAMES, HTML_LANG, isPublicPage, localePath, splitLocale, type Locale } from '@/lib/i18n/config';
import { useI18n } from '@/lib/i18n/client';
import { rememberLanguage } from './LanguageChooser';

export function LanguageSwitcher({ className = '' }: { className?: string }) {
  const { locale, t } = useI18n();
  const { path } = splitLocale(usePathname() || '/');
  if (!LANGUAGES_LIVE) return null;
  // A page with no address of its own in each language (sign-up, the member area) simply reloads in the new language.
  const target = (to: Locale) => (isPublicPage(path) ? localePath(to, path) : path);
  return (
    <nav aria-label={t('Language')} className={`flex flex-wrap gap-x-4 gap-y-2 text-[13px] ${className}`}>
      {LOCALES.map((code) => (
        // A full page load, not an in-app link, so every part of the page is redrawn in the new language.
        <a key={code} href={target(code)} hrefLang={HTML_LANG[code]} lang={HTML_LANG[code]} onClick={() => rememberLanguage(code)} aria-current={code === locale ? 'true' : undefined}
          className={code === locale ? 'font-bold text-ink underline underline-offset-4' : 'text-muted hover:text-ink'}>{LOCALE_NAMES[code]}</a>
      ))}
    </nav>
  );
}
