import { FormButton } from '@/components/ui/FormButton';
import Link from 'next/link';
import { requireStaff, canUse } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { Notice } from '@/components/ui';
import { money } from '@/lib/teach/format';
import { saveMaxDevices, markCancellationDone } from './settings-actions';
import { setInstructorStatus } from './staff/actions';

export const metadata = { title: 'Dashboard' };
export const dynamic = 'force-dynamic';

type M = Record<string, number> & { plans: { plan: string; paying: number; trialing: number; mrr_pence: number }[]; signups_by_week: { week: string; n: number }[] };

function Tile({ label, value, sub, href, strong }: { label: string; value: string | number; sub?: string; href?: string; strong?: boolean }) {
  const body = (
    <div className={`h-full bg-bg p-4 ${href ? 'hover:bg-surface' : ''}`}>
      <p className="text-xs uppercase tracking-[0.08em] text-muted">{label}</p>
      <p className={`mt-1 font-bold ${strong ? 'text-3xl' : 'text-2xl'}`}>{value}</p>
      {sub && <p className="mt-0.5 text-xs text-muted">{sub}</p>}
    </div>
  );
  return href ? <Link href={href} className="block">{body}</Link> : body;
}

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section><p className="mb-2 text-sm font-bold uppercase tracking-[0.08em]">{title}</p>{children}</section>
);
const Grid = ({ children, cols = 4 }: { children: React.ReactNode; cols?: number }) => (
  <div className={`grid grid-cols-2 gap-px border border-stone bg-stone ${cols === 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-4'}`}>{children}</div>
);

export default async function Dashboard({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { roles } = await requireStaff('overview');
  const canApprove = canUse(roles, 'staff');
  const sp = await searchParams;
  const supabase = await createClient();
  const [{ data }, { data: period }, { data: sharing }, { data: site }, { data: cancels }, { data: waiting }] = await Promise.all([
    supabase.rpc('admin_metrics'),
    supabase.rpc('pay_period', { p_offset: 0 }).single(),
    supabase.rpc('device_sharing_signals'),
    supabase.from('site_settings').select('max_devices').single(),
    supabase.from('cancellation_requests').select('id, user_id, stripe_subscription_id, requested_at, ends_at, final_payment, profiles!cancellation_requests_user_id_fkey(email, first_name)').eq('status', 'pending').order('requested_at'),
    supabase.from('instructors').select('id, display_name, headline, updated_at, profiles(email)').eq('status', 'pending').order('updated_at'),
  ]);
  const pendingInstructors = (canApprove ? waiting ?? [] : []) as unknown as { id: string; display_name: string; headline: string | null; updated_at: string; profiles: { email: string | null } | null }[];
  const pendingCancels = (cancels ?? []) as unknown as { id: string; user_id: string; stripe_subscription_id: string; requested_at: string; ends_at: string | null; final_payment: boolean; profiles: { email: string | null; first_name: string | null } | null }[];
  const shared = (sharing ?? []) as { user_id: string; email: string | null; name: string | null; devices: number; blocked_30d: number; last_blocked: string }[];
  const m = (data ?? {}) as M;
  const p = period as { period_start: string; period_end: string } | null;
  const { data: pay } = p ? await supabase.rpc('instructor_pay', { p_from: p.period_start, p_to: p.period_end }) : { data: [] };
  const owed = ((pay ?? []) as { amount_pence: number }[]).reduce((a, x) => a + x.amount_pence, 0);
  const weeks = m.signups_by_week ?? [];
  const peak = Math.max(1, ...weeks.map((w) => w.n));
  const conversion = m.accounts ? Math.round(((m.paying ?? 0) / m.accounts) * 100) : 0;
  const todo = [
    pendingCancels.length ? [`${pendingCancels.length} cancellation${pendingCancels.length > 1 ? 's' : ''} to finish in Stripe`, '/admin#cancellations'] : null,
    m.sessions_requests ? [`${m.sessions_requests} 1-to-1 request${m.sessions_requests > 1 ? 's' : ''} waiting`, '/admin/sessions'] : null,
    m.refunds_due ? [`${m.refunds_due} refund${m.refunds_due > 1 ? 's' : ''} to make in Stripe`, '/admin/sessions'] : null,
    m.instructors_pending ? [`${m.instructors_pending} instructor${m.instructors_pending > 1 ? 's' : ''} waiting for approval`, pendingInstructors.length ? '/admin#approvals' : '/admin/staff'] : null,
    m.open_reports ? [`${m.open_reports} community report${m.open_reports > 1 ? 's' : ''} to review`, '/admin/reports'] : null,
    shared.length ? [`${shared.length} member${shared.length > 1 ? 's' : ''} may be sharing a login`, '/admin#sharing'] : null,
    m.past_due ? [`${m.past_due} member${m.past_due > 1 ? 's' : ''} with a failed payment`, '/admin/members'] : null,
  ].filter(Boolean) as [string, string][];

  return (
    <div className="space-y-7">
      <div>
        <h1 className="text-xl font-semibold">Dashboard</h1>
        <p className="mt-1 text-sm text-muted">The BAYSE Club at a glance. {m.test_accounts ? `${m.test_accounts} automatic test accounts are left out of these figures.` : ''}</p>
      </div>
      <Notice tone="warning" title="Payments are in test mode">Stripe is not connected for real payments yet, so revenue shows £0 until it is. Member, trial and activity numbers are live.</Notice>

      {todo.length > 0 && (
        <section className="border border-white p-4">
          <p className="font-bold">Needs you</p>
          <ul className="mt-2 space-y-1 text-sm">{todo.map(([t, href]) => <li key={t}><Link href={href} className="underline">{t}</Link></li>)}</ul>
        </section>
      )}

      {sp.ok === 'published' && <Notice tone="success">Approved. Their profile is live on the website.</Notice>}

      {pendingInstructors.length > 0 && (
        <section id="approvals" className="border border-white p-4">
          <p className="font-bold">Instructors waiting for approval</p>
          <p className="mt-1 text-sm text-muted">They have filled in their profile and sent it to you. Approving puts it on the website and clears the “waiting for approval” message on their side.</p>
          <ul className="mt-3 divide-y divide-stone text-sm">
            {pendingInstructors.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="min-w-0"><b>{i.display_name}</b> <span className="text-muted">{i.profiles?.email ? `· ${i.profiles.email} ` : ''}· sent {new Date(i.updated_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span>{i.headline && <><br /><span className="text-muted">{i.headline}</span></>}</span>
                <span className="flex flex-wrap gap-2">
                  <Link href={`/admin/staff/${i.id}`} className="inline-flex min-h-[36px] items-center border border-stone px-3 text-xs font-bold uppercase">Review</Link>
                  <form action={setInstructorStatus}><input type="hidden" name="id" value={i.id} /><input type="hidden" name="status" value="published" /><input type="hidden" name="back" value="dashboard" /><FormButton className="inline-flex min-h-[36px] items-center border border-white bg-white px-3 text-xs font-bold uppercase text-black">Approve</FormButton></form>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {pendingCancels.length > 0 && (
        <section id="cancellations" className="border border-white p-4">
          <p className="font-bold">Cancellations to finish in Stripe</p>
          <p className="mt-1 text-sm text-muted">These members cancelled in the app, but the site could not tell Stripe (the Stripe key needs “Subscriptions: Write”). Cancel each one in Stripe so they are not charged, then tick it off.</p>
          <ul className="mt-3 divide-y divide-stone text-sm">
            {pendingCancels.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="min-w-0"><Link href={`/admin/members/${c.user_id}`} className="underline">{c.profiles?.first_name ?? c.profiles?.email ?? 'Member'}</Link> <span className="text-muted">· {c.profiles?.email} · asked {new Date(c.requested_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} · should end {c.ends_at ? new Date(c.ends_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : 'now'}{c.final_payment ? ' (one final payment first)' : ' (no more payments)'} · <span className="font-mono text-xs">{c.stripe_subscription_id}</span></span></span>
                <form action={markCancellationDone}><input type="hidden" name="id" value={c.id} /><FormButton className="inline-flex min-h-[36px] items-center border border-white px-3 text-xs font-bold uppercase">Done in Stripe</FormButton></form>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Section title="Members">
        <Grid>
          <Tile strong label="Accounts" value={m.accounts ?? 0} sub={`${m.new_7d ?? 0} new this week · ${m.new_30d ?? 0} in 30 days`} href="/admin/members" />
          <Tile strong label="With access now" value={m.with_access ?? 0} sub={`${m.manual_access ?? 0} by code or added by BAYSE`} />
          <Tile strong label="On free trial" value={m.trialing ?? 0} />
          <Tile strong label="Paying" value={m.paying ?? 0} sub={`${conversion}% of accounts`} />
          <Tile label="Cancelling at period end" value={m.cancelling ?? 0} />
          <Tile label="Cancelled (30 days)" value={m.cancelled_30d ?? 0} />
          <Tile label="Failed payments" value={m.past_due ?? 0} />
          <Tile label="Studio members linked" value={m.studio_linked ?? 0} />
        </Grid>
      </Section>

      <Section title="Sign-ups, last 8 weeks">
        <div className="flex h-36 items-end gap-2 border border-stone p-4" role="img" aria-label={`Weekly sign-ups: ${weeks.map((w) => w.n).join(', ')}`}>
          {weeks.map((w) => (
            <div key={w.week} className="flex flex-1 flex-col items-center gap-1">
              <span className="text-xs">{w.n || ''}</span>
              <div className="w-full bg-white" style={{ height: `${Math.max(2, (w.n / peak) * 80)}px` }} />
              <span className="text-[10px] text-muted">{new Date(w.week).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Revenue">
        <Grid cols={3}>
          <Tile strong label="Monthly recurring revenue" value={money(m.mrr_pence)} sub="From active paid memberships" href="/admin/plans" />
          <Tile strong label="1-to-1s paid this month" value={money(m.sessions_revenue_month_pence)} href="/admin/sessions" />
          <Tile strong label="Instructor pay this period" value={money(owed)} sub={p ? `${new Date(p.period_start).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} to ${new Date(p.period_end).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}` : undefined} href="/admin/pay" />
        </Grid>
        {(m.plans ?? []).length > 0 && (
          <table className="mt-3 w-full border border-stone text-sm">
            <thead><tr className="text-left text-xs text-muted"><th className="p-2 font-normal">Plan</th><th className="font-normal">Paying</th><th className="font-normal">Trial</th><th className="p-2 text-right font-normal">Monthly</th></tr></thead>
            <tbody>{m.plans.map((pl) => <tr key={pl.plan} className="border-t border-stone"><td className="p-2">{pl.plan}</td><td>{pl.paying}</td><td>{pl.trialing}</td><td className="p-2 text-right font-bold">{money(pl.mrr_pence)}</td></tr>)}</tbody>
          </table>
        )}
      </Section>

      <section id="sharing">
        <p className="mb-2 text-sm font-bold uppercase tracking-[0.08em]">Account sharing</p>
        {sp.devices && <div className="mb-2"><Notice tone="success">Device limit saved.</Notice></div>}
        <div className="border border-stone p-4 text-sm">
          <form action={saveMaxDevices} className="flex flex-wrap items-end gap-2">
            <label className="grid gap-1">Devices per membership<input name="max_devices" type="number" min={1} max={10} defaultValue={site?.max_devices ?? 2} className="w-24 border border-stone bg-bg px-3 py-2" /></label>
            <FormButton className="inline-flex min-h-[40px] items-center border border-white px-4 text-xs font-bold uppercase">Save</FormButton>
          </form>
          <p className="mt-2 text-xs text-muted">Members who try to use BAYSE on more devices are asked to remove one first. Staff accounts are not limited.</p>
          <ul className="mt-3 divide-y divide-stone">
            {shared.map((u) => <li key={u.user_id} className="flex flex-wrap justify-between gap-2 py-2"><Link href={`/admin/members/${u.user_id}`} className="underline">{u.name ?? u.email}</Link><span className="text-xs text-muted">Turned away {u.blocked_30d} time{u.blocked_30d > 1 ? 's' : ''} in 30 days · {u.devices} devices registered</span></li>)}
            {!shared.length && <li className="py-2 text-xs text-muted">Nobody has hit the device limit in the last 30 days.</li>}
          </ul>
        </div>
      </section>

      <Section title="Activity and team">
        <Grid>
          <Tile label="Classes done (7 days)" value={m.workouts_7d ?? 0} sub={`by ${m.active_members_7d ?? 0} members`} />
          <Tile label="1-to-1s this month" value={m.sessions_month ?? 0} sub={`${m.credits_unused ?? 0} coaching credits unused`} href="/admin/sessions" />
          <Tile label="Instructors" value={m.instructors ?? 0} sub={m.instructors_pending ? `${m.instructors_pending} to approve` : undefined} href="/admin/staff" />
          <Tile label="Filmed classes live" value={m.video_classes ?? 0} href="/admin/on-demand" />
        </Grid>
      </Section>
    </div>
  );
}
