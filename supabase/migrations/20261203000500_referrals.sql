-- Refer a friend. A member with a running membership gets a personal link. When a friend who has never
-- had a membership starts one through that link, the member earns a free week: their next payment is
-- moved back 7 days in Stripe. No limit on how many friends, one free week per friend.
-- Everything here is written by the server (service role). Members can only read their own.

create table if not exists public.referral_codes (
  user_id        uuid primary key references public.profiles (id) on delete cascade,
  code           text not null unique check (code ~ '^[A-Z0-9]{6,12}$'),
  created_at     timestamptz not null default now(),
  -- A short lock while free weeks are being added in Stripe, so two friends joining at the same
  -- moment add two weeks, never one.
  applying_until timestamptz
);
alter table public.referral_codes enable row level security;
create policy referral_codes_read on public.referral_codes for select to authenticated using (user_id = auth.uid() or public.is_admin());

create table if not exists public.referrals (
  id                uuid primary key default gen_random_uuid(),
  referrer_id       uuid not null references public.profiles (id) on delete cascade,
  -- A friend can only ever be referred once, by one member.
  friend_id         uuid not null unique references public.profiles (id) on delete cascade,
  created_at        timestamptz not null default now(),
  -- When the friend's membership started. Empty until then: no membership, no free week.
  joined_at         timestamptz,
  -- waiting: friend has not started a membership yet. pending: friend joined, free week still to be added.
  -- applied: the member's next payment has been moved back a week.
  reward_status     text not null default 'waiting' check (reward_status in ('waiting', 'pending', 'applied')),
  reward_from       timestamptz,
  reward_to         timestamptz,
  reward_applied_at timestamptz,
  stripe_subscription_id text,
  last_error        text,
  check (referrer_id <> friend_id)
);
create index if not exists referrals_referrer on public.referrals (referrer_id, reward_status);
alter table public.referrals enable row level security;
create policy referrals_read on public.referrals for select to authenticated using (referrer_id = auth.uid() or public.is_admin());

-- The signed-in member's own code, made the first time it is asked for. Only members with a running
-- membership have one: the reward moves their next payment, so there has to be a payment to move.
create or replace function public.my_referral_code()
returns text language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  v_code text;
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
begin
  if me is null then return null; end if;
  if not exists (select 1 from public.subscriptions s where s.user_id = me and s.status in ('trialing', 'active', 'past_due')) then
    return null;
  end if;
  select code into v_code from public.referral_codes where user_id = me;
  if v_code is not null then return v_code; end if;
  for attempt in 1..6 loop
    select string_agg(substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1), '') into v_code from generate_series(1, 8);
    begin
      insert into public.referral_codes (user_id, code) values (me, v_code);
      return v_code;
    exception when unique_violation then
      -- Either this member's code was made a moment ago in another tab, or the letters clashed: look, then try again.
      select code into v_code from public.referral_codes where user_id = me;
      if v_code is not null then return v_code; end if;
    end;
  end loop;
  return null;
end $$;
revoke all on function public.my_referral_code() from public, anon;
grant execute on function public.my_referral_code() to authenticated;

-- The friends who joined through the signed-in member's link: first name only, never their email.
create or replace function public.my_referrals()
returns table (friend_name text, joined_at timestamptz, reward_status text, reward_to timestamptz)
language sql stable security definer set search_path = '' as $$
  select coalesce(nullif(trim(p.first_name), ''), 'A friend'), r.joined_at, r.reward_status, r.reward_to
  from public.referrals r join public.profiles p on p.id = r.friend_id
  where r.referrer_id = auth.uid() and r.joined_at is not null
  order by r.joined_at desc
$$;
revoke all on function public.my_referrals() from public, anon;
grant execute on function public.my_referrals() to authenticated;

-- Server only: take the lock for one member for up to a minute. True when this caller has it.
create or replace function public.referral_lock(p_user uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare got uuid;
begin
  update public.referral_codes set applying_until = now() + interval '60 seconds'
   where user_id = p_user and (applying_until is null or applying_until < now())
  returning user_id into got;
  return got is not null;
end $$;
revoke all on function public.referral_lock(uuid) from public, anon, authenticated;
grant execute on function public.referral_lock(uuid) to service_role;
