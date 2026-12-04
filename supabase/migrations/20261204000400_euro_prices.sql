-- Euro prices (owner decision, 4 Dec 2026). English is sold in pounds; Spanish, German, French, Italian and
-- Dutch are sold in euros, at £1 = €1.20 rounded to tidy prices:
--   BAYSE Foundation    €23.99 every 28 days, €199 a year
--   BAYSE Inner Circle  €47.99 every 28 days, €399 a year
--   Single live class   €11.99
-- The website amounts are in lib/billing/currency.ts and a unit test checks they match this file.
-- Studio member prices stay in pounds only.
--
-- 1. Euro prices for the public online offer (standard audience), with the same 7-day trial as the pound
--    prices. stripe_price_id is filled in from Admin -> Plans and prices once the euro prices exist in
--    Stripe; until then a euro price shows "Available soon" and cannot be bought. The app only offers a
--    price in the member's own currency, so nobody on the English site sees these rows.
insert into public.prices (plan_id, billing_interval, amount_pence, currency, trial_days, audience)
select p.id, v.billing_interval, v.amount, 'eur', 7, 'standard'
  from public.plans p
  join (values ('essential', '28_days', 2399), ('essential', 'year', 19900), ('club', '28_days', 4799), ('club', 'year', 39900))
       as v(plan, billing_interval, amount) on v.plan = p.key
 where not exists (select 1 from public.prices x
                    where x.plan_id = p.id and x.billing_interval = v.billing_interval and x.audience = 'standard' and x.currency = 'eur');

-- 2. A single live class can be bought in euros. Nothing existing is changed or removed: buying in pounds
--    keeps using live_class_purchase_start exactly as before. Euro purchases start through this second
--    function, which is the same apart from recording the currency the server asked for.
--    live_class_purchase_fulfil already checks that Stripe took exactly that amount in that currency.
create or replace function public.live_class_purchase_start_in(p_user uuid, p_class uuid, p_date date, p_amount int, p_currency text)
returns table (id uuid, status text, stripe_checkout_id text, block text)
language plpgsql security definer set search_path to '' as $$
declare r public.live_class_purchases; why text; cur text := lower(coalesce(p_currency, ''));
begin
  if cur not in ('gbp', 'eur') then raise exception 'unsupported currency %', cur; end if;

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
      insert into public.live_class_purchases (user_id, class_id, class_date, amount_pence, currency)
        values (p_user, p_class, p_date, p_amount, cur) returning * into r;
    exception when unique_violation then
      -- Two requests at once (two tabs): the other one made the row. Use it.
      select * into r from public.live_class_purchases p
        where p.user_id = p_user and p.class_id = p_class and p.class_date = p_date and p.status in ('pending', 'paid');
    end;
  end if;
  return query select r.id, r.status, r.stripe_checkout_id, null::text;
end $$;

revoke all on function public.live_class_purchase_start_in(uuid, uuid, date, int, text) from public, anon, authenticated;
grant execute on function public.live_class_purchase_start_in(uuid, uuid, date, int, text) to service_role;
