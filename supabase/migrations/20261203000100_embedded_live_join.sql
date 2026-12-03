-- Embedded live classes: the Zoom meeting opens inside the Club (Zoom Meeting SDK) instead of sending the member to Zoom.
-- This function is what the server route /api/live/join calls before it signs a join token. It applies the same
-- access and timetable rules as join_live_class, with one difference: the member must already hold a booking for
-- that exact class and date. It never books anyone in.
--
-- Each refusal has its own code so the app can show the right message:
--   BL001 not signed in · BL002 plan has no live classes · BL003 no booking for this session
--   BL004 class not running that day · BL005 room not open yet · BL006 class finished · BL007 no Zoom meeting set
create or replace function public.live_class_sdk_join(p_class uuid, p_date date)
returns table (zoom_meeting_id text, join_url text, class_name text, starts_ts timestamptz, ends_ts timestamptz, display_name text)
language plpgsql security definer set search_path to '' as $$
declare c record; ts timestamptz; l record;
begin
  if auth.uid() is null then raise exception 'Please sign in to join.' using errcode = 'BL001'; end if;
  if not (public.has_entitlement('live_classes') or public.is_support()) then
    raise exception 'Live classes come with BAYSE Inner Circle and BAYSE Black.' using errcode = 'BL002';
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
  -- Attendance, for progress, points and stars (same as join_live_class).
  update public.live_class_bookings b set joined_at = coalesce(b.joined_at, now())
    where b.class_id = p_class and b.class_date = p_date and b.user_id = auth.uid() and b.status = 'booked';
  return query select l.zoom_meeting_id, l.join_url, c.name, ts, ts + make_interval(mins => c.minutes),
    (select coalesce(nullif(btrim(p.first_name), ''), nullif(btrim(p.display_name), '')) from public.profiles p where p.id = auth.uid());
end $$;
revoke all on function public.live_class_sdk_join(uuid, date) from public, anon;
grant execute on function public.live_class_sdk_join(uuid, date) to authenticated;
