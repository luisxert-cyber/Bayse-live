import { redirect } from 'next/navigation';
import { getI18n } from '@/lib/i18n/server';

// The community has its own page now. Old links to /clubs still work.
export default async function ClubsPage() {
  const { l } = await getI18n();
  redirect(l('/the-community'));
}
