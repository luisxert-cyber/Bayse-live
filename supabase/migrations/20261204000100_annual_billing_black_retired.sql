-- Membership offer, 3 Dec 2026 brief.
--   * Two online memberships are sold: BAYSE Foundation and BAYSE Inner Circle.
--   * Both can be paid every 28 days (unchanged) or once a year: Foundation £169, Inner Circle £339.
--   * BAYSE Black is no longer sold. Anyone already on it keeps it: the plan, its prices, its Stripe price ids
--     and what it unlocks all stay in place, so existing subscriptions carry on being recognised and renewed.
-- Nothing here touches Stripe or any existing subscription.

-- 1. A plan can stop being sold without being removed. Checkout, the join screen and the billing portal only
--    ever offer plans that are sellable; the plan row stays readable so a legacy member still sees its name.
alter table public.plans add column if not exists sellable boolean not null default true;
comment on column public.plans.sellable is 'false = no new sales or upgrades. Existing subscriptions keep working.';

update public.plans set sellable = false where key = 'coaching';
-- Its prices leave the catalogue members can read. The rows and their stripe_price_id stay, because the
-- webhook finds a plan of a subscription through them.
update public.prices set active = false where plan_id in (select id from public.plans where key = 'coaching');

-- 2. Annual prices for the public online offer (standard audience). One charge a year, 7-day trial like the
--    28-day prices. stripe_price_id is filled in from Admin -> Plans and prices once the yearly prices exist
--    in Stripe; until then the annual option shows "Available soon" and cannot be bought.
--    Studio-member prices are unchanged: every 28 days only.
insert into public.prices (plan_id, billing_interval, amount_pence, trial_days, audience)
select p.id, 'year', v.amount, 7, 'standard'
  from public.plans p
  join (values ('essential', 16900), ('club', 33900)) as v(plan, amount) on v.plan = p.key
 where not exists (select 1 from public.prices x where x.plan_id = p.id and x.billing_interval = 'year' and x.audience = 'standard');

-- 3. Plan descriptions match the offer.
update public.plans set description = 'The workout builder and The BAYSE Club community.' where key = 'essential';
update public.plans set description = 'Everything in Foundation, plus live and on-demand classes, home Reformer, a personal plan, programmes, nutrition and progress.' where key = 'club';
update public.plans set description = 'No longer sold. Existing BAYSE Black members keep their membership.' where key = 'coaching';
