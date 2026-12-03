# Database and permissions

Migrations: `supabase/migrations/` (plain SQL, applied in order). Seed: `supabase/seed.sql` (reference data only, no members).

## Phase 1 tables

| Area | Tables |
| --- | --- |
| Identity | `profiles` (1:1 with `auth.users`), `user_roles`, `studios`, `audit_log` |
| Billing | `plans`, `prices`, `plan_entitlements`, `stripe_customers`, `subscriptions`, `stripe_events`, `entitlement_keys`, `entitlements` |
| Studio links | `studio_memberships`, `studio_tier_entitlements` |
| Onboarding | `onboarding_answers`, `nutrition_preferences`, `programmes`, `programme_recommendations` |
| Special category | `wellness_preferences`, `dietary_needs`, `consent_records` |
| Operations | `feature_flags` |

## Helper functions (used by policies)

`has_role(role)`, `has_role_at(role, studio)`, `is_admin()`, `is_super_admin()`, `manages_studio(studio)`, `has_entitlement(key)`, `has_consent(user, purpose)`. All are `SECURITY DEFINER` with an empty `search_path`.

## Who can do what (Phase 1)

| Data | Member | Studio manager | Admin | Super admin |
| --- | --- | --- | --- | --- |
| Own profile | read, edit (not email) | | | |
| Other profiles | no | home-studio members only (read) | read, edit | read, edit |
| Roles | read own | no | grant/revoke non-admin roles | everything |
| Studio link | request (always pending), withdraw while pending | verify/reject for own studio | all | all |
| Subscriptions, entitlements | read own | no | read | read |
| Onboarding, nutrition prefs | own | no | read | read |
| Wellness, allergies | own only, after consent | **no** | **no** | **no** |
| Consent records | add own, read own (append-only) | no | read | read |
| Audit log | no | no | read | read |
| Plans, prices, programmes, flags | read published | read published | manage | manage |

## Automatic behaviour

- New auth user → profile row. Account email changes → profile email (migration 0400).
- Subscription or studio link change → entitlements rebuilt for that member.
- `past_due` keeps access for 7 days after the period end, then stops.
- Plan or tier mapping change → everyone affected is rebuilt.
- Withdrawing wellness or allergy consent deletes that data.
- Role, studio link and flag changes → audit log.

## Tests

`supabase/tests/rls_test.sql`: 56 checks signing in as a member, two studio managers, an admin, a super admin and an anonymous visitor. Last run: 56/56 passed; email sync check passed in a later run on 18 November 2026 against Postgres 17 (Supabase, London) in an isolated schema.

## Phase 5 data layer (migration 0500)

Groups (`global`, `studio`, `programme`, `circle` capped at 10 to 20, `topic`), `group_members`, `posts`, `comments`, `reactions`, `activities` (padel, walk, social), `activity_rsvps`, `activity_messages`, `notifications`, `reports`, `account_restrictions`, `blocks`, `discovery_prefs`.

- Taking part needs: a real (not anonymous) account, the `community` entitlement, adult confirmation, a display name, and no active restriction (`can_participate()`).
- Places are only changed by `join_activity()` and `leave_activity()`, which lock the activity row, so capacity can never be exceeded. Leaving promotes the first person waiting and notifies them.
- Hosts get a place automatically, cannot shrink capacity below the people going, and cancel rather than leave. Cancelling notifies everyone on it.
- New activities notify members at the same studio who chose that activity type.
- `queue_activity_reminders()` (run every 15 minutes by a scheduler) sends one reminder per person going within 24 hours, and marks finished activities completed.
- Studio communities need a verified link to that studio. Posts are visible to group members only. Blocking hides each person's content and activities from the other.
- Reports always start open; only moderators see and resolve them; the reporter is told the outcome. Only moderators can hide content.

Tests: `supabase/tests/community_test.sql`, 48 checks, all passing on 18 November 2026.

## Exec KPIs (migration `20261203000300_admin_kpis.sql`)

`admin_kpis()` returns one row per calendar month (UK time) for the last 12 months, for Admin → Reports: recurring revenue, estimated revenue, live members, joiners and cancellations, membership length, active members, live class bookings and attendance, and trial outcomes. Admins only; test accounts are left out. The database keeps no payment history, so past months are rebuilt from each subscription's dates and revenue is an estimate from renewal dates (Stripe is the record of what was taken). Live classes have no size limit, so show-up rate and members per class stand in for capacity utilisation and class occupancy. The cards are built in `lib/reports/kpis.ts` (unit tests in `tests/unit/kpis.test.ts`). Until the migration is applied to the live database the Reports screen simply leaves the KPI cards out.
