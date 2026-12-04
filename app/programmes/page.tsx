import { SitePage } from '@/components/site/SitePage';
import { PlansSection, TrialCta } from '@/components/site/sections';
import { getI18n } from '@/lib/i18n/server';

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t('Pilates programmes for every stage of life'), description: t('Guided Pilates programmes that build week by week: beginners, over 50s, perimenopause and menopause, postnatal, prenatal and low-impact at home.') };
}

export default async function ProgrammesPage() {
  return <SitePage><PlansSection /><TrialCta /></SitePage>;
}
