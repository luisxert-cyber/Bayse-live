import Link from 'next/link';
import { requireStaff } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { ukDate } from '@/lib/teach/format';

export const metadata = { title: 'Refer a friend' };
export const dynamic = 'force-dynamic';

type Person = { id: string; first_name: string | null; email: string | null } | null;
type Row = {
  id: string; created_at: string; joined_at: string | null; reward_status: string;
  reward_from: string | null; reward_to: string | null; last_error: string | null;
  referrer: Person; friend: Person;
};
const WAIT: Record<string, string> = {
  cancelling: 'Member is cancelling, so there is no payment to move',
  payment_overdue: 'Member has an overdue payment. Added when it clears',
  no_membership: 'Member has no running membership',
};
const who = (p: Person) => p?.first_name || p?.email || 'Member';

export default async function Referrals() {
  await requireStaff('plans');
  const supabase = await createClient();
  const { data } = await supabase.from('referrals')
    .select('id, created_at, joined_at, reward_status, reward_from, reward_to, last_error, referrer:profiles!referrals_referrer_id_fkey(id, first_name, email), friend:profiles!referrals_friend_id_fkey(id, first_name, email)')
    .order('created_at', { ascending: false }).limit(500);
  const rows = (data ?? []) as unknown as Row[];
  const joined = rows.filter((r) => r.joined_at);
  const added = rows.filter((r) => r.reward_status === 'applied').length;
  const owed = rows.filter((r) => r.reward_status === 'pending').length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Refer a friend</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">Every member with a running membership has a personal link (shown after sign-up and under You → Membership). When a friend who has never had a membership starts one through it, the member&rsquo;s next payment moves back 7 days. One free week per friend, no limit.</p>
      </div>
      <div className="grid grid-cols-3 gap-px border border-stone bg-stone">
        <div className="bg-bg p-4"><p className="text-xs uppercase tracking-[0.08em] text-muted">Friends joined</p><p className="mt-1 text-2xl font-bold">{joined.length}</p></div>
        <div className="bg-bg p-4"><p className="text-xs uppercase tracking-[0.08em] text-muted">Free weeks added</p><p className="mt-1 text-2xl font-bold">{added}</p></div>
        <div className="bg-bg p-4"><p className="text-xs uppercase tracking-[0.08em] text-muted">Free weeks waiting</p><p className="mt-1 text-2xl font-bold">{owed}</p></div>
      </div>
      {rows.length === 0 ? <p className="text-sm text-muted">No referrals yet.</p> : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border border-stone text-sm">
            <thead><tr className="text-left text-xs text-muted"><th className="p-2 font-normal">Member</th><th className="font-normal">Friend</th><th className="font-normal">Friend joined</th><th className="p-2 font-normal">Free week</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-stone align-top">
                  <td className="p-2">{r.referrer ? <Link href={`/admin/members/${r.referrer.id}`} className="underline">{who(r.referrer)}</Link> : '—'}</td>
                  <td className="py-2">{r.friend ? <Link href={`/admin/members/${r.friend.id}`} className="underline">{who(r.friend)}</Link> : '—'}</td>
                  <td className="py-2">{r.joined_at ? ukDate(r.joined_at) : 'Not yet: used the link, no membership'}</td>
                  <td className="p-2">
                    {r.reward_status === 'applied' ? `Added${r.reward_from && r.reward_to ? `: payment moved from ${ukDate(r.reward_from)} to ${ukDate(r.reward_to)}` : ''}`
                      : r.reward_status === 'pending' ? `Waiting. ${WAIT[r.last_error ?? ''] ?? (r.last_error ? 'Could not be added yet; it is tried again automatically' : 'Being added')}`
                      : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
