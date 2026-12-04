import { FormButton } from '@/components/ui/FormButton';
import { requireUser } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { communityStatus, namesFor } from '@/lib/community/data';
import { CommunityShell, Gate } from '@/components/community/Shell';
import { savePrefs, unblock } from '../actions';
import { getI18n } from '@/lib/i18n/server';
import { tx } from '@/lib/i18n/translate';

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t('Community privacy') };
}
export const dynamic = 'force-dynamic';

const INTERESTS = [['padel', tx('Padel')], ['walk', tx('Walks')], ['social', tx('Socials')], ['pilates_friends', tx('Pilates friends')], ['accountability', tx('Accountability')]] as const;

export default async function Settings({ searchParams }: { searchParams: Promise<{ e?: string; ok?: string }> }) {
  const { t } = await getI18n();
  const user = await requireUser('/community/settings');
  const status = await communityStatus();
  if (status !== 'ok') return <Gate status={status} />;
  const sp = await searchParams;
  const supabase = await createClient();
  const [{ data: prefs }, { data: blocks }, { data: profile }] = await Promise.all([
    supabase.from('discovery_prefs').select('*').eq('user_id', user.id).maybeSingle(),
    supabase.from('blocks').select('blocked_id, created_at').eq('blocker_id', user.id),
    supabase.from('profiles').select('display_name').eq('id', user.id).maybeSingle(),
  ]);
  // Names of people you blocked are not visible through public_names (by design), so show a neutral label.
  const names = await namesFor((blocks ?? []).map((b) => b.blocked_id as string));
  return (
    <CommunityShell active="/community/settings" title={t('Privacy')} intro={t('Other members see you as “{name}”. Change it in You.', { name: profile?.display_name ?? t('your display name') })} e={sp.e} ok={sp.ok}>
      <form action={savePrefs} className="space-y-4 rounded-card border border-stone bg-surface p-4">
        <input type="hidden" name="back" value="/community/settings" />
        <label className="flex items-start gap-3 text-sm"><input type="checkbox" name="discoverable" defaultChecked={prefs?.discoverable ?? false} className="mt-0.5 h-4 w-4 accent-ink" />
          <span><span className="font-semibold">{t('Let other members find me')}</span><span className="block text-muted">{t('Off by default. When on, members can see your display name and interests when looking for people to train with.')}</span></span></label>
        <label className="grid gap-1 text-sm"><span className="font-semibold">{t('My town or city (optional)')}</span>
          <input name="town" maxLength={60} defaultValue={prefs?.town ?? ''} placeholder={t('e.g. Birmingham')} autoComplete="address-level2" className="min-h-[44px] rounded-[10px] border border-stone bg-bg px-3 text-base" />
          <span className="text-muted">{t('Wherever you live, add it to find BAYSE members near you. Only shown to others when “Let other members find me” is on, and never more exact than the town.')}</span></label>
        <fieldset>
          <legend className="text-sm font-semibold">{t('I’m interested in')}</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {INTERESTS.map(([k, l]) => (
              <label key={k} className="cursor-pointer rounded-full border border-stone px-3.5 py-1.5 text-sm has-[:checked]:border-ink has-[:checked]:bg-ink has-[:checked]:text-bg">
                <input type="checkbox" name="interests" value={k} defaultChecked={(prefs?.interests ?? []).includes(k)} className="sr-only" />{t(l)}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="flex items-start gap-3 text-sm"><input type="checkbox" name="notify" defaultChecked={prefs?.notify_new_activities ?? true} className="mt-0.5 h-4 w-4 accent-ink" />
          <span><span className="font-semibold">{t('Tell me about new activities')}</span><span className="block text-muted">{t('For the interests above. Notifications start when BAYSE emails go live.')}</span></span></label>
        <label className="flex items-start gap-3 text-sm"><input type="checkbox" name="rankings" defaultChecked={prefs?.show_in_rankings ?? true} className="mt-0.5 h-4 w-4 accent-ink" />
          <span><span className="font-semibold">{t('Show my level and include me in the weekly league')}</span><span className="block text-muted">{t('Other members see your level beside your name and your place in this week’s league. Switch off to keep both private.')}</span></span></label>
        <FormButton className="rounded-full bg-ink px-5 py-2 text-sm font-bold text-bg">{t('Save')}</FormButton>
      </form>
      <section className="space-y-2">
        <h2 className="text-sm font-bold uppercase tracking-[0.1em]">{t('People you’ve blocked')}</h2>
        {(blocks ?? []).length ? (
          <ul className="space-y-2">
            {(blocks ?? []).map((b, i) => (
              <li key={b.blocked_id} className="flex items-center justify-between gap-3 rounded-card border border-stone bg-surface p-3 text-sm">
                <span>{names.get(b.blocked_id) ?? t('Blocked member {n}', { n: i + 1 })}</span>
                <form action={unblock}><input type="hidden" name="user_id" value={b.blocked_id} /><input type="hidden" name="back" value="/community/settings" /><FormButton className="rounded-full border border-stone px-3 py-1.5">{t('Unblock')}</FormButton></form>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-muted">{t('Nobody. You can block someone from the … menu on any post, reply or activity.')}</p>}
      </section>
    </CommunityShell>
  );
}
