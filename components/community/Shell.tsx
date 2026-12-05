import Link from 'next/link';
import { Notice, buttonClass } from '@/components/ui';
import type { Status } from '@/lib/community/data';
import { getI18n } from '@/lib/i18n/server';
import { tx } from '@/lib/i18n/translate';
import { rich } from '@/lib/i18n/rich';

// Each part of the community with a plain one-line explanation, so it is clear what is what.
export const TABS = [
  ['/community', tx('Feed'), tx('Posts, wins and questions from everyone, with the BAYSE team.')],
  ['/community/chat', tx('Chat'), tx('One open chat room for every member. Say hello and chat in real time.')],
  ['/community/circles', tx('Circles'), tx('Small groups you join, who train at similar times and keep each other going.')],
  ['/community/clubs', tx('Clubs'), tx('Meet up in real life: padel, walks and socials arranged by members.')],
  ['/community/together', tx('Find friends'), tx('Members who share your interests, and what is coming up for you.')],
  ['/community/settings', tx('Privacy'), tx('What other members can see about you, and who you have blocked.')],
] as const;

const OK: Record<string, string> = { reported: tx('Thanks. Your report has gone to the BAYSE team.'), blocked: tx('Blocked. You won’t see each other’s posts, comments or activities.'), saved: tx('Saved.') };

export async function CommunityShell({ active, title, intro, returnLink, e, ok, children }: { active: string; title: string; intro?: string; returnLink?: { href: string; label: string }; e?: string; ok?: string; children: React.ReactNode }) {
  const { t } = await getI18n();
  return (
    <main className="page space-y-5">
      <div>
        {returnLink && <Link href={returnLink.href} className="mb-1 inline-flex min-h-11 items-center gap-1 text-sm text-muted hover:text-ink">{returnLink.label}</Link>}
        <h1 className="text-[30px] leading-none [overflow-wrap:anywhere]">{title}</h1>
        {intro && <p className="mt-2 text-muted">{intro}</p>}
      </div>
      <nav aria-label={t('Community')} className="flex flex-wrap gap-1">
        {TABS.map(([href, label]) => (
          <Link key={href} href={href} aria-current={active === href ? (returnLink ? 'location' : 'page') : undefined}
            className="inline-flex min-h-11 items-center rounded-full border border-stone px-3 text-sm font-medium aria-[current=page]:border-ink aria-[current=page]:bg-ink aria-[current=page]:text-bg aria-[current=location]:border-ink aria-[current=location]:bg-ink aria-[current=location]:text-bg">{t(label)}</Link>
        ))}
      </nav>
      {TABS.filter(([href]) => href === active).map(([href, label, about]) => (
        <p key={href} className="border-l-2 border-ink pl-3 text-sm"><span className="font-bold">{t(label)}.</span> <span className="text-muted">{t(about)}</span></p>
      ))}
      {e && <Notice tone="error">{t(e)}</Notice>}
      {ok && OK[ok] && <Notice tone="success">{t(OK[ok])}</Notice>}
      {children}
    </main>
  );
}

export async function Gate({ status }: { status: Status }) {
  const { t } = await getI18n();
  const copy: Record<Exclude<Status, 'ok'>, [string, string, string, string]> = {
    sign_in: [tx('Sign in to join the community'), tx('Create your account or sign in to meet other BAYSE members.'), '/sign-in?next=/community', tx('Sign in')],
    membership: [tx('Community comes with your membership'), tx('Your feed, Circles and the Padel, Walk and Social Clubs are included in every BAYSE plan, including the 7-day free trial.'), '/you/membership', tx('See memberships')],
    profile: [tx('Finish your profile first'), tx('Choose the name other members will see and confirm you are 18 or over.'), '/start/name', tx('Finish my profile')],
    restricted: [tx('Community access is paused'), tx('Your community access has been paused by the BAYSE team. Contact us if you think this is a mistake.'), '/you', tx('Go to You')],
  };
  if (status === 'ok') return null;
  const [head, b, href, cta] = copy[status];
  return (
    <main className="page space-y-5">
      <h1 className="text-[30px] leading-none">{t('Community')}</h1>
      <div className="overflow-hidden rounded-card border border-stone bg-surface">
        <img src="/images/community-selfie.webp" alt={t('BAYSE members together after a class')} className="aspect-[16/9] w-full object-cover" />
        <div className="space-y-2 p-5">
          <h2 className="text-xl uppercase">{t(head)}</h2>
          <p className="text-muted">{t(b)}</p>
          <Link href={href} className={`${buttonClass('primary')} mt-2`}>{t(cta)}</Link>
        </div>
      </div>
      <section className="space-y-2">
        <h2 className="text-sm font-bold uppercase tracking-[0.1em]">{t('Circles waiting for you')}</h2>
        <div className="flex flex-wrap gap-2">
          {[tx('Early Birds'), tx('Beginners Together'), tx('Lunchtime Movers'), tx('Evening Unwind'), tx('Strong & Sculpt Squad'), tx('Mums on the Move')].map((c) => (
            <span key={c} className="rounded-full border border-stone bg-surface px-3.5 py-1.5 text-sm">{t(c)}</span>
          ))}
        </div>
      </section>
      <div className="grid grid-cols-2 gap-2">
        <img src="/images/community-studio-sign.webp" alt={t('BAYSE members in front of the BAYSE sign')} className="aspect-square w-full rounded-card object-cover" style={{ objectPosition: '50% 35%' }} />
        <img src="/images/community-friends.webp" alt={t('BAYSE members together in the studio')} className="aspect-square w-full rounded-card object-cover" />
      </div>
      <ul className="grid gap-2 text-sm text-muted">
        <li>🗣️ {rich(t('<b>The feed</b>: wins, questions, recipes and encouragement, with the BAYSE team.'), 'font-semibold text-ink')}</li>
        <li>💬 {rich(t('<b>General Chat</b>: one open chat room for every member.'), 'font-semibold text-ink')}</li>
        <li>👯 {rich(t('<b>Circles</b>: small groups who train at similar times and keep each other going.'), 'font-semibold text-ink')}</li>
        <li>🎾 {rich(t('<b>Clubs</b>: padel games, walks and socials, arranged by members near you.'), 'font-semibold text-ink')}</li>
      </ul>
    </main>
  );
}
