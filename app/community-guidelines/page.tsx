import { LegalPage } from '@/components/site/LegalPage';
import { getI18n } from '@/lib/i18n/server';
import { GUIDELINES } from '@/components/legal';

export async function generateMetadata() {
  const { locale } = await getI18n();
  return { title: GUIDELINES[locale]?.title ?? 'Community guidelines' };
}

// English is written here. The other languages are in components/legal/index.ts (change them together).
export default async function Guidelines() {
  const { locale } = await getI18n();
  const translated = GUIDELINES[locale];
  if (translated) {
    return (
      <LegalPage title={translated.title} updatedLine={translated.updated}>
        <ul>{translated.items.map((item) => <li key={item}>{item}</li>)}</ul>
      </LegalPage>
    );
  }
  return (
    <LegalPage title="Community guidelines" updated="18 November 2026">
      <ul>
        <li>Be kind. Encourage, never compare bodies or weights.</li>
        <li>Keep it safe: meet at public places, and never share your home address or someone else&rsquo;s details.</li>
        <li>No selling, spam or medical advice. Share experiences, not diagnoses.</li>
        <li>Respect privacy. What is shared in a Circle stays in the Circle.</li>
        <li>Report anything that worries you. Our moderators review reports and can remove content or restrict accounts.</li>
      </ul>
    </LegalPage>
  );
}
