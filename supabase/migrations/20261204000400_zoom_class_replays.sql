-- Leave recording reminders off until each class is ready to be recorded.
alter table public.live_classes add column record_for_replay boolean not null default false;

alter table public.video_classes
  add column replay_class_id uuid references public.live_classes (id),
  add column replay_date date,
  add constraint video_classes_one_replay_per_session unique (replay_class_id, replay_date),
  add constraint video_classes_replay_source check (
    (replay_class_id is null and replay_date is null)
    or (replay_class_id is not null and replay_date is not null
      and video_path is not null and video_path ~ '^[0-9a-f-]+\.mp4$'
      and video_url is null and not free)
  );
create unique index video_classes_replay_file on public.video_classes (video_path)
  where replay_class_id is not null;

-- Ordinary filmed classes keep their policies. Only admins manage Zoom replay drafts.
create policy video_replays_read on public.video_classes as restrictive for select to anon, authenticated
  using (replay_class_id is null or (select public.is_admin()) or
    (status = 'published' and (select auth.uid()) is not null and (select public.has_entitlement('on_demand'))));
create policy video_replays_create on public.video_classes as restrictive for insert to authenticated
  with check (replay_class_id is null or (select public.is_admin()));
create policy video_replays_edit on public.video_classes as restrictive for update to authenticated
  using (replay_class_id is null or (select public.is_admin()))
  with check (replay_class_id is null or (select public.is_admin()));
create policy video_replays_remove on public.video_classes as restrictive for delete to authenticated
  using (replay_class_id is null or (select public.is_admin()));

insert into storage.buckets (id, name, public, allowed_mime_types)
values ('class-replays', 'class-replays', false, array['video/mp4']);

create policy "class-replays: approved videos for members" on storage.objects for select to authenticated
  using (bucket_id = 'class-replays' and (
    (select public.is_admin())
    or ((select public.has_entitlement('on_demand')) and exists (
      select 1 from public.video_classes v
      where v.replay_class_id is not null and v.video_path = name and v.status = 'published'
    ))
  ));
create policy "class-replays: admins upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'class-replays' and (select public.is_admin()));
create policy "class-replays: admins remove" on storage.objects for delete to authenticated
  using (bucket_id = 'class-replays' and (select public.is_admin()));
