import { SitePage } from '@/components/site/SitePage';
import { LiveSection, TrialCta } from '@/components/site/sections';
import { getI18n } from '@/lib/i18n/server';

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t('Live Pilates classes online'), description: t('Up to 27 live 40-minute Pilates classes a week with BAYSE instructors: mat, sculpt, mobility, beginners, prenatal and more. See the timetable and book with a 7-day free trial.') };
}

export default async function LivePage() {
  return <SitePage><LiveSection /><TrialCta /></SitePage>;
}
