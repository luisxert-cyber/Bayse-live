import type { MetadataRoute } from 'next';
import { createClient } from '@/lib/supabase/server';
import { SITE, PUBLIC_PAGES } from '@/lib/site/seo';
import { publishedArticles } from '@/lib/blog';
import { HTML_LANG, LANGUAGES_LIVE, TRANSLATED, localePath } from '@/lib/i18n/config';

export const dynamic = 'force-dynamic';

// Pages still written in English only: listed once, without language versions. Take a page off this list when it is translated.
const ENGLISH_ONLY = new Set(['/blog']);
const address = (path: string) => `${SITE}${path === '/' ? '' : path}`;

// The public pages in every language they are written in, plus a page for each published instructor and article.
// Each translated page says where the same page lives in the other languages, so search engines show the right one.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const pages: MetadataRoute.Sitemap = [];
  for (const p of PUBLIC_PAGES) {
    const entry = { lastModified: now, changeFrequency: p.changes, priority: p.priority };
    if (!LANGUAGES_LIVE || ENGLISH_ONLY.has(p.path)) { pages.push({ url: address(p.path), ...entry }); continue; }
    const languages = { [HTML_LANG.en]: address(p.path), 'x-default': address(p.path), ...Object.fromEntries(TRANSLATED.map((code) => [HTML_LANG[code], address(localePath(code, p.path))])) };
    pages.push({ url: address(p.path), ...entry, alternates: { languages } });
    for (const code of TRANSLATED) pages.push({ url: address(localePath(code, p.path)), ...entry, alternates: { languages } });
  }
  for (const a of publishedArticles(now)) pages.push({ url: `${SITE}/blog/${a.slug}`, lastModified: new Date(a.publishAt), changeFrequency: 'monthly', priority: a.kind === 'guide' ? 0.8 : 0.6 });
  try {
    const supabase = await createClient();
    const { data } = await supabase.from('instructors').select('slug, updated_at').eq('status', 'published').eq('active', true);
    for (const t of data ?? []) pages.push({ url: `${SITE}/instructors/${t.slug}`, lastModified: t.updated_at ? new Date(t.updated_at as string) : now, changeFrequency: 'monthly', priority: 0.5 });
  } catch { /* the fixed pages are enough */ }
  return pages;
}
