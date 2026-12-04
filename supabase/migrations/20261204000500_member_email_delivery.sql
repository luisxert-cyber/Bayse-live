-- Transactional member email delivery records. Resend sends the message; this table keeps
-- the app idempotent and gives support a safe audit trail without storing message bodies.
create table public.email_deliveries (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references public.profiles (id) on delete cascade,
  kind           text not null check (kind in (
    'welcome', 'membership_started', 'payment_failed', 'membership_cancelled',
    'live_booking', 'live_booking_cancelled', 'live_class_cancelled', 'live_class_launched'
  )),
  dedupe_key     text not null check (char_length(dedupe_key) between 1 and 180),
  recipient      text not null check (char_length(recipient) between 3 and 254),
  status         text not null default 'pending' check (status in ('pending', 'sending', 'sent', 'failed')),
  provider_id    text,
  error          text check (char_length(error) <= 500),
  attempted_at   timestamptz,
  sent_at        timestamptz,
  created_at     timestamptz not null default now(),
  unique (user_id, kind, dedupe_key)
);
create index email_deliveries_user_idx on public.email_deliveries (user_id, created_at desc);
create index email_deliveries_status_idx on public.email_deliveries (status, attempted_at);
alter table public.email_deliveries enable row level security;
-- There is deliberately no member policy. Only the service-role sender may read or write delivery records.

