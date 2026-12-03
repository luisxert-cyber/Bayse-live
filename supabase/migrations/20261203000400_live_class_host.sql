-- The instructor's room: an instructor starts and teaches a live class inside the Club (Zoom Meeting SDK, host role)
-- instead of being sent to Zoom. These functions decide who may do that. The server route /api/live/host calls
-- live_class_sdk_host before it signs a host token; the room page calls live_class_host_info to draw itself.
--
-- Who may host a class: an instructor BAYSE has put on it (live_class_instructors), or an admin.
-- Virtual assistants keep the class chat but cannot start a class.
--
-- When: from 30 minutes before the start until 15 minutes after the end (lib/live/session.ts holds the same numbers).
--
-- Refusal codes: BH001 not signed in · BH002 not your class · BH004 class not running that day
--   BH005 too early · BH006 class finished · BH007 no Zoom meeting set
create or replace function public.live_class_can_host(p_class uuid)
returns boolean language sql stable security definer set search_path to '' as $$
  select auth.uid() is not null and (public.is_admin() or exists (select 1 from public.live_class_instructors l
    where l.class_id = p_class and l.instructor_id = public.my_instructor_id()));
$$;
revoke all on function public.live_class_can_host(uuid) from public, anon;
grant execute on function public.live_class_can_host(uuid) to authenticated;

-- What the instructor's room page needs. One row for a class the caller may host; no rows otherwise.
create or replace function public.live_class_host_info(p_class uuid, p_date date)
returns table (class_name text, minutes int, starts_ts timestamptz, runs boolean, has_meeting boolean, join_url text)
language sql stable security definer set search_path to '' as $$
  select c.name, c.minutes::int, (p_date + c.starts_at) at time zone 'Europe/London',
    public.live_class_runs(p_class, p_date),
    k.join_url is not null, k.join_url
  from public.live_classes c left join public.live_class_links k on k.class_id = c.id
  where c.id = p_class and public.live_class_can_host(p_class);
$$;
revoke all on function public.live_class_host_info(uuid, date) from public, anon;
grant execute on function public.live_class_host_info(uuid, date) to authenticated;

create or replace function public.live_class_sdk_host(p_class uuid, p_date date)
returns table (zoom_meeting_id text, join_url text, display_name text)
language plpgsql stable security definer set search_path to '' as $$
declare c record; ts timestamptz; l record;
begin
  if auth.uid() is null then raise exception 'Please sign in.' using errcode = 'BH001'; end if;
  if not public.live_class_can_host(p_class) then raise exception 'This is not one of your classes.' using errcode = 'BH002'; end if;
  select * into c from public.live_classes where id = p_class;
  if c.id is null or not public.live_class_runs(p_class, p_date) then
    raise exception 'That class is not running on that day.' using errcode = 'BH004';
  end if;
  ts := (p_date + c.starts_at) at time zone 'Europe/London';
  if now() < ts - interval '30 minutes' then raise exception 'The room opens 30 minutes before the class starts.' using errcode = 'BH005'; end if;
  if now() >= ts + make_interval(mins => c.minutes + 15) then raise exception 'That class has finished.' using errcode = 'BH006'; end if;
  select k.zoom_meeting_id, k.join_url into l from public.live_class_links k where k.class_id = p_class;
  if l.join_url is null then raise exception 'The Zoom meeting for this class has not been set yet.' using errcode = 'BH007'; end if;
  return query select l.zoom_meeting_id, l.join_url,
    coalesce((select nullif(btrim(i.display_name), '') from public.instructors i where i.id = public.my_instructor_id()),
             (select coalesce(nullif(btrim(p.first_name), ''), nullif(btrim(p.display_name), '')) from public.profiles p where p.id = auth.uid()));
end $$;
revoke all on function public.live_class_sdk_host(uuid, date) from public, anon;
grant execute on function public.live_class_sdk_host(uuid, date) to authenticated;
