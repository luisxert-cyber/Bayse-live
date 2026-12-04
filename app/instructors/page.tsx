import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { SitePage } from '@/components/site/SitePage';
import { wrap } from '@/components/site/sections';
import { photoUrl, money } from '@/lib/teach/format';
import { getI18n } from '@/lib/i18n/server';

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t('Our instructors'), description: t('Meet the BAYSE instructors and book a 40-minute 1-to-1 by live video.') };
}
export const dynamic = 'force-dynamic';

export default async function Instructors() {
  const { t, l } = await getI18n();
  const supabase = await createClient();
  const [{ data: team }, { data: settings }] = await Promise.all([
    supabase.from('instructors').select('slug, display_name, headline, photos, specialities, offers_private').eq('status', 'published').eq('active', true).order('sort').order('display_name'),
    supabase.from('booking_settings').select('price_pence, session_minutes').single(),
  ]);
  return (
    <SitePage>
      <section className={`${wrap} py-10`}>
        <p className="eyebrow">{t('The BAYSE Club')}</p>
        <h1 className="mt-3 text-[40px] leading-none sm:text-[56px]">{t('Our instructors')}</h1>
        <p className="mt-4 max-w-[52ch] text-lg text-muted">{t('The same team that teaches in our studios. Join their live classes, or book a {minutes}-minute 1-to-1 by live video for {price}.', { minutes: settings?.session_minutes ?? 40, price: money(settings?.price_pence ?? 4499) })}</p>
        <ul className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {(team ?? []).map((person) => (
            <li key={person.slug}>
              <Link href={l(`/instructors/${person.slug}`)} className="group block" data-instructor-card>
                <div className="aspect-[4/5] overflow-hidden border border-stone bg-surface">
                  {person.photos?.[0] ? <img src={photoUrl(person.photos[0])} alt={person.display_name} className="h-full w-full object-cover transition group-hover:scale-[1.02]" /> : <div className="flex h-full items-center justify-center text-5xl font-bold text-muted">{person.display_name[0]}</div>}
                </div>
                <p className="mt-3 text-lg font-bold uppercase">{person.display_name}</p>
                {person.headline && <p className="text-sm text-muted">{person.headline}</p>}
                <p className="mt-1 text-xs font-bold uppercase tracking-[0.1em] group-hover:underline">{person.offers_private ? t('Meet and book') : t('Meet')} ›</p>
              </Link>
            </li>
          ))}
        </ul>
        {!team?.length && (
          <div className="mt-8 border border-dashed border-stone p-8 text-center" data-instructors-soon>
            <p className="text-xs font-bold uppercase tracking-[0.14em]">{t('Coming soon')}</p>
            <p className="mx-auto mt-3 max-w-[46ch] text-lg">{t('Meet the team behind your live classes and 1-to-1s.')}</p>
            <p className="mx-auto mt-2 max-w-[52ch] text-sm text-muted">{t('Instructor profiles and 1-to-1 booking open here shortly. We’ll let you know as soon as booking opens.')}</p>
            <Link href={l('/live-classes')} className="mt-5 inline-flex min-h-[44px] items-center border border-white px-5 text-xs font-bold uppercase tracking-[0.06em] hover:bg-white hover:text-black">{t('See the live timetable')}</Link>
          </div>
        )}
      </section>
    </SitePage>
  );
}
