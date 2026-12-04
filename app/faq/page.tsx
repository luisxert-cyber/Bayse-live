import { SitePage } from '@/components/site/SitePage';
import { FaqSection, TrialCta } from '@/components/site/sections';
import { faqJsonLd, jsonLd } from '@/lib/site/seo';
import { getI18n } from '@/lib/i18n/server';

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t('Questions and answers'), description: t('What you need at home, whether it suits beginners, how live classes, the free trial, billing and cancelling work at The BAYSE Club.') };
}

export default async function FaqPage() {
  return <SitePage><script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(faqJsonLd)} /><FaqSection /><TrialCta /></SitePage>;
}
