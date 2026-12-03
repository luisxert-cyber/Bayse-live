-- Single live class (3 Dec 2026 brief): anyone with an account can pay £14.99 once for one place in one
-- scheduled live class, without a membership. Inner Circle members carry on booking as part of their plan.
--
-- How it fits together:
--   * live_class_purchases is the payment record: one row per attempt to buy a place in one class on one date.
--     Only the server writes it (service role), from Stripe Checkout and signed Stripe events.
--   * A paid purchase creates the same kind of booking a member has (live_class_bookings), marked 'drop_in'.
--     Everything that already works from a booking (My bookings, the room, the class chat, the rating,
--     attendance) then works for the buyer, for that class and date only.
--   * Booking rules are shared: live_class_booking_block() is asked by both the member booking and the
--     single-class purchase, so cut-offs can never drift apart. Live classes have no class-size limit, so there
--     is no seat to hold; if a limit is added later it belongs in that one function.
--   * Joining is authorised by live_class_access(): a plan with live classes, BAYSE staff, or a PAID purchase
--     for that exact class and date. Nothing else is opened by a purchase.

-- Sales are switched on from Admin -> Feature flags, so this can be deployed and checked before anyone can buy.
-- Off: nobody can start a purchase and the website shows no single-class buttons. A place that has already been
-- paid for carries on working whatever the flag says.
insert into public.feature_flags (key, enabled, description) values
  ('single_class_sales', false, 'Sell a single live class for £14.99 on the website timetable and the Live tab. Takes real payments.')
on conflict (key) do nothing;

create or replace function public.single_class_on_sale() returns boolean
language sql stable security definer set search_path to '' as $$
  select exists (select 1 from public.feature_flags f where f.key = 'single_class_sales' and f.enabled);
$$;
revoke all on function public.single_class_on_sale() from public;
grant execute on function public.single_class_on_sale() to anon, authenticated, service_role;

alter table public.live_class_bookings add column if not exists source text not null default 'membership'
  check (source in ('membership', 'drop_in'));

create table public.live_class_purchases (
  id                     uuid primary key default gen_random_uuid(),
  user_id                uuid not null references public.profiles (id) on delete cascade,
  class_id               uuid not null references public.live_classes (id) on delete cascade,
  class_date             date not null,
  amount_pence           int not null check (amount_pence > 0),
  currency               text not null default 'gbp' check (currency = lower(currency)),
  -- pending: checkout open, nothing paid · paid: place booked · expired / failed: checkout closed unpaid
  -- refund_due: money arrived but the place cannot be given (class cancelled or over, wrong amount, paid twice)
  -- refunded: Stripe has confirmed the refund
  status                 text not null default 'pending' check (status in ('pending', 'paid', 'expired', 'failed', 'refund_due', 'refunded')),
  stripe_checkout_id     text unique,
  stripe_payment_intent  text unique,
  expires_at             timestamptz,
  paid_at                timestamptz,
  refunded_at            timestamptz,
  note                   text check (char_length(note) <= 200),
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);
-- One open or paid purchase per person per class date: a second tab, a refresh or a retry lands on the same row.
create unique index live_class_purchases_one_open on public.live_class_purchases (user_id, class_id, class_date) where status in ('pending', 'paid');
create index live_class_purchases_user_idx on public.live_class_purchases (user_id, class_date);
create index live_class_purchases_refund_idx on public.live_class_purchases (status) where status = 'refund_due';
create trigger live_class_purchases_updated before update on public.live_class_purchases
  for each row execute function public.set_updated_at();

alter table public.live_class_purchases enable row level security;
revoke all on public.live_class_purchases from anon, authenticated;
grant select on public.live_class_purchases to authenticated;
-- Buyers see their own; staff who help run classes see all. Nobody writes from the browser.
create policy live_class_purchases_read on public.live_class_purchases for select to authenticated
  using (user_id = auth.uid() or public.is_support());

-- Why this class on this date cannot be booked right now, or null when it can. The one set of booking rules,
-- used by members booking as part of their plan and by single-class purchases.
create or replace function public.live_class_booking_block(p_class uuid, p_date date) returns text
language plpgsql stable security definer set search_path to '' as $$
declare c record; today date := (now() at time zone 'Europe/London')::date;
begin
  select * into c from public.live_classes where id = p_class;
  if c.id is null or p_date is null or not public.live_class_runs(p_class, p_date) then return 'not_running'; end if;
  if p_date < today or p_date > today + 13 then return 'too_far'; end if;
  if ((p_date + c.starts_at) at time zone 'Europe/London') + make_interval(mins => c.minutes) <= now() then return 'finished'; end if;
  return null;
end $$;
revoke all on function public.live_class_booking_block(uuid, date) from public, anon;
grant execute on function public.live_class_booking_block(uuid, date) to authenticated, service_role;

-- Member booking: the same rules as before, now read from live_class_booking_block.
create or replace function public.book_live_class(p_class uuid, p_date date) returns text
language plpgsql security definer set search_path to '' as $$
declare why text;
begin
  if auth.uid() is null then raise exception 'not allowed'; end if;
  if not (public.has_entitlement('live_classes') or public.is_support()) then
    raise exception 'Live classes come with BAYSE Inner Circle. You can also book a single class.';
  end if;
  why := public.live_class_booking_block(p_class, p_date);
  if why = 'not_running' then raise exception 'That class is not running on that day.'; end if;
  if why = 'too_far' then raise exception 'You can book up to two weeks ahead.'; end if;
  if why = 'finished' then raise exception 'That class has finished.'; end if;
  insert into public.live_class_bookings (class_id, class_date, user_id) values (p_class, p_date, auth.uid())
    on conflict (class_id, class_date, user_id) do update set status = 'booked', cancelled_at = null;
  return 'booked';
end $$;

-- A paid single-class place is not cancelled from the app: it goes through support, so the money is dealt with.
create or replace function public.cancel_live_booking(p_class uuid, p_date date) returns void
language sql security definer set search_path to '' as $$
  update public.live_class_bookings set status = 'cancelled', cancelled_at = now()
  where class_id = p_class and class_date = p_date and user_id = auth.uid() and status = 'booked' and source <> 'drop_in';
$$;

-- Does the signed-in person hold a paid single-class place for this exact class and date?
create or replace function public.live_class_drop_in(p_class uuid, p_date date) returns boolean
language sql stable security definer set search_path to '' as $$
  select auth.uid() is not null and exists (select 1 from public.live_class_purchases p
    where p.user_id = auth.uid() and p.class_id = p_class and p.class_date = p_date and p.status = 'paid');
$$;

-- May the signed-in person attend this class on this date? Their plan includes live classes, they are BAYSE
-- staff, or they have paid for this one class.
create or replace function public.live_class_access(p_class uuid, p_date date) returns boolean
language sql stable security definer set search_path to '' as $$
  select public.has_entitlement('live_classes') or public.is_support() or public.live_class_drop_in(p_class, p_date);
$$;
revoke all on function public.live_class_drop_in(uuid, date), public.live_class_access(uuid, date) from public, anon;
grant execute on function public.live_class_drop_in(uuid, date), public.live_class_access(uuid, date) to authenticated;

-- Embedded join (/api/live/join): unchanged apart from who is allowed. A single-class buyer is let in for the
-- class they paid for; the booking, timetable, room-open and class-finished checks are exactly as before.
create or replace function public.live_class_sdk_join(p_class uuid, p_date date)
returns table (zoom_meeting_id text, join_url text, class_name text, starts_ts timestamptz, ends_ts timestamptz, display_name text)
language plpgsql security definer set search_path to '' as $$
declare c record; ts timestamptz; l record;
begin
  if auth.uid() is null then raise exception 'Please sign in to join.' using errcode = 'BL001'; end if;
  if not public.live_class_access(p_class, p_date) then
    raise exception 'Live classes come with BAYSE Inner Circle, or book this class on its own.' using errcode = 'BL002';
  end if;
  select * into c from public.live_classes where id = p_class;
  if c.id is null or not public.live_class_runs(p_class, p_date) then
    raise exception 'That class is not running on that day.' using errcode = 'BL004';
  end if;
  if not exists (select 1 from public.live_class_bookings b
      where b.class_id = p_class and b.class_date = p_date and b.user_id = auth.uid() and b.status = 'booked') then
    raise exception 'Book this class first, then join.' using errcode = 'BL003';
  end if;
  ts := (p_date + c.starts_at) at time zone 'Europe/London';
  if now() < ts - interval '15 minutes' then raise exception 'The room opens 15 minutes before the class starts.' using errcode = 'BL005'; end if;
  if now() >= ts + make_interval(mins => c.minutes) then raise exception 'That class has finished.' using errcode = 'BL006'; end if;
  select k.zoom_meeting_id, k.join_url into l from public.live_class_links k where k.class_id = p_class;
  if l.join_url is null then raise exception 'The Zoom meeting for this class has not been set yet.' using errcode = 'BL007'; end if;
  update public.live_class_bookings b set joined_at = coalesce(b.joined_at, now())
    where b.class_id = p_class and b.class_date = p_date and b.user_id = auth.uid() and b.status = 'booked';
  return query select l.zoom_meeting_id, l.join_url, c.name, ts, ts + make_interval(mins => c.minutes),
    (select coalesce(nullif(btrim(p.first_name), ''), nullif(btrim(p.display_name), '')) from public.profiles p where p.id = auth.uid());
end $$;

-- Class chat: a single-class buyer is a member of the chat for the class they paid for.
create or replace function public.live_chat_role(p_class uuid, p_date date)
returns text language plpgsql stable security definer set search_path to '' as $$
begin
  if auth.uid() is null then return null; end if;
  if public.is_support() or exists (select 1 from public.live_class_instructors l
      where l.class_id = p_class and l.instructor_id = public.my_instructor_id()) then return 'bayse'; end if;
  if (public.has_entitlement('live_classes') or public.live_class_drop_in(p_class, p_date)) and exists (select 1 from public.live_class_bookings b
      where b.class_id = p_class and b.class_date = p_date and b.user_id = auth.uid() and b.status = 'booked') then return 'member'; end if;
  return null;
end $$;

-- Start (or find) a purchase. Called by the server before it opens Stripe Checkout.
--   * already paid: that purchase comes back, so the buyer is shown their booking, not a second payment
--   * a checkout is already open: that purchase comes back, so the buyer carries on with the same checkout
--   * otherwise a new pending purchase, provided single classes are on sale and the class can still be booked
--     (block says why not)
create or replace function public.live_class_purchase_start(p_user uuid, p_class uuid, p_date date, p_amount int)
returns table (id uuid, status text, stripe_checkout_id text, block text)
language plpgsql security definer set search_path to '' as $$
declare r public.live_class_purchases; why text;
begin
  select * into r from public.live_class_purchases p
    where p.user_id = p_user and p.class_id = p_class and p.class_date = p_date and p.status = 'paid';
  if found then return query select r.id, r.status, r.stripe_checkout_id, null::text; return; end if;

  if not public.single_class_on_sale() then return query select null::uuid, null::text, null::text, 'not_on_sale'::text; return; end if;
  why := public.live_class_booking_block(p_class, p_date);
  if why is not null then return query select null::uuid, null::text, null::text, why; return; end if;

  select * into r from public.live_class_purchases p
    where p.user_id = p_user and p.class_id = p_class and p.class_date = p_date and p.status = 'pending';
  if not found then
    begin
      insert into public.live_class_purchases (user_id, class_id, class_date, amount_pence)
        values (p_user, p_class, p_date, p_amount) returning * into r;
    exception when unique_violation then
      -- Two requests at once (two tabs): the other one made the row. Use it.
      select * into r from public.live_class_purchases p
        where p.user_id = p_user and p.class_id = p_class and p.class_date = p_date and p.status in ('pending', 'paid');
    end;
  end if;
  return query select r.id, r.status, r.stripe_checkout_id, null::text;
end $$;

-- Fulfil a purchase once Stripe says the money has arrived. Safe to call any number of times (event retries,
-- the return page, several tabs): the row is locked, and a purchase that is already paid simply answers 'booked'.
-- The amount and currency Stripe took are checked against what the server asked for.
-- A second, different payment for a place already paid for is recorded for refund, never as a second booking.
-- Returns 'booked', 'refund_due', 'refunded' or 'unknown'.
create or replace function public.live_class_purchase_fulfil(p_purchase uuid, p_checkout text, p_payment_intent text, p_amount int, p_currency text)
returns text language plpgsql security definer set search_path to '' as $$
declare r public.live_class_purchases; other public.live_class_purchases; why text; problem text;
begin
  select * into r from public.live_class_purchases where id = p_purchase for update;
  if not found then return 'unknown'; end if;
  if r.status = 'paid' then
    -- The same payment again (a retry, the return page, another tab): nothing to do.
    if p_payment_intent is null or r.stripe_payment_intent is null or p_payment_intent = r.stripe_payment_intent then return 'booked'; end if;
    -- A second, different payment for a place that is already paid for: recorded on its own row for refund.
    insert into public.live_class_purchases (user_id, class_id, class_date, amount_pence, currency, status, stripe_checkout_id, stripe_payment_intent, paid_at, note)
      values (r.user_id, r.class_id, r.class_date, greatest(coalesce(p_amount, r.amount_pence), 1), r.currency, 'refund_due', p_checkout, p_payment_intent, now(), 'Paid twice for the same class')
      on conflict do nothing;
    return 'refund_due';
  end if;
  if r.status in ('refund_due', 'refunded') then return r.status; end if;

  -- pending, or a checkout we had already closed as expired or failed whose payment settled late.
  if p_amount is distinct from r.amount_pence or lower(coalesce(p_currency, '')) <> r.currency then
    problem := 'Paid amount or currency did not match';
  else
    why := public.live_class_booking_block(r.class_id, r.class_date);
    if why is not null then problem := 'Paid after the class stopped being available (' || why || ')'; end if;
  end if;
  if problem is null and r.status <> 'pending' then
    select * into other from public.live_class_purchases p
      where p.user_id = r.user_id and p.class_id = r.class_id and p.class_date = r.class_date and p.status in ('pending', 'paid') and p.id <> r.id
      for update;
    if found and other.status = 'paid' then problem := 'Paid twice for the same class';
    elsif found then update public.live_class_purchases set status = 'expired' where id = other.id; end if;
  end if;

  if problem is not null then
    update public.live_class_purchases set status = 'refund_due', note = problem, paid_at = now(),
      stripe_checkout_id = coalesce(p_checkout, stripe_checkout_id), stripe_payment_intent = coalesce(p_payment_intent, stripe_payment_intent)
      where id = r.id;
    return 'refund_due';
  end if;

  update public.live_class_purchases set status = 'paid', paid_at = now(), note = null,
    stripe_checkout_id = coalesce(p_checkout, stripe_checkout_id), stripe_payment_intent = coalesce(p_payment_intent, stripe_payment_intent)
    where id = r.id;
  insert into public.live_class_bookings (class_id, class_date, user_id, source) values (r.class_id, r.class_date, r.user_id, 'drop_in')
    on conflict (class_id, class_date, user_id) do update set status = 'booked', cancelled_at = null, source = 'drop_in';
  return 'booked';
end $$;

-- Stripe has refunded the payment: the purchase is marked refunded and the place is given up.
create or replace function public.live_class_purchase_refunded(p_payment_intent text) returns boolean
language plpgsql security definer set search_path to '' as $$
declare r public.live_class_purchases;
begin
  update public.live_class_purchases set status = 'refunded', refunded_at = now()
    where stripe_payment_intent = p_payment_intent and status in ('paid', 'refund_due') returning * into r;
  if not found then return false; end if;
  update public.live_class_bookings set status = 'cancelled', cancelled_at = now()
    where class_id = r.class_id and class_date = r.class_date and user_id = r.user_id and source = 'drop_in' and status = 'booked';
  return true;
end $$;

revoke all on function public.live_class_purchase_start(uuid, uuid, date, int), public.live_class_purchase_fulfil(uuid, text, text, int, text),
  public.live_class_purchase_refunded(text) from public, anon, authenticated;
grant execute on function public.live_class_purchase_start(uuid, uuid, date, int), public.live_class_purchase_fulfil(uuid, text, text, int, text),
  public.live_class_purchase_refunded(text) to service_role;

-- BAYSE cancels a class date: paid single-class places are flagged for refund (the existing manual refund
-- process), and any checkout still open for it is closed.
create or replace function public.live_class_cancellation_purchases() returns trigger
language plpgsql security definer set search_path to '' as $$
begin
  update public.live_class_purchases set status = 'refund_due', note = 'Class cancelled by BAYSE'
    where class_id = new.class_id and class_date = new.class_date and status = 'paid';
  update public.live_class_purchases set status = 'expired', note = 'Class cancelled by BAYSE'
    where class_id = new.class_id and class_date = new.class_date and status = 'pending';
  return null;
end $$;
create trigger live_class_cancellation_purchases after insert on public.live_class_cancellations
  for each row execute function public.live_class_cancellation_purchases();

-- The next few days of classes that can be bought singly, for the website (no sign-in). Name, time, level and
-- confirmed instructors only: no meeting details and no booking numbers. Empty while single classes are not on sale.
create or replace function public.public_live_schedule(p_days int default 7)
returns table (class_id uuid, class_date date, starts_at time, starts_ts timestamptz, name text, minutes int, level text, instructors text[], state text)
language sql stable security definer set search_path to '' as $$
  with d as (
    select g::date as day from generate_series((now() at time zone 'Europe/London')::date,
      (now() at time zone 'Europe/London')::date + (least(greatest(p_days, 1), 14) - 1), interval '1 day') g
  ),
  occ as (
    select c.id, d.day, c.starts_at, c.name, c.minutes, c.level, ((d.day + c.starts_at) at time zone 'Europe/London') as ts
    from d join public.live_classes c on c.active and c.status = 'live' and c.weekday = extract(isodow from d.day)::int and (c.one_off_date is null or c.one_off_date = d.day)
  )
  select o.id, o.day, o.starts_at, o.ts, o.name, o.minutes, o.level,
    coalesce((select array_agg(i.display_name order by l.lead desc) from public.live_class_instructors l join public.instructors i on i.id = l.instructor_id
              where l.class_id = o.id and i.status = 'published' and i.active), '{}'),
    case when o.ts - interval '15 minutes' <= now() then 'open' else 'upcoming' end
  from occ o
  where public.single_class_on_sale()
    and o.ts + make_interval(mins => o.minutes) > now()
    and not exists (select 1 from public.live_class_cancellations x where x.class_id = o.id and x.class_date = o.day)
  order by o.ts;
$$;
revoke all on function public.public_live_schedule(int) from public;
grant execute on function public.public_live_schedule(int) to anon, authenticated;

-- A buyer's own single-class places, newest first, with whether the class is over (for "My bookings", class
-- history and the Inner Circle offer shown on a completed booking).
create or replace function public.my_live_class_purchases()
returns table (purchase_id uuid, class_id uuid, class_date date, name text, minutes int, starts_ts timestamptz, ends_ts timestamptz, status text, amount_pence int, finished boolean)
language sql stable security definer set search_path to '' as $$
  select p.id, p.class_id, p.class_date, c.name, c.minutes, ts.t, ts.t + make_interval(mins => c.minutes), p.status, p.amount_pence,
    ts.t + make_interval(mins => c.minutes) <= now()
  from public.live_class_purchases p
  join public.live_classes c on c.id = p.class_id
  cross join lateral (select ((p.class_date + c.starts_at) at time zone 'Europe/London') as t) ts
  where p.user_id = auth.uid() and p.status in ('paid', 'refund_due', 'refunded')
  order by ts.t desc
  limit 50;
$$;
revoke all on function public.my_live_class_purchases() from public, anon;
grant execute on function public.my_live_class_purchases() to authenticated;
