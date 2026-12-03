-- BAYSE Live · RLS and permission tests (Phase 1)
-- Signs in as each role and tries to read and write what it should and should not.
-- Results go to public._t_results; every row must have ok = true.
-- Uses fake users on the reserved .invalid domain. Run against a throwaway database,
-- or via scripts/test-rls-remote.sh which runs it in an isolated schema and cleans up.

create table if not exists public._t_results (n serial, name text, ok boolean);
create or replace function public._t_ok(p_name text, p_ok boolean) returns void
language sql as $$ insert into public._t_results (name, ok) values (p_name, coalesce(p_ok, false)); $$;
grant insert, select on public._t_results to anon, authenticated;
grant usage on sequence public._t_results_n_seq to anon, authenticated;
grant execute on function public._t_ok(text, boolean) to anon, authenticated;

-- Fake users ------------------------------------------------------------------
insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at) values
  ('11111111-1111-4111-8111-111111111111', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rls-a@bayse.invalid', '{"first_name":"Amy"}', now(), now()),
  ('22222222-2222-4222-8222-222222222222', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rls-b@bayse.invalid', '{"first_name":"Bea"}', now(), now()),
  ('33333333-3333-4333-8333-333333333333', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rls-c@bayse.invalid', '{}', now(), now()),
  ('44444444-4444-4444-8444-444444444444', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rls-m@bayse.invalid', '{}', now(), now()),
  ('55555555-5555-4555-8555-555555555555', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rls-n@bayse.invalid', '{}', now(), now()),
  ('66666666-6666-4666-8666-666666666666', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rls-d@bayse.invalid', '{}', now(), now()),
  ('77777777-7777-4777-8777-777777777777', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rls-s@bayse.invalid', '{}', now(), now());

select public._t_ok('signup trigger creates profiles', (select count(*) = 7 from public.profiles where email like 'rls-%@bayse.invalid'));
select public._t_ok('signup trigger copies first name', (select first_name = 'Amy' from public.profiles where id = '11111111-1111-4111-8111-111111111111'));
-- Anonymous onboarding user later gets an email from Supabase Auth: the profile follows.
update auth.users set email = 'rls-c2@bayse.invalid' where id = '33333333-3333-4333-8333-333333333333';
select public._t_ok('email change syncs to profile', (select email = 'rls-c2@bayse.invalid' from public.profiles where id = '33333333-3333-4333-8333-333333333333'));
update auth.users set email = 'rls-c@bayse.invalid' where id = '33333333-3333-4333-8333-333333333333';

update public.profiles set home_studio_id = (select id from public.studios where slug = 'altrincham')
 where id in ('11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222');
update public.profiles set home_studio_id = (select id from public.studios where slug = 'bolton')
 where id = '33333333-3333-4333-8333-333333333333';

insert into public.user_roles (user_id, role, studio_id) values
  ('44444444-4444-4444-8444-444444444444', 'studio_manager', (select id from public.studios where slug = 'altrincham')),
  ('55555555-5555-4555-8555-555555555555', 'studio_manager', (select id from public.studios where slug = 'bolton')),
  ('66666666-6666-4666-8666-666666666666', 'admin', null),
  ('77777777-7777-4777-8777-777777777777', 'super_admin', null);

insert into public.onboarding_answers (user_id, goals, experience) values
  ('11111111-1111-4111-8111-111111111111', '{core}', 'beginner'),
  ('22222222-2222-4222-8222-222222222222', '{strength}', 'intermediate');
insert into public.consent_records (user_id, purpose, version, granted) values
  ('22222222-2222-4222-8222-222222222222', 'wellness_data', 'v1', true);
insert into public.wellness_preferences (user_id, interests) values
  ('22222222-2222-4222-8222-222222222222', '{perimenopause}');

-- Member A ----------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', false);
set role authenticated;

select public._t_ok('member reads own profile', (select count(*) = 1 from public.profiles where id = auth.uid()));
select public._t_ok('member cannot read another member profile', (select count(*) = 0 from public.profiles where id = '22222222-2222-4222-8222-222222222222'));
do $$ declare n int; begin
  update public.profiles set first_name = 'Hacked' where id = '22222222-2222-4222-8222-222222222222';
  get diagnostics n = row_count; perform public._t_ok('member cannot update another profile', n = 0);
end $$;
update public.profiles set email = 'changed@evil.invalid', first_name = 'Amelia' where id = auth.uid();
select public._t_ok('member cannot change own email', (select email = 'rls-a@bayse.invalid' from public.profiles where id = auth.uid()));
select public._t_ok('member can change own name', (select first_name = 'Amelia' from public.profiles where id = auth.uid()));
do $$ begin
  begin insert into public.user_roles (user_id, role) values (auth.uid(), 'admin'); perform public._t_ok('member cannot grant self admin', false);
  exception when others then perform public._t_ok('member cannot grant self admin', true); end;
end $$;
do $$ begin
  begin insert into public.entitlements (user_id, entitlement_key, source) values (auth.uid(), 'live_classes', 'manual'); perform public._t_ok('member cannot write entitlements', false);
  exception when others then perform public._t_ok('member cannot write entitlements', true); end;
end $$;
do $$ begin
  begin insert into public.subscriptions (user_id, stripe_subscription_id, status) values (auth.uid(), 'sub_fake', 'active'); perform public._t_ok('member cannot write subscriptions', false);
  exception when others then perform public._t_ok('member cannot write subscriptions', true); end;
end $$;
-- Asking for 'verified' is quietly downgraded to 'pending' by the guard trigger.
insert into public.studio_memberships (user_id, studio_id, tier, status) values (auth.uid(), (select id from public.studios where slug='altrincham'), 'studio_148', 'verified');
select public._t_ok('member cannot self-verify studio link', (select status = 'pending' and verified_by is null from public.studio_memberships where user_id = auth.uid()));
select public._t_ok('member can request a studio link', (select count(*) = 1 from public.studio_memberships where user_id = auth.uid() and status = 'pending'));
do $$ declare n int; begin
  update public.studio_memberships set status = 'verified' where user_id = auth.uid();
  get diagnostics n = row_count; perform public._t_ok('member cannot verify own studio link', n = 0);
end $$;
select public._t_ok('pending link grants nothing', not public.has_entitlement('live_classes'));
do $$ begin
  begin insert into public.wellness_preferences (user_id, interests) values (auth.uid(), '{menopause}'); perform public._t_ok('wellness data blocked without consent', false);
  exception when others then perform public._t_ok('wellness data blocked without consent', true); end;
end $$;
insert into public.consent_records (user_id, purpose, version, granted) values (auth.uid(), 'wellness_data', 'v1', true);
insert into public.wellness_preferences (user_id, interests) values (auth.uid(), '{menopause}');
select public._t_ok('wellness data saved after consent', (select count(*) = 1 from public.wellness_preferences where user_id = auth.uid()));
select public._t_ok('member cannot read another member wellness', (select count(*) = 0 from public.wellness_preferences where user_id = '22222222-2222-4222-8222-222222222222'));
select public._t_ok('member cannot read another member onboarding', (select count(*) = 0 from public.onboarding_answers where user_id = '22222222-2222-4222-8222-222222222222'));
select public._t_ok('member cannot read audit log', (select count(*) = 0 from public.audit_log));
do $$ declare n int; begin
  update public.consent_records set granted = false where user_id = auth.uid();
  get diagnostics n = row_count; perform public._t_ok('consent records cannot be edited', n = 0);
end $$;
do $$ begin
  begin insert into public.consent_records (user_id, purpose, version, granted) values ('22222222-2222-4222-8222-222222222222', 'marketing_email', 'v1', true); perform public._t_ok('member cannot consent for someone else', false);
  exception when others then perform public._t_ok('member cannot consent for someone else', true); end;
end $$;
do $$ begin
  begin insert into public.programmes (key, name, summary, level) values ('hack', 'Hack', 'x', 'all'); perform public._t_ok('member cannot create programmes', false);
  exception when others then perform public._t_ok('member cannot create programmes', true); end;
end $$;
select public._t_ok('member sees published programmes', (select count(*) >= 7 from public.programmes));
select public._t_ok('export returns own data', (select (public.export_my_data() -> 'profile' ->> 'id') = '11111111-1111-4111-8111-111111111111'));
select public._t_ok('export includes own wellness', (select jsonb_typeof(public.export_my_data() -> 'wellness_preferences') = 'object'));
reset role;

-- Studio manager M (Altrincham) ----------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"44444444-4444-4444-8444-444444444444","role":"authenticated"}', false);
set role authenticated;
select public._t_ok('manager sees own studio member profile', (select count(*) = 1 from public.profiles where id = '11111111-1111-4111-8111-111111111111'));
select public._t_ok('manager cannot see other studio member profile', (select count(*) = 0 from public.profiles where id = '33333333-3333-4333-8333-333333333333'));
select public._t_ok('manager cannot read member wellness', (select count(*) = 0 from public.wellness_preferences));
select public._t_ok('manager cannot read member onboarding', (select count(*) = 0 from public.onboarding_answers));
do $$ declare n int; begin
  update public.studio_memberships set status = 'verified' where user_id = '11111111-1111-4111-8111-111111111111';
  get diagnostics n = row_count; perform public._t_ok('manager verifies own studio link', n = 1);
end $$;
do $$ begin
  begin insert into public.user_roles (user_id, role) values ('22222222-2222-4222-8222-222222222222', 'instructor'); perform public._t_ok('manager cannot grant roles', false);
  exception when others then perform public._t_ok('manager cannot grant roles', true); end;
end $$;
reset role;

select public._t_ok('verification stamped with manager', (select verified_by = '44444444-4444-4444-8444-444444444444' and verified_at is not null from public.studio_memberships where user_id = '11111111-1111-4111-8111-111111111111'));

-- Member A again: verified £148 link unlocks live classes ----------------------------
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', false);
set role authenticated;
select public._t_ok('verified studio link grants on demand', public.has_entitlement('on_demand'));
select public._t_ok('verified studio link grants community', public.has_entitlement('community'));
select public._t_ok('verified studio link does not grant recipes', not public.has_entitlement('nutrition'));
select public._t_ok('verified studio link does not grant challenges', not public.has_entitlement('challenges'));
select public._t_ok('verified studio link does not grant live classes', not public.has_entitlement('live_classes'));
select public._t_ok('verified studio member can pay the studio price', public.studio_price_eligible());
select public._t_ok('verified link has a re-check date', (select verified_until = current_date + 90 from public.studio_memberships where user_id = auth.uid()));
select public._t_ok('verified studio link does not grant 1:1 coaching', not public.has_entitlement('individual_coaching'));
reset role;

-- Studio manager N (Bolton) cannot touch Altrincham ------------------------------------
select set_config('request.jwt.claims', '{"sub":"55555555-5555-4555-8555-555555555555","role":"authenticated"}', false);
set role authenticated;
select public._t_ok('other studio manager cannot see link', (select count(*) = 0 from public.studio_memberships where user_id = '11111111-1111-4111-8111-111111111111'));
do $$ declare n int; begin
  update public.studio_memberships set status = 'rejected' where user_id = '11111111-1111-4111-8111-111111111111';
  get diagnostics n = row_count; perform public._t_ok('other studio manager cannot change link', n = 0);
end $$;
select public._t_ok('bolton manager sees bolton member', (select count(*) = 1 from public.profiles where id = '33333333-3333-4333-8333-333333333333'));
reset role;

-- Admin D --------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"66666666-6666-4666-8666-666666666666","role":"authenticated"}', false);
set role authenticated;
select public._t_ok('admin reads all test profiles', (select count(*) = 7 from public.profiles where email like 'rls-%@bayse.invalid'));
select public._t_ok('admin reads audit log', (select count(*) > 0 from public.audit_log where entity = 'user_roles'));
select public._t_ok('admin cannot read special-category wellness data', (select count(*) = 0 from public.wellness_preferences));
insert into public.user_roles (user_id, role) values ('22222222-2222-4222-8222-222222222222', 'instructor');
select public._t_ok('admin grants instructor', (select count(*) = 1 from public.user_roles where user_id = '22222222-2222-4222-8222-222222222222' and role = 'instructor'));
select public._t_ok('grant stamped with admin', (select granted_by = '66666666-6666-4666-8666-666666666666' from public.user_roles where user_id = '22222222-2222-4222-8222-222222222222' and role = 'instructor'));
do $$ begin
  begin insert into public.user_roles (user_id, role) values ('22222222-2222-4222-8222-222222222222', 'admin'); perform public._t_ok('admin cannot grant admin', false);
  exception when others then perform public._t_ok('admin cannot grant admin', true); end;
end $$;
reset role;

-- Super admin S --------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"77777777-7777-4777-8777-777777777777","role":"authenticated"}', false);
set role authenticated;
insert into public.user_roles (user_id, role) values ('33333333-3333-4333-8333-333333333333', 'admin');
select public._t_ok('super admin grants admin', (select count(*) = 1 from public.user_roles where user_id = '33333333-3333-4333-8333-333333333333' and role = 'admin'));
reset role;

-- Server (service role) writes a subscription as the Stripe webhook would -------------
insert into public.subscriptions (user_id, stripe_subscription_id, plan_id, status, current_period_end)
values ('22222222-2222-4222-8222-222222222222', 'sub_rls_test_b', (select id from public.plans where key = 'club'), 'trialing', now() + interval '7 days');

select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', false);
set role authenticated;
select public._t_ok('trial subscription grants live classes', public.has_entitlement('live_classes'));
select public._t_ok('member sees own subscription', (select count(*) = 1 from public.subscriptions));
reset role;

update public.subscriptions set status = 'past_due', current_period_end = now() - interval '10 days' where stripe_subscription_id = 'sub_rls_test_b';
select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', false);
set role authenticated;
select public._t_ok('past due beyond 7-day grace removes access', not public.has_entitlement('live_classes'));
reset role;

update public.subscriptions set status = 'past_due', current_period_end = now() where stripe_subscription_id = 'sub_rls_test_b';
select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', false);
set role authenticated;
select public._t_ok('past due within grace keeps access', public.has_entitlement('live_classes'));
reset role;

update public.subscriptions set status = 'canceled' where stripe_subscription_id = 'sub_rls_test_b';
select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', false);
set role authenticated;
select public._t_ok('cancellation removes access', not public.has_entitlement('live_classes'));
reset role;

-- Consent withdrawal deletes the data it covered ------------------------------------
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', false);
set role authenticated;
insert into public.consent_records (user_id, purpose, version, granted) values (auth.uid(), 'wellness_data', 'v1', false);
select public._t_ok('withdrawing consent deletes wellness data', (select count(*) = 0 from public.wellness_preferences where user_id = auth.uid()));
reset role;

-- Programme recommendation: member may only accept --------------------------------
insert into public.programme_recommendations (user_id, programme_id, weeks, sessions_per_week, engine_version)
values ('11111111-1111-4111-8111-111111111111', (select id from public.programmes where key = 'foundations'), 6, 3, 'test');
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', false);
set role authenticated;
update public.programme_recommendations set accepted_at = now() where user_id = auth.uid();
select public._t_ok('member accepts recommendation', (select accepted_at is not null from public.programme_recommendations where user_id = auth.uid()));
do $$ begin
  begin update public.programme_recommendations set weeks = 12 where user_id = auth.uid(); perform public._t_ok('member cannot alter recommendation', false);
  exception when others then perform public._t_ok('member cannot alter recommendation', true); end;
end $$;
reset role;

-- Studio membership ends: 28 days' notice, then included access stops ----------------------
select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', false);
set role authenticated;
select public._t_ok('member without a studio link cannot pay the studio price', not public.studio_price_eligible());
reset role;
select set_config('request.jwt.claims', '{"sub":"66666666-6666-4666-8666-666666666666","role":"authenticated"}', false);
set role authenticated;
update public.studio_memberships set status = 'ended' where user_id = '11111111-1111-4111-8111-111111111111';
reset role;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', false);
set role authenticated;
select public._t_ok('ended studio link keeps included access during notice', public.has_entitlement('on_demand'));
select public._t_ok('ended studio link cannot pay the studio price', not public.studio_price_eligible());
select public._t_ok('included access ends 28 days after the studio membership', (select count(*) > 0 and bool_and(ends_at between now() + interval '27 days' and now() + interval '29 days') from public.entitlements where user_id = auth.uid() and source = 'studio'));
reset role;

-- Embedded live classes: who can get the Zoom meeting to join inside the Club --------------------
-- live_class_sdk_join is what /api/live/join calls before it signs a join token. It must refuse a signed-out
-- visitor, a member whose plan has no live classes, and a member with no booking for that exact class and date.
create or replace function public._t_join(p_class uuid, p_date date) returns text language plpgsql as $$
declare r record;
begin
  select * into r from public.live_class_sdk_join(p_class, p_date);
  return 'ok:' || r.zoom_meeting_id;
exception when others then return sqlstate;
end $$;
grant execute on function public._t_join(uuid, date) to anon, authenticated;

-- One class open right now, one finished yesterday, one tomorrow (all one-offs at the current UK time).
insert into public.live_classes (id, weekday, starts_at, name, minutes, one_off_date, status)
select v.id::uuid, extract(isodow from d.day + v.shift)::int, to_char(now() at time zone 'Europe/London', 'HH24:MI')::time, v.name, 40, d.day + v.shift, 'live'
from (select (now() at time zone 'Europe/London')::date as day) d,
     (values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', 0, 'RLS open class'), ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2', -1, 'RLS finished class'), ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3', 1, 'RLS tomorrow class')) as v(id, shift, name);
insert into public.live_class_links (class_id, zoom_meeting_id, join_url)
select id, '86000000001', 'https://zoom.us/j/86000000001?pwd=rls-test' from public.live_classes where name like 'RLS % class';
-- Member B: a plan with live classes. Booked on the finished class (as the server, since it can no longer be booked).
insert into public.entitlements (user_id, entitlement_key, source) values ('22222222-2222-4222-8222-222222222222', 'live_classes', 'manual');
insert into public.live_class_bookings (class_id, class_date, user_id)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2', (now() at time zone 'Europe/London')::date - 1, '22222222-2222-4222-8222-222222222222');
-- Member A: booked (as the server) but with no live classes in her plan.
insert into public.live_class_bookings (class_id, class_date, user_id)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date, '11111111-1111-4111-8111-111111111111');

select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', false);
set role authenticated;
select public._t_ok('embedded join: member without live classes is refused, even with a booking', not public.has_entitlement('live_classes')
  and public._t_join('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date) = 'BL002');
reset role;

select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', false);
set role authenticated;
select public._t_ok('embedded join: members cannot read Zoom links directly', (select count(*) = 0 from public.live_class_links));
select public._t_ok('embedded join: entitled member without a booking is refused', public._t_join('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date) = 'BL003');
select public._t_ok('embedded join: a refused join does not book the member in', (select count(*) = 0 from public.live_class_bookings where class_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1' and user_id = auth.uid()));
select public.book_live_class('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date);
select public.book_live_class('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3', (now() at time zone 'Europe/London')::date + 1);
select public._t_ok('embedded join: booked, entitled member gets the meeting while the room is open', public._t_join('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date) = 'ok:86000000001');
select public._t_ok('embedded join: joining records attendance', (select joined_at is not null from public.live_class_bookings where class_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1' and user_id = auth.uid()));
select public._t_ok('embedded join: a booking for one date does not open another date', public._t_join('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date + 7) in ('BL003', 'BL004'));
select public._t_ok('embedded join: a booking for one class does not open another class', public._t_join((select id from public.live_classes where name not like 'RLS %' and status = 'live' limit 1), (now() at time zone 'Europe/London')::date) in ('BL003', 'BL004'));
select public._t_ok('embedded join: room is closed until 15 minutes before', public._t_join('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3', (now() at time zone 'Europe/London')::date + 1) = 'BL005');
select public._t_ok('embedded join: finished class is refused', public._t_join('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2', (now() at time zone 'Europe/London')::date - 1) = 'BL006');
select public._t_ok('embedded join: unknown class is refused', public._t_join('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', (now() at time zone 'Europe/London')::date) = 'BL004');
select public.cancel_live_booking('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date);
select public._t_ok('embedded join: cancelled booking is refused', public._t_join('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date) = 'BL003');
select public.book_live_class('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date);
reset role;

-- A cancelled class, a class with no Zoom meeting, and a plan that has ended: all refused, booking or not.
insert into public.live_class_cancellations (class_id, class_date) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date);
select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', false);
set role authenticated;
select public._t_ok('embedded join: cancelled class is refused', public._t_join('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date) = 'BL004');
reset role;
delete from public.live_class_cancellations where class_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
delete from public.live_class_links where class_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', false);
set role authenticated;
select public._t_ok('embedded join: class with no Zoom meeting is refused', public._t_join('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date) = 'BL007');
reset role;
insert into public.live_class_links (class_id, zoom_meeting_id, join_url) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', '86000000001', 'https://zoom.us/j/86000000001?pwd=rls-test');

-- BAYSE class chat: booked members and BAYSE staff only, while the room is open ---------------------
create or replace function public._t_chat_post(p_class uuid, p_date date, p_body text) returns text language plpgsql as $$
begin
  perform public.live_chat_post(p_class, p_date, p_body);
  return 'ok';
exception when others then return sqlstate;
end $$;
create or replace function public._t_chat_count(p_class uuid, p_date date) returns text language plpgsql as $$
declare n int;
begin
  select count(*) into n from public.live_chat_list(p_class, p_date);
  return n::text;
exception when others then return sqlstate;
end $$;
grant execute on function public._t_chat_post(uuid, date, text), public._t_chat_count(uuid, date) to anon, authenticated;

-- Member B: booked on the open class, plan includes live classes.
select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', false);
set role authenticated;
select public._t_ok('class chat: booked member is a member of the chat', public.live_chat_role('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date) = 'member');
select public._t_ok('class chat: booked member can post while the room is open', public._t_chat_post('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date, '  Hello class  ') = 'ok');
select public._t_ok('class chat: the member reads it back, trimmed, as her own, not as BAYSE', (select count(*) = 1 and bool_and(body = 'Hello class' and mine and not from_bayse and author = 'Bea') from public.live_chat_list('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date)));
select public._t_ok('class chat: empty and over-long messages are refused', public._t_chat_post('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date, '   ') = 'BC005'
  and public._t_chat_post('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date, repeat('x', 301)) = 'BC005');
select public._t_ok('class chat: closed before the room opens', public._t_chat_post('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3', (now() at time zone 'Europe/London')::date + 1, 'Early') = 'BC003');
select public._t_ok('class chat: closed after the class', public._t_chat_post('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2', (now() at time zone 'Europe/London')::date - 1, 'Late') = 'BC003');
select public._t_ok('class chat: members cannot read the table directly', (select count(*) = 0 from public.live_class_messages));
select public._t_chat_post('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date, 'two');
select public._t_chat_post('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date, 'three');
select public._t_chat_post('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date, 'four');
select public._t_chat_post('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date, 'five');
select public._t_ok('class chat: a sixth message in 30 seconds is refused', public._t_chat_post('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date, 'six') = 'BC004');
reset role;

-- Member A: booked, but her plan has no live classes. Member C: no booking at all.
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', false);
set role authenticated;
select public._t_ok('class chat: a booking without live classes cannot post or read', public._t_chat_post('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date, 'Hi') = 'BC001'
  and public._t_chat_count('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date) = 'BC001');
select public._t_ok('class chat: she has no place in the chat and sees no rows', (select count(*) = 0 from public.live_class_messages)
  and public.live_chat_role('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date) is null);
reset role;
select set_config('request.jwt.claims', '{"role":"anon"}', false);
set role anon;
select public._t_ok('class chat: signed-out visitor is refused', public._t_chat_count('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date) in ('42501', 'BC001'));
reset role;

-- Rating a class: only someone booked on it, once it has started, 1 to 5 stars, one rating each.
create or replace function public._t_rate(p_class uuid, p_date date, p_stars int) returns text language plpgsql as $$
begin
  perform public.live_class_rate(p_class, p_date, p_stars);
  return 'ok';
exception when others then return sqlstate;
end $$;
grant execute on function public._t_rate(uuid, date, int) to anon, authenticated;
select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', false);
set role authenticated;
select public._t_ok('class rating: a booked member can rate a class that has started', public._t_rate('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date, 5) = 'ok');
select public._t_rate('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date, 4);
select public._t_ok('class rating: rating again replaces the first', (select count(*) = 1 and max(stars) = 4 from public.live_class_ratings));
select public._t_ok('class rating: stars outside 1 to 5 are refused', public._t_rate('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date, 6) = 'BC005');
select public._t_ok('class rating: a class that has not started cannot be rated', public._t_rate('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3', (now() at time zone 'Europe/London')::date + 1, 5) = 'BC003');
reset role;
select set_config('request.jwt.claims', '{"sub":"44444444-4444-4444-8444-444444444444","role":"authenticated"}', false);
set role authenticated;
select public._t_ok('class rating: no booking, no rating, and other people''s ratings are not readable', public._t_rate('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date, 5) = 'BC001'
  and (select count(*) = 0 from public.live_class_ratings));
reset role;

-- BAYSE side: an admin posts, it is marked as BAYSE, and she can remove a member's message.
select set_config('request.jwt.claims', '{"sub":"66666666-6666-4666-8666-666666666666","role":"authenticated"}', false);
set role authenticated;
select public._t_ok('class chat: staff are BAYSE in any class', public.live_chat_role('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date) = 'bayse');
select public._t_ok('class chat: staff can post', public._t_chat_post('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date, 'Keep going') = 'ok');
select public._t_ok('class chat: a staff message shows as BAYSE', (select count(*) = 1 from public.live_chat_list('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date) where from_bayse and author = 'BAYSE' and body = 'Keep going'));
select public.live_chat_delete((select id from public.live_chat_list('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date) where body = 'Hello class'));
select public._t_ok('class chat: staff can remove a member''s message', (select count(*) = 0 from public.live_chat_list('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date) where body = 'Hello class')
  and (select count(*) = 4 from public.live_chat_list('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date) where not from_bayse));
reset role;

-- Live room extras: reactions, shout-outs, the pinned line and the "in class" count ---------------------
create or replace function public._t_try(p_sql text) returns text language plpgsql as $$
begin
  execute p_sql;
  return 'ok';
exception when others then return sqlstate;
end $$;
grant execute on function public._t_try(text) to anon, authenticated;
select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', false);
set role authenticated;
select public._t_ok('room extras: a booked member can react', public._t_try($q$select public.live_react('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date, 'heart')$q$) = 'ok');
select public._t_ok('room extras: unknown reactions are refused', public._t_try($q$select public.live_react('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date, 'thumbs')$q$) = 'BC005');
select public._t_ok('room extras: members cannot shout or pin', public._t_try($q$select public.live_shout('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date, 'Go me')$q$) = 'BC001'
  and public._t_try($q$select public.live_pin_set('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date, 'Mine')$q$) = 'BC001');
select public._t_ok('room extras: a member is counted as in the class and gets no suggestions',
  (select (s->>'here')::int = 1 and s->>'role' = 'member' and jsonb_typeof(s->'suggestions') = 'null' from public.live_room_state('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date) s));
select public._t_ok('room extras: your own reactions are not sent back to you',
  (select s->'reactions' = '{}'::jsonb from public.live_room_state('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date, now() - interval '10 seconds') s));
select public._t_ok('room extras: members cannot read the tables directly', public._t_try('select count(*) from public.live_class_reactions') = '42501'
  and public._t_try('select count(*) from public.live_class_presence') = '42501' and public._t_try('select count(*) from public.live_class_shoutouts') = '42501');
reset role;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', false);
set role authenticated;
select public._t_ok('room extras: a booking without live classes gets no room', public._t_try($q$select public.live_room_state('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date)$q$) = 'BC001'
  and public._t_try($q$select public.live_react('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date, 'clap')$q$) = 'BC001');
reset role;
select set_config('request.jwt.claims', '{"sub":"66666666-6666-4666-8666-666666666666","role":"authenticated"}', false);
set role authenticated;
select public._t_ok('room extras: BAYSE can pin and shout', public._t_try($q$select public.live_pin_set('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date, '  Grab a cushion  ')$q$) = 'ok'
  and public._t_try($q$select public.live_shout('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date, 'Well done, Bea')$q$) = 'ok');
select public._t_ok('room extras: BAYSE sees the pin, the shout-out, the member''s reaction and a list of suggestions',
  (select s->>'pin' = 'Grab a cushion' and s->'shout'->>'body' = 'Well done, Bea' and (s->'reactions'->>'heart')::int = 1
     and jsonb_typeof(s->'suggestions') = 'array' and (s->>'here')::int = 1
   from public.live_room_state('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date, now() - interval '10 seconds') s));
select public._t_ok('room extras: an empty pin takes it down', public._t_try($q$select public.live_pin_set('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date, '')$q$) = 'ok'
  and (select s->>'pin' is null from public.live_room_state('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date) s));
select public._t_ok('room extras: over-long shout-outs are refused', public._t_try($q$select public.live_shout('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date, repeat('x', 81))$q$) = 'BC005');
reset role;

delete from public.entitlements where user_id = '22222222-2222-4222-8222-222222222222' and entitlement_key = 'live_classes' and source = 'manual';
select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', false);
set role authenticated;
select public._t_ok('embedded join: booking alone is not enough once the plan ends', public._t_join('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date) = 'BL002');
reset role;

-- Single live class (£14.99, paid at booking) ------------------------------------------------------
-- A buyer with no membership gets into the one class they paid for, and nothing else. Only the server can
-- start or fulfil a purchase; fulfilment is safe to repeat; a wrong amount, a late payment, a second payment
-- or a cancelled class all end in "refund due", never in a second booking.
create or replace function public._t_try(p_sql text) returns text language plpgsql as $$
begin
  execute p_sql;
  return 'ok';
exception when others then return sqlstate;
end $$;
grant execute on function public._t_try(text) to anon, authenticated;
create temporary table _t_buy (k text primary key, id uuid, status text, block text);
grant all on _t_buy to authenticated;

-- A new account with no membership, no studio link and no staff role.
insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at) values
  ('88888888-8888-4888-8888-888888888888', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rls-x@bayse.invalid', '{"first_name":"Dee"}', now(), now());
select set_config('request.jwt.claims', '{"sub":"88888888-8888-4888-8888-888888888888","role":"authenticated"}', false);
set role authenticated;
select public._t_ok('single class: no plan and no purchase means no access', not public.live_class_access('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date) and not public.has_entitlement('live_classes'));
select public._t_ok('single class: the included booking path stays for members only', public._t_try($q$select public.book_live_class('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date)$q$) <> 'ok'
  and (select count(*) = 0 from public.live_class_bookings where user_id = auth.uid()));
select public._t_ok('single class: buyers cannot start or fulfil a purchase themselves', public._t_try($q$select * from public.live_class_purchase_start(auth.uid(), 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date, 1)$q$) = '42501'
  and public._t_try($q$select public.live_class_purchase_fulfil(gen_random_uuid(), 'cs_x', 'pi_x', 1499, 'gbp')$q$) = '42501'
  and public._t_try($q$select public.live_class_purchase_refunded('pi_x')$q$) = '42501');
select public._t_ok('single class: buyers cannot write a purchase or mark one paid', public._t_try($q$insert into public.live_class_purchases (user_id, class_id, class_date, amount_pence, status) values (auth.uid(), 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date, 1499, 'paid')$q$) = '42501');
reset role;

-- Until sales are switched on (Admin -> Feature flags) nothing can be bought and the website lists nothing.
insert into _t_buy select 'off', id, status, block from public.live_class_purchase_start('88888888-8888-4888-8888-888888888888', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date, 1499);
select public._t_ok('single class: nothing can be bought until sales are switched on', (select id is null and block = 'not_on_sale' from _t_buy where k = 'off')
  and not public.single_class_on_sale() and (select count(*) = 0 from public.public_live_schedule(7)) and (select count(*) = 0 from public.live_class_purchases));
update public.feature_flags set enabled = true where key = 'single_class_sales';

-- The server starts a purchase. Asking again (a refresh, a second tab) gives the same one back.
insert into _t_buy select 'first', id, status, block from public.live_class_purchase_start('88888888-8888-4888-8888-888888888888', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date, 1499);
insert into _t_buy select 'again', id, status, block from public.live_class_purchase_start('88888888-8888-4888-8888-888888888888', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date, 1499);
select public._t_ok('single class: a purchase starts as pending', (select status = 'pending' and block is null from _t_buy where k = 'first'));
select public._t_ok('single class: a second start resumes the same purchase', (select count(distinct id) = 1 from _t_buy where k in ('first', 'again'))
  and (select count(*) = 1 from public.live_class_purchases where user_id = '88888888-8888-4888-8888-888888888888'));
insert into _t_buy select 'finished', id, status, block from public.live_class_purchase_start('88888888-8888-4888-8888-888888888888', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2', (now() at time zone 'Europe/London')::date - 1, 1499);
insert into _t_buy select 'unknown', id, status, block from public.live_class_purchase_start('88888888-8888-4888-8888-888888888888', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', (now() at time zone 'Europe/London')::date, 1499);
insert into _t_buy select 'far', id, status, block from public.live_class_purchase_start('88888888-8888-4888-8888-888888888888', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date + 21, 1499);
select public._t_ok('single class: a class that is over, unknown or not on that day cannot be bought', (select count(*) = 3 from _t_buy where k in ('finished', 'unknown', 'far') and id is null and block is not null));

select set_config('request.jwt.claims', '{"sub":"88888888-8888-4888-8888-888888888888","role":"authenticated"}', false);
set role authenticated;
select public._t_ok('single class: an unpaid checkout opens nothing', not public.live_class_access('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date) and public._t_join('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date) = 'BL002');
reset role;

-- Stripe reports a payment of the wrong amount: refund due, no booking, and a fresh purchase can be started.
select public._t_ok('single class: a wrong amount is flagged for refund', public.live_class_purchase_fulfil((select id from _t_buy where k = 'first'), 'cs_t_wrong', 'pi_t_wrong', 999, 'gbp') = 'refund_due');
select public._t_ok('single class: and it is not booked', (select count(*) = 0 from public.live_class_bookings where user_id = '88888888-8888-4888-8888-888888888888'));
select public._t_ok('single class: a wrong currency is flagged for refund too', public.live_class_purchase_fulfil((select id from _t_buy where k = 'first'), 'cs_t_wrong', 'pi_t_wrong', 1499, 'usd') = 'refund_due');
insert into _t_buy select 'second', id, status, block from public.live_class_purchase_start('88888888-8888-4888-8888-888888888888', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date, 1499);

-- The right payment books the place, once, however many times it is reported.
select public._t_ok('single class: a verified payment books the place', public.live_class_purchase_fulfil((select id from _t_buy where k = 'second'), 'cs_t_1', 'pi_t_1', 1499, 'GBP') = 'booked');
select public._t_ok('single class: a replayed event is answered the same way', public.live_class_purchase_fulfil((select id from _t_buy where k = 'second'), 'cs_t_1', 'pi_t_1', 1499, 'gbp') = 'booked');
select public._t_ok('single class: one payment makes one booking', (select count(*) = 1 from public.live_class_bookings where user_id = '88888888-8888-4888-8888-888888888888' and class_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1' and status = 'booked' and source = 'drop_in')
  and (select count(*) = 1 from public.live_class_purchases where user_id = '88888888-8888-4888-8888-888888888888' and status = 'paid'));
insert into _t_buy select 'returning', id, status, block from public.live_class_purchase_start('88888888-8888-4888-8888-888888888888', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date, 1499);
select public._t_ok('single class: a returning buyer is shown their booking, not a second payment', (select status = 'paid' and id = (select id from _t_buy where k = 'second') from _t_buy where k = 'returning'));
select public._t_ok('single class: a second, different payment is recorded for refund', public.live_class_purchase_fulfil((select id from _t_buy where k = 'second'), 'cs_t_2', 'pi_t_2', 1499, 'gbp') = 'refund_due');
select public._t_ok('single class: and reporting it again changes nothing', public.live_class_purchase_fulfil((select id from _t_buy where k = 'second'), 'cs_t_2', 'pi_t_2', 1499, 'gbp') = 'refund_due');
select public._t_ok('single class: a second payment never books twice', (select count(*) = 1 from public.live_class_purchases where stripe_payment_intent = 'pi_t_2' and status = 'refund_due')
  and (select count(*) = 1 from public.live_class_bookings where user_id = '88888888-8888-4888-8888-888888888888' and class_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1')
  and (select count(*) = 1 from public.live_class_purchases where user_id = '88888888-8888-4888-8888-888888888888' and status = 'paid'));
select public._t_ok('single class: an unknown purchase is not fulfilled', public.live_class_purchase_fulfil(gen_random_uuid(), 'cs_t_9', 'pi_t_9', 1499, 'gbp') = 'unknown');

select set_config('request.jwt.claims', '{"sub":"88888888-8888-4888-8888-888888888888","role":"authenticated"}', false);
set role authenticated;
select public._t_ok('single class: the buyer can join the class they paid for', public.live_class_access('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date) and public._t_join('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date) = 'ok:86000000001');
select public._t_ok('single class: the buyer is in that class''s chat', public.live_chat_role('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date) = 'member');
select public._t_ok('single class: other classes and dates stay closed', not public.live_class_access('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3', (now() at time zone 'Europe/London')::date + 1) and not public.live_class_access('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date + 7)
  and public._t_join('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3', (now() at time zone 'Europe/London')::date + 1) = 'BL002');
select public._t_ok('single class: nothing else in the Club is opened', not public.has_entitlement('live_classes') and not public.has_entitlement('on_demand') and not public.has_entitlement('programmes'));
select public.cancel_live_booking('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date);
select public._t_ok('single class: a paid place is not cancelled from the app', (select count(*) = 1 from public.live_class_bookings where user_id = auth.uid() and class_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1' and status = 'booked'));
select public._t_ok('single class: the buyer sees their own purchases', (select count(*) >= 2 from public.live_class_purchases) and (select count(*) >= 2 from public.my_live_class_purchases()));
reset role;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', false);
set role authenticated;
select public._t_ok('single class: another member cannot see them, and one buyer''s payment opens nothing for anyone else', (select count(*) = 0 from public.live_class_purchases)
  and not public.live_class_access('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date) and public._t_join('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date) = 'BL002');
reset role;

-- A refund in Stripe gives the place up.
select public._t_ok('single class: a refund is recorded once', public.live_class_purchase_refunded('pi_t_1'));
select public._t_ok('single class: a refund cancels the booking', (select count(*) = 0 from public.live_class_bookings where user_id = '88888888-8888-4888-8888-888888888888' and class_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1' and status = 'booked')
  and (select status = 'refunded' from public.live_class_purchases where stripe_payment_intent = 'pi_t_1'));
select public._t_ok('single class: a repeated refund event changes nothing', not public.live_class_purchase_refunded('pi_t_1'));
select set_config('request.jwt.claims', '{"sub":"88888888-8888-4888-8888-888888888888","role":"authenticated"}', false);
set role authenticated;
select public._t_ok('single class: a refunded buyer can no longer join', not public.live_class_access('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date) and public._t_join('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date) = 'BL002');
reset role;

-- BAYSE cancels a class date: paid places are flagged for refund and open checkouts are closed.
insert into _t_buy select 'tomorrow', id, status, block from public.live_class_purchase_start('11111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3', (now() at time zone 'Europe/London')::date + 1, 1499);
insert into _t_buy select 'open', id, status, block from public.live_class_purchase_start('88888888-8888-4888-8888-888888888888', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3', (now() at time zone 'Europe/London')::date + 1, 1499);
select public.live_class_purchase_fulfil((select id from _t_buy where k = 'tomorrow'), 'cs_t_3', 'pi_t_3', 1499, 'gbp');
insert into public.live_class_cancellations (class_id, class_date) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3', (now() at time zone 'Europe/London')::date + 1);
select public._t_ok('single class: a cancelled class flags paid places for refund and closes open checkouts', (select status = 'refund_due' from public.live_class_purchases where id = (select id from _t_buy where k = 'tomorrow'))
  and (select status = 'expired' from public.live_class_purchases where id = (select id from _t_buy where k = 'open')));
-- A payment that settles after the class stopped being available (here: cancelled) is flagged, not booked.
select public._t_ok('single class: a payment that settles too late is flagged for refund', public.live_class_purchase_fulfil((select id from _t_buy where k = 'open'), 'cs_t_4', 'pi_t_4', 1499, 'gbp') = 'refund_due');
select public._t_ok('single class: and it does not book the place', (select count(*) = 0 from public.live_class_bookings where user_id = '88888888-8888-4888-8888-888888888888' and class_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3'));
delete from public.live_class_cancellations where class_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3' and class_date = (now() at time zone 'Europe/London')::date + 1;

-- The website's list of classes to book (no sign-in): upcoming classes only.
select set_config('request.jwt.claims', '{"role":"anon"}', false);
set role anon;
select public._t_ok('single class: the public list shows classes that can still be booked, not finished ones', (select count(*) = 1 from public.public_live_schedule(7) where class_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1')
  and (select count(*) = 1 from public.public_live_schedule(7) where class_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3')
  and (select count(*) = 0 from public.public_live_schedule(7) where class_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2'));
select public._t_ok('single class: visitors cannot read purchases or check access', public._t_try('select count(*) from public.live_class_purchases') = '42501'
  and public._t_try($q$select public.live_class_access('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date)$q$) = '42501');
reset role;

-- Membership offer: BAYSE Black is not for sale, and its plan and prices are kept for existing members.
select public._t_ok('offer: Foundation and Inner Circle are for sale, Black is not', (select count(*) = 2 from public.plans where sellable and key in ('essential', 'club'))
  and (select not sellable from public.plans where key = 'coaching'));
select public._t_ok('offer: annual prices exist for Foundation and Inner Circle', (select count(*) = 2 from public.prices p join public.plans pl on pl.id = p.plan_id
  where p.billing_interval = 'year' and p.audience = 'standard' and p.active and p.trial_days = 7 and ((pl.key = 'essential' and p.amount_pence = 16900) or (pl.key = 'club' and p.amount_pence = 33900))));
select public._t_ok('offer: there is no annual studio member price', (select count(*) = 0 from public.prices where billing_interval = 'year' and audience = 'studio'));
select public._t_ok('offer: Black prices are kept but no longer offered', (select count(*) >= 1 and bool_and(not p.active) from public.prices p join public.plans pl on pl.id = p.plan_id where pl.key = 'coaching'));
insert into public.subscriptions (user_id, stripe_subscription_id, plan_id, price_id, status)
select '11111111-1111-4111-8111-111111111111', 'sub_rls_legacy_black', pl.id, (select id from public.prices where plan_id = pl.id limit 1), 'active' from public.plans pl where pl.key = 'coaching';
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', false);
set role authenticated;
select public._t_ok('offer: an existing Black member keeps everything they bought', public.has_entitlement('individual_coaching') and public.has_entitlement('live_classes')
  and (select count(*) = 1 from public.plans where key = 'coaching'));
select public._t_ok('offer: members are not shown Black prices', (select count(*) = 0 from public.prices p join public.plans pl on pl.id = p.plan_id where pl.key = 'coaching'));
reset role;
delete from public.subscriptions where stripe_subscription_id = 'sub_rls_legacy_black';

-- A Zoom replay has an admin-only draft and a private video. Only on-demand access opens a published replay.
insert into public.entitlements (user_id, entitlement_key, source) values
  ('22222222-2222-4222-8222-222222222222', 'on_demand', 'manual') on conflict do nothing;
insert into public.video_classes (slug, title, minutes, replay_class_id, replay_date, video_path) values
  ('rls-zoom-replay', 'Replay test', 40, 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', current_date - 7, '22222222-2222-4222-8222-222222222222.mp4');
insert into storage.objects (bucket_id, name) values ('class-replays', '22222222-2222-4222-8222-222222222222.mp4');
select public._t_ok('replays: storage bucket is private', (select not public from storage.buckets where id = 'class-replays'));

select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', false);
set role authenticated;
select public._t_ok('replays: members cannot see drafts even with on-demand access',
  (select count(*) = 0 from public.video_classes where slug = 'rls-zoom-replay')
  and (select count(*) = 0 from storage.objects where bucket_id = 'class-replays'));
reset role;

select set_config('request.jwt.claims', '{"sub":"66666666-6666-4666-8666-666666666666","role":"authenticated"}', false);
set role authenticated;
select public._t_ok('replays: an admin can see the draft and preview the video',
  (select count(*) = 1 from public.video_classes where slug = 'rls-zoom-replay')
  and (select count(*) = 1 from storage.objects where bucket_id = 'class-replays'));
update public.video_classes set status = 'published' where slug = 'rls-zoom-replay';
reset role;

select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', false);
set role authenticated;
select public._t_ok('replays: published videos open with on-demand access',
  (select count(*) = 1 from public.video_classes where slug = 'rls-zoom-replay')
  and (select count(*) = 1 from storage.objects where bucket_id = 'class-replays'));
reset role;

select set_config('request.jwt.claims', '{"sub":"88888888-8888-4888-8888-888888888888","role":"authenticated"}', false);
set role authenticated;
select public._t_ok('replays: a live-class-only account cannot see the replay or the file',
  (select count(*) = 0 from public.video_classes where slug = 'rls-zoom-replay')
  and (select count(*) = 0 from storage.objects where bucket_id = 'class-replays'));
reset role;

update public.video_classes set status = 'hidden' where slug = 'rls-zoom-replay';
select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', false);
set role authenticated;
select public._t_ok('replays: hiding a replay closes access to its row and file',
  (select count(*) = 0 from public.video_classes where slug = 'rls-zoom-replay')
  and (select count(*) = 0 from storage.objects where bucket_id = 'class-replays'));
reset role;

-- Anonymous visitor ------------------------------------------------------------------
select set_config('request.jwt.claims', '{"role":"anon"}', false);
set role anon;
select public._t_ok('visitor sees no profiles', (select count(*) = 0 from public.profiles));
select public._t_ok('visitor sees plans and studios', (select count(*) >= 3 from public.plans) and (select count(*) >= 7 from public.studios));
select public._t_ok('visitor sees no subscriptions', (select count(*) = 0 from public.subscriptions));
select public._t_ok('embedded join: signed-out visitor is refused', public._t_join('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (now() at time zone 'Europe/London')::date) in ('42501', 'BL001'));
select public._t_ok('embedded join: signed-out visitor cannot read Zoom links', (select count(*) = 0 from public.live_class_links));
do $$ begin
  begin insert into public.onboarding_answers (user_id) values ('11111111-1111-4111-8111-111111111111'); perform public._t_ok('visitor cannot write onboarding', false);
  exception when others then perform public._t_ok('visitor cannot write onboarding', true); end;
end $$;
reset role;
select set_config('request.jwt.claims', '', false);

select name, ok from public._t_results order by n;
