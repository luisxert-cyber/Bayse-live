-- BAYSE class chat: the chat members see inside a live class, in place of the video provider's own chat.
-- Members who have booked the class can read and post while the room is open. Messages from BAYSE (the class's
-- instructor, or any admin or virtual assistant) are marked so the app can highlight them.
-- Nothing reads or writes the table directly: everything goes through the functions below.
--
-- Refusal codes: BC001 not allowed · BC002 class not running that day · BC003 chat closed (not open yet, or over)
--                BC004 slow down · BC005 empty or too long
create table public.live_class_messages (
  id          uuid primary key default gen_random_uuid(),
  class_id    uuid not null references public.live_classes (id) on delete cascade,
  class_date  date not null,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  from_bayse  boolean not null default false,
  body        text not null check (char_length(body) between 1 and 300),
  created_at  timestamptz not null default now(),
  deleted_at  timestamptz,
  deleted_by  uuid
);
create index live_class_messages_session on public.live_class_messages (class_id, class_date, created_at);
alter table public.live_class_messages enable row level security;
revoke all on public.live_class_messages from anon, authenticated;
grant select on public.live_class_messages to authenticated;
-- Staff can read everything for moderation. Members get messages only through live_chat_list.
create policy live_class_messages_staff on public.live_class_messages for select to authenticated using (public.is_support());

-- Who the signed-in person is in this class's chat: 'bayse' (its instructor, an admin or a virtual assistant),
-- 'member' (plan includes live classes and they hold a booking for this class and date), or nothing.
create or replace function public.live_chat_role(p_class uuid, p_date date)
returns text language plpgsql stable security definer set search_path to '' as $$
begin
  if auth.uid() is null then return null; end if;
  if public.is_support() or exists (select 1 from public.live_class_instructors l
      where l.class_id = p_class and l.instructor_id = public.my_instructor_id()) then return 'bayse'; end if;
  if public.has_entitlement('live_classes') and exists (select 1 from public.live_class_bookings b
      where b.class_id = p_class and b.class_date = p_date and b.user_id = auth.uid() and b.status = 'booked') then return 'member'; end if;
  return null;
end $$;

-- The chat is open from 15 minutes before the class (when the room opens) until 15 minutes after it ends.
create or replace function public.live_chat_open(p_class uuid, p_date date)
returns boolean language sql stable security definer set search_path to '' as $$
  select public.live_class_runs(p_class, p_date) and exists (select 1 from public.live_classes c where c.id = p_class
    and now() >= ((p_date + c.starts_at) at time zone 'Europe/London') - interval '15 minutes'
    and now() < ((p_date + c.starts_at) at time zone 'Europe/London') + make_interval(mins => c.minutes + 15));
$$;

create or replace function public.live_chat_list(p_class uuid, p_date date, p_after timestamptz default null)
returns table (id uuid, body text, from_bayse boolean, author text, mine boolean, created_at timestamptz)
language plpgsql stable security definer set search_path to '' as $$
declare r text := public.live_chat_role(p_class, p_date);
begin
  if r is null then raise exception 'This chat is for members booked on the class.' using errcode = 'BC001'; end if;
  -- BAYSE staff can read a class's chat at any time; members only while it is open.
  if r = 'member' and not public.live_chat_open(p_class, p_date) then raise exception 'The chat is closed.' using errcode = 'BC003'; end if;
  return query
    select m.id, m.body, m.from_bayse,
      case when m.from_bayse then 'BAYSE' else coalesce(nullif(btrim(p.first_name), ''), nullif(btrim(p.display_name), ''), 'Member') end,
      m.user_id = auth.uid(), m.created_at
    from public.live_class_messages m join public.profiles p on p.id = m.user_id
    where m.class_id = p_class and m.class_date = p_date and m.deleted_at is null and (p_after is null or m.created_at > p_after)
    order by m.created_at desc limit 200;
end $$;

create or replace function public.live_chat_post(p_class uuid, p_date date, p_body text)
returns uuid language plpgsql security definer set search_path to '' as $$
declare r text := public.live_chat_role(p_class, p_date); b text := btrim(coalesce(p_body, '')); new_id uuid;
begin
  if r is null then raise exception 'This chat is for members booked on the class.' using errcode = 'BC001'; end if;
  if not public.live_class_runs(p_class, p_date) then raise exception 'That class is not running on that day.' using errcode = 'BC002'; end if;
  if not public.live_chat_open(p_class, p_date) then raise exception 'The chat is closed.' using errcode = 'BC003'; end if;
  if char_length(b) < 1 or char_length(b) > 300 then raise exception 'Messages are 1 to 300 characters.' using errcode = 'BC005'; end if;
  -- Members: no more than 5 messages in any 30 seconds.
  if r = 'member' and (select count(*) from public.live_class_messages m
      where m.user_id = auth.uid() and m.created_at > now() - interval '30 seconds') >= 5 then
    raise exception 'Give it a moment before sending more.' using errcode = 'BC004';
  end if;
  insert into public.live_class_messages (class_id, class_date, user_id, from_bayse, body)
  values (p_class, p_date, auth.uid(), r = 'bayse', b) returning id into new_id;
  return new_id;
end $$;

-- Remove a message: your own, or any message in the class if you are BAYSE.
create or replace function public.live_chat_delete(p_id uuid)
returns boolean language plpgsql security definer set search_path to '' as $$
declare m record;
begin
  if auth.uid() is null then raise exception 'not allowed' using errcode = 'BC001'; end if;
  select * into m from public.live_class_messages where id = p_id and deleted_at is null;
  if m.id is null then return false; end if;
  if m.user_id <> auth.uid() and coalesce(public.live_chat_role(m.class_id, m.class_date), '') <> 'bayse' then
    raise exception 'not allowed' using errcode = 'BC001';
  end if;
  update public.live_class_messages set deleted_at = now(), deleted_by = auth.uid() where id = p_id;
  return true;
end $$;

revoke all on function public.live_chat_role(uuid, date), public.live_chat_open(uuid, date), public.live_chat_list(uuid, date, timestamptz),
  public.live_chat_post(uuid, date, text), public.live_chat_delete(uuid) from public, anon;
grant execute on function public.live_chat_role(uuid, date), public.live_chat_open(uuid, date), public.live_chat_list(uuid, date, timestamptz),
  public.live_chat_post(uuid, date, text), public.live_chat_delete(uuid) to authenticated;

-- After class: a 1 to 5 star rating from each member who was booked on it. One per member per class date.
create table public.live_class_ratings (
  class_id    uuid not null references public.live_classes (id) on delete cascade,
  class_date  date not null,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  stars       int not null check (stars between 1 and 5),
  created_at  timestamptz not null default now(),
  primary key (class_id, class_date, user_id)
);
alter table public.live_class_ratings enable row level security;
revoke all on public.live_class_ratings from anon, authenticated;
grant select on public.live_class_ratings to authenticated;
create policy live_class_ratings_own on public.live_class_ratings for select to authenticated using (user_id = auth.uid());
create policy live_class_ratings_staff on public.live_class_ratings for select to authenticated using (public.is_support());

create or replace function public.live_class_rate(p_class uuid, p_date date, p_stars int)
returns boolean language plpgsql security definer set search_path to '' as $$
declare c record;
begin
  if auth.uid() is null or not exists (select 1 from public.live_class_bookings b
      where b.class_id = p_class and b.class_date = p_date and b.user_id = auth.uid() and b.status = 'booked') then
    raise exception 'Only members booked on the class can rate it.' using errcode = 'BC001';
  end if;
  if p_stars is null or p_stars < 1 or p_stars > 5 then raise exception 'Ratings are 1 to 5 stars.' using errcode = 'BC005'; end if;
  select * into c from public.live_classes where id = p_class;
  if c.id is null or now() < ((p_date + c.starts_at) at time zone 'Europe/London') then
    raise exception 'You can rate a class once it has started.' using errcode = 'BC003';
  end if;
  insert into public.live_class_ratings (class_id, class_date, user_id, stars) values (p_class, p_date, auth.uid(), p_stars)
    on conflict (class_id, class_date, user_id) do update set stars = excluded.stars, created_at = now();
  return true;
end $$;
revoke all on function public.live_class_rate(uuid, date, int) from public, anon;
grant execute on function public.live_class_rate(uuid, date, int) to authenticated;
