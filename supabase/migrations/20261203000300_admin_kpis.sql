-- Exec KPIs for the back-office Reports screen: one row per calendar month (UK time) for the last 12 months,
-- the current month being part-complete. Admins only. Test accounts (@example.com) are left out.
--
-- How each figure is worked out (the database keeps no payment history, so past months are rebuilt from
-- each subscription's dates):
--   member        = a subscription that reached its first charge (after any free trial) and has not ended.
--   mrr           = members' prices as a monthly amount (28-day price x 13/12, yearly price / 12) at the month end.
--   revenue       = estimate: every renewal date that fell in the month x the member's price, plus paid 1-to-1s.
--                   Stripe remains the record of what was actually taken.
--   churn         = cancellations in the month / members at the start of the month.
--   active_30d    = people who joined a live class, logged a workout or completed a 1-to-1 in the 30 days to the month end.
--   live classes have no capacity, so instead of utilisation and occupancy: show-up rate and members per class.
create or replace function public.admin_kpis() returns jsonb
language plpgsql stable security definer set search_path to '' as $$
declare r jsonb;
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  with m as (
    select x.m_start,
      least(now(), ((x.m_start at time zone 'Europe/London') + interval '1 month') at time zone 'Europe/London') as m_end
    from (
      select (date_trunc('month', now() at time zone 'Europe/London') - make_interval(months => gs)) at time zone 'Europe/London' as m_start
      from generate_series(0, 11) gs
    ) x
  ),
  real_users as (
    select u.id from auth.users u where not coalesce(u.is_anonymous, false) and u.email not ilike '%@example.com'
  ),
  subs as (
    select s.user_id, s.status, s.trial_end,
      coalesce(s.trial_end, s.created_at) as paid_from,
      case when s.status = 'canceled' then s.updated_at end as ended_at,
      coalesce(pr.amount_pence, 0) as amount_pence,
      case pr.billing_interval when 'year' then interval '1 year' when 'month' then interval '1 month' else interval '28 days' end as cycle,
      coalesce(case pr.billing_interval when 'year' then pr.amount_pence / 12.0 when '28_days' then pr.amount_pence * 13 / 12.0 else pr.amount_pence end, 0) as monthly_pence
    from public.subscriptions s join real_users u on u.id = s.user_id left join public.prices pr on pr.id = s.price_id
    where s.status not in ('incomplete', 'incomplete_expired')
  ),
  -- Ending within a day of the first charge date means the trial was cancelled: never a member.
  mem as (
    select * from subs where status <> 'trialing' and (ended_at is null or ended_at > paid_from + interval '1 day')
  ),
  trials as (
    select t.user_id, t.trial_end,
      (t.status <> 'trialing' and (t.ended_at is null or t.ended_at > t.trial_end + interval '1 day')) as converted,
      exists (select 1 from public.private_sessions ps where ps.member_id = t.user_id and ps.payment = 'paid') as bought_session
    from subs t where t.trial_end is not null and t.trial_end <= now()
  ),
  activity as (
    select b.user_id, b.joined_at as at from public.live_class_bookings b where b.joined_at is not null
    union all select w.user_id, w.completed_at from public.workout_completions w
    union all select ps.member_id, ps.starts_at from public.private_sessions ps where ps.status = 'completed'
  ),
  rows as (
    select m.m_start, m.m_end,
      (select count(*) from mem where paid_from <= m.m_end and (ended_at is null or ended_at > m.m_end))::int as live_members,
      (select count(*) from mem where paid_from <= m.m_start and (ended_at is null or ended_at > m.m_start))::int as members_at_start,
      (select coalesce(sum(monthly_pence), 0) from mem where paid_from <= m.m_end and (ended_at is null or ended_at > m.m_end))::int as mrr_pence,
      (select count(*) from mem where paid_from > m.m_start and paid_from <= m.m_end)::int as joiners,
      (select count(*) from mem where ended_at > m.m_start and ended_at <= m.m_end)::int as cancellations,
      (select coalesce(sum(x.amount_pence), 0) from mem x
          cross join lateral generate_series(x.paid_from, coalesce(x.ended_at - interval '1 hour', now()), x.cycle) d
        where d > m.m_start and d <= m.m_end)::int
      + (select coalesce(sum(ps.price_pence), 0) from public.private_sessions ps join real_users u on u.id = ps.member_id
        where ps.payment = 'paid' and ps.created_at > m.m_start and ps.created_at <= m.m_end)::int as revenue_pence,
      (select round((avg(extract(epoch from (m.m_end - paid_from)) / 2629800.0))::numeric, 1) from mem
        where paid_from <= m.m_end and (ended_at is null or ended_at > m.m_end)) as length_avg_months,
      (select round((percentile_cont(0.5) within group (order by extract(epoch from (m.m_end - paid_from)) / 2629800.0))::numeric, 1) from mem
        where paid_from <= m.m_end and (ended_at is null or ended_at > m.m_end)) as length_median_months,
      (select count(distinct a.user_id) from activity a join real_users u on u.id = a.user_id
        where a.at > m.m_end - interval '30 days' and a.at <= m.m_end)::int as active_30d,
      lc.booked, lc.attended, lc.classes,
      (select count(*) from trials t where t.trial_end > m.m_start and t.trial_end <= m.m_end)::int as trials_ended,
      (select count(*) from trials t where t.trial_end > m.m_start and t.trial_end <= m.m_end and t.converted)::int as trials_to_member,
      (select count(*) from trials t where t.trial_end > m.m_start and t.trial_end <= m.m_end and not t.converted and t.bought_session)::int as trials_to_session
    from m
    cross join lateral (
      select count(*)::int as booked, count(*) filter (where b.joined_at is not null)::int as attended,
        count(distinct (b.class_id, b.class_date))::int as classes
      from public.live_class_bookings b join real_users u on u.id = b.user_id
      where b.status = 'booked' and b.class_date >= (m.m_start at time zone 'Europe/London')::date
        and b.class_date <= ((m.m_end at time zone 'Europe/London') - interval '1 second')::date
    ) lc
  )
  select jsonb_agg(jsonb_build_object(
    'month', to_char(m_start at time zone 'Europe/London', 'YYYY-MM'),
    'mrr_pence', mrr_pence, 'revenue_pence', revenue_pence,
    'live_members', live_members, 'members_at_start', members_at_start, 'joiners', joiners, 'cancellations', cancellations,
    'length_avg_months', length_avg_months, 'length_median_months', length_median_months,
    'active_30d', active_30d, 'booked', booked, 'attended', attended, 'classes', classes,
    'trials_ended', trials_ended, 'trials_to_member', trials_to_member, 'trials_to_session', trials_to_session
  ) order by m_start) into r from rows;
  return r;
end $$;
revoke all on function public.admin_kpis() from public, anon;
grant execute on function public.admin_kpis() to authenticated;
