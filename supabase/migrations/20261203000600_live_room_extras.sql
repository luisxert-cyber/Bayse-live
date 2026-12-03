-- Live class room extras: quick reactions, a pinned BAYSE message, shout-outs, and how many members are in.
-- All of it rides on the class chat's rules: live_chat_role says who you are in this class ('bayse' or 'member')
-- and live_chat_open says whether the room is open. Nothing reads or writes the tables directly.
--
-- Refusal codes are the class chat's: BC001 not allowed · BC003 room closed · BC004 slow down · BC005 empty or too long

-- One row per tap of a reaction. Only ever counted, never shown with a name.
create table public.live_class_reactions (
  id          bigint generated always as identity primary key,
  class_id    uuid not null references public.live_classes (id) on delete cascade,
  class_date  date not null,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  kind        text not null check (kind in ('heart', 'fire', 'clap')),
  created_at  timestamptz not null default now()
);
create index live_class_reactions_session on public.live_class_reactions (class_id, class_date, created_at);
create index live_class_reactions_user on public.live_class_reactions (user_id, created_at);
alter table public.live_class_reactions enable row level security;
revoke all on public.live_class_reactions from anon, authenticated;

-- A shout-out from BAYSE, shown over the video to everyone in the class for a few seconds.
-- "about" is the member it is for, when it came from a suggestion, so the same milestone is not suggested twice.
create table public.live_class_shoutouts (
  id          uuid primary key default gen_random_uuid(),
  class_id    uuid not null references public.live_classes (id) on delete cascade,
  class_date  date not null,
  body        text not null check (char_length(body) between 1 and 80),
  about       uuid references public.profiles (id) on delete set null,
  created_by  uuid not null references public.profiles (id) on delete cascade,
  created_at  timestamptz not null default now()
);
create index live_class_shoutouts_session on public.live_class_shoutouts (class_id, class_date, created_at);
alter table public.live_class_shoutouts enable row level security;
revoke all on public.live_class_shoutouts from anon, authenticated;

-- The one line BAYSE has pinned to the top of a class's chat.
create table public.live_class_pins (
  class_id    uuid not null references public.live_classes (id) on delete cascade,
  class_date  date not null,
  body        text not null check (char_length(body) between 1 and 140),
  set_by      uuid not null references public.profiles (id) on delete cascade,
  set_at      timestamptz not null default now(),
  primary key (class_id, class_date)
);
alter table public.live_class_pins enable row level security;
revoke all on public.live_class_pins from anon, authenticated;

-- Who has the class open right now. Members only; refreshed while their room is checking for messages.
create table public.live_class_presence (
  class_id    uuid not null references public.live_classes (id) on delete cascade,
  class_date  date not null,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  seen_at     timestamptz not null default now(),
  primary key (class_id, class_date, user_id)
);
alter table public.live_class_presence enable row level security;
revoke all on public.live_class_presence from anon, authenticated;

-- A member (or BAYSE) taps a reaction. At most 12 in any 10 seconds each.
create or replace function public.live_react(p_class uuid, p_date date, p_kind text)
returns boolean language plpgsql security definer set search_path to '' as $$
declare r text := public.live_chat_role(p_class, p_date);
begin
  if r is null then raise exception 'Reactions are for members booked on the class.' using errcode = 'BC001'; end if;
  if not public.live_chat_open(p_class, p_date) then raise exception 'The room is closed.' using errcode = 'BC003'; end if;
  if p_kind is null or p_kind not in ('heart', 'fire', 'clap') then raise exception 'Unknown reaction.' using errcode = 'BC005'; end if;
  if (select count(*) from public.live_class_reactions x
      where x.user_id = auth.uid() and x.created_at > now() - interval '10 seconds') >= 12 then
    raise exception 'Give it a moment.' using errcode = 'BC004';
  end if;
  insert into public.live_class_reactions (class_id, class_date, user_id, kind) values (p_class, p_date, auth.uid(), p_kind);
  return true;
end $$;

-- BAYSE sends a shout-out to the whole class.
create or replace function public.live_shout(p_class uuid, p_date date, p_body text, p_about uuid default null)
returns uuid language plpgsql security definer set search_path to '' as $$
declare b text := btrim(coalesce(p_body, '')); new_id uuid; who uuid := p_about;
begin
  if coalesce(public.live_chat_role(p_class, p_date), '') <> 'bayse' then raise exception 'Only BAYSE can send a shout-out.' using errcode = 'BC001'; end if;
  if not public.live_chat_open(p_class, p_date) then raise exception 'The room is closed.' using errcode = 'BC003'; end if;
  if char_length(b) < 1 or char_length(b) > 80 then raise exception 'Shout-outs are 1 to 80 characters.' using errcode = 'BC005'; end if;
  -- Only ever about someone booked on this class.
  if who is not null and not exists (select 1 from public.live_class_bookings k
      where k.class_id = p_class and k.class_date = p_date and k.user_id = who and k.status = 'booked') then who := null; end if;
  insert into public.live_class_shoutouts (class_id, class_date, body, about, created_by)
  values (p_class, p_date, b, who, auth.uid()) returning id into new_id;
  return new_id;
end $$;

-- BAYSE pins a line to the top of the chat. An empty line takes the pin down.
create or replace function public.live_pin_set(p_class uuid, p_date date, p_body text)
returns boolean language plpgsql security definer set search_path to '' as $$
declare b text := btrim(coalesce(p_body, ''));
begin
  if coalesce(public.live_chat_role(p_class, p_date), '') <> 'bayse' then raise exception 'Only BAYSE can pin a message.' using errcode = 'BC001'; end if;
  if char_length(b) > 140 then raise exception 'Pinned messages are up to 140 characters.' using errcode = 'BC005'; end if;
  if b = '' then
    delete from public.live_class_pins where class_id = p_class and class_date = p_date;
    return true;
  end if;
  if not public.live_class_runs(p_class, p_date) then raise exception 'That class is not running on that day.' using errcode = 'BC003'; end if;
  insert into public.live_class_pins as pin (class_id, class_date, body, set_by) values (p_class, p_date, b, auth.uid())
    on conflict (class_id, class_date) do update set body = excluded.body, set_by = excluded.set_by, set_at = now();
  return true;
end $$;

-- Everything the room shows besides the chat messages, in one go. The room asks every few seconds:
--   here         members with the class open in the last 30 seconds (a number, never names)
--   pin          the pinned line, if any
--   reactions    how many of each reaction other people have tapped since p_since (the "now" from the last answer)
--   shout        the newest shout-out, while it is under 15 seconds old
--   suggestions  BAYSE only: members in this class on their 1st, 5th, 10th, 25th, 50th or 100th live class
-- Asking also marks a member as being in the class.
create or replace function public.live_room_state(p_class uuid, p_date date, p_since timestamptz default null)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  r text := public.live_chat_role(p_class, p_date);
  me uuid := auth.uid();
  since timestamptz := greatest(coalesce(p_since, now()), now() - interval '15 seconds');
begin
  if r is null then raise exception 'This room is for members booked on the class.' using errcode = 'BC001'; end if;
  if r = 'member' and not public.live_chat_open(p_class, p_date) then raise exception 'The room is closed.' using errcode = 'BC003'; end if;
  if r = 'member' then
    insert into public.live_class_presence as pr (class_id, class_date, user_id) values (p_class, p_date, me)
      on conflict (class_id, class_date, user_id) do update set seen_at = now() where pr.seen_at < now() - interval '10 seconds';
  end if;
  return jsonb_build_object(
    'now', now(),
    'role', r,
    'here', (select count(*)::int from public.live_class_presence pr
      where pr.class_id = p_class and pr.class_date = p_date and pr.seen_at > now() - interval '30 seconds'),
    'pin', (select pin.body from public.live_class_pins pin where pin.class_id = p_class and pin.class_date = p_date),
    'reactions', (select coalesce(jsonb_object_agg(x.kind, x.n), '{}'::jsonb) from (
      select re.kind, least(count(*), 12)::int as n from public.live_class_reactions re
      where re.class_id = p_class and re.class_date = p_date and re.created_at > since and re.user_id <> me
      group by re.kind) x),
    'shout', (select jsonb_build_object('id', s.id, 'body', s.body) from public.live_class_shoutouts s
      where s.class_id = p_class and s.class_date = p_date and s.created_at > now() - interval '15 seconds'
      order by s.created_at desc limit 1),
    'suggestions', case when r = 'bayse' then (
      select coalesce(jsonb_agg(jsonb_build_object('about', y.user_id, 'text', y.txt)), '[]'::jsonb) from (
        select k.user_id,
          case when t.n = 1 then 'Welcome ' || nm.name || ', first live class'
               else nm.name || '''s ' || t.n || 'th live class' end as txt
        from public.live_class_bookings k
        join lateral (select count(*)::int as n from public.live_class_bookings a
          where a.user_id = k.user_id and a.joined_at is not null) t on true
        join lateral (select coalesce(nullif(btrim(p.first_name), ''), nullif(btrim(p.display_name), '')) as name
          from public.profiles p where p.id = k.user_id) nm on true
        where k.class_id = p_class and k.class_date = p_date and k.status = 'booked' and k.joined_at is not null
          and t.n in (1, 5, 10, 25, 50, 100) and nm.name is not null
          and not exists (select 1 from public.live_class_shoutouts s
            where s.class_id = p_class and s.class_date = p_date and s.about = k.user_id)
        order by t.n desc, nm.name limit 6) y)
      else null end
  );
end $$;

revoke all on function public.live_react(uuid, date, text), public.live_shout(uuid, date, text, uuid),
  public.live_pin_set(uuid, date, text), public.live_room_state(uuid, date, timestamptz) from public, anon;
grant execute on function public.live_react(uuid, date, text), public.live_shout(uuid, date, text, uuid),
  public.live_pin_set(uuid, date, text), public.live_room_state(uuid, date, timestamptz) to authenticated;
