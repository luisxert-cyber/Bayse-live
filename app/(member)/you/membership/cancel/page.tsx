import { FormButton } from '@/components/ui/FormButton';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { Card, buttonClass } from '@/components/ui';
import { fmtDateY } from '@/lib/data/member';
import { HTML_LANG } from '@/lib/i18n/config';
import { rich } from '@/lib/i18n/rich';
import { cancelPlan } from '@/lib/billing/cancel';
import { SUPPORT_EMAIL } from '@/lib/site/offer';
import { cancelMembership } from './actions';
import { getI18n } from '@/lib/i18n/server';

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t('Cancel membership') };
}
export const dynamic = 'force-dynamic';

// One clear screen: what happens, on which date, and one button. No questions, no hoops.
export default async function Cancel() {
  const { t, locale } = await getI18n();
  const user = await requireUser('/you/membership/cancel');
  const supabase = await createClient();
  const { data: sub } = await supabase.from('subscriptions')
    .select('status, trial_end, current_period_end, cancel_at_period_end, cancel_at, plans(name), prices(billing_interval)')
    .eq('user_id', user.id).in('status', ['trialing', 'active', 'past_due']).order('created_at', { ascending: false }).limit(1).maybeSingle();
  if (!sub) redirect('/you/membership?cancel=none');
  if (sub.cancel_at_period_end || sub.cancel_at) redirect('/you/membership?cancel=already');
  const annual = (sub.prices as unknown as { billing_interval: string } | null)?.billing_interval === 'year';
  const plan = cancelPlan(sub.status as string, sub.current_period_end as string | null, sub.trial_end as string | null, new Date(), annual ? 'year' : '28_days');
  const name = (sub.plans as unknown as { name: string } | null)?.name ?? t('your membership');
  const fmtDate = (iso: string) => fmtDateY(iso, new Date(), HTML_LANG[locale]);
  return (
    <main className="page space-y-5">
      <Link href="/you/membership" className="text-sm text-muted hover:text-ink">{t('← Membership')}</Link>
      <h1 className="text-xl font-semibold">{t('Cancel {name}', { name })}</h1>
      <Card data-cancel-summary>
        {plan.trial ? (
          <>
            <p className="font-medium">{t('You will not be charged.')}</p>
            <p className="mt-2 text-sm text-muted">{rich(t('Your free trial carries on until <b>{date}</b> and then ends. No payment is taken.', { date: fmtDate(plan.endsAt) }))}</p>
          </>
        ) : plan.finalPayment ? (
          <>
            <p className="font-medium">{t('Your membership ends on {date}.', { date: fmtDate(plan.endsAt) })}</p>
            <p className="mt-2 text-sm text-muted">{rich(t('Cancelling needs 28 days’ notice. Your next payment on <b>{pay}</b> is your last, and you keep everything until <b>{end}</b>. Nothing is taken after that.', { pay: fmtDate(plan.finalPaymentOn!), end: fmtDate(plan.endsAt) }))}</p>
          </>
        ) : (
          <>
            <p className="font-medium">{t('Your membership ends on {date}.', { date: fmtDate(plan.endsAt) })}</p>
            <p className="mt-2 text-sm text-muted">{annual ? `${t('Your annual membership runs to the end of the year you have paid for and does not renew.')} ` : ''}{t('No more payments are taken. You keep everything until then.')}</p>
          </>
        )}
        <form action={cancelMembership} className="mt-5 space-y-2">
          <FormButton className={buttonClass('danger', true)}>{t('Cancel my membership')}</FormButton>
          <Link href="/you/membership" className={buttonClass('secondary', true)}>{t('Keep my membership')}</Link>
        </form>
      </Card>
      <p className="text-xs text-muted">{t('Joined in the last 14 days, or need to leave sooner because your circumstances have changed? Email us and we will sort it out. Your plan, progress and community posts stay on your account if you come back.')} <a href={`mailto:${SUPPORT_EMAIL}`} className="underline">{SUPPORT_EMAIL}</a></p>
    </main>
  );
}
