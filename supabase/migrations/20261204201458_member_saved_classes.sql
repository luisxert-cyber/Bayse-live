create table public.member_saved_classes (
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  class_key text not null check (class_key ~ '^(guided|video):[a-z0-9-]{1,150}$'),
  saved_at timestamptz not null default now(),
  primary key (user_id, class_key)
);

alter table public.member_saved_classes enable row level security;

revoke all on table public.member_saved_classes from public, anon, authenticated;
grant select, delete on table public.member_saved_classes to authenticated;
grant insert (class_key) on table public.member_saved_classes to authenticated;

create policy member_saved_classes_owner on public.member_saved_classes
  for all to authenticated
  using (user_id = (select auth.uid()) and not coalesce((select (auth.jwt()->>'is_anonymous')::boolean), false))
  with check (user_id = (select auth.uid()) and not coalesce((select (auth.jwt()->>'is_anonymous')::boolean), false));
