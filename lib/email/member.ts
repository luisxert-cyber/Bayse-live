import 'server-only';

import { createAdminClient } from '@/lib/supabase/admin';
import { publicEnv } from '@/lib/env';
import { ResendEmailError, sendResendEmail } from './resend';
import { renderMemberEmail, type MemberEmailData, type MemberEmailKind } from './templates';

export type MemberEmailResult = 'sent' | 'duplicate' | 'skipped' | 'failed';

export type SendMemberEmailArgs = {
  userId: string;
  kind: MemberEmailKind;
  dedupeKey: string;
  to?: string | null;
  firstName?: string | null;
  data?: Omit<MemberEmailData, 'firstName'>;
};

const validEmail = (value: string | null | undefined) => {
  const email = value?.trim().toLowerCase() ?? '';
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
};

/**
 * Send one transactional message when the member_emails flag is on.
 * Provider failures are recorded and returned rather than thrown: a booking or Stripe webhook must never fail
 * because an email provider is temporarily unavailable.
 */
export async function sendMemberEmail(args: SendMemberEmailArgs): Promise<MemberEmailResult> {
  try {
    return await sendMemberEmailInternal(args);
  } catch {
    // Email is a side effect. Missing configuration or a database problem must not interrupt
    // account creation, booking, class management or a verified Stripe webhook.
    console.error('[email] member delivery could not be prepared.');
    return 'failed';
  }
}

async function sendMemberEmailInternal(args: SendMemberEmailArgs): Promise<MemberEmailResult> {
  const admin = createAdminClient();
  const { data: flag, error: flagError } = await admin.from('feature_flags').select('enabled').eq('key', 'member_emails').maybeSingle();
  if (flagError) {
    console.error('[email] could not read member_emails flag:', flagError.message);
    return 'failed';
  }
  if (flag?.enabled !== true) return 'skipped';

  const { data: profile, error: profileError } = await admin.from('profiles').select('email, first_name').eq('id', args.userId).maybeSingle();
  if (profileError) {
    console.error('[email] could not load recipient:', profileError.message);
    return 'failed';
  }
  const to = validEmail(args.to ?? profile?.email);
  if (!to) return 'skipped';
  const firstName = args.firstName ?? (profile?.first_name as string | null | undefined) ?? null;
  const rendered = renderMemberEmail(args.kind, { ...(args.data ?? {}), firstName }, publicEnv.siteUrl);

  // The delivery table is added by the email-workflows migration. Do not send when it is missing:
  // otherwise a deploy without its migration could send duplicates on every retry.
  const { data: existing, error: findError } = await admin.from('email_deliveries')
    .select('id, status').eq('user_id', args.userId).eq('kind', args.kind).eq('dedupe_key', args.dedupeKey).maybeSingle();
  if (findError) {
    console.error('[email] delivery log is unavailable:', findError.message);
    return 'failed';
  }
  let delivery = existing as { id: string; status: string } | null;
  if (delivery?.status === 'sent') return 'duplicate';
  if (!delivery) {
    const { data: created, error: createError } = await admin.from('email_deliveries').insert({
      user_id: args.userId, kind: args.kind, dedupe_key: args.dedupeKey, recipient: to, status: 'pending',
    }).select('id, status').single();
    if (createError || !created) {
      // Another request may have created this exact delivery between the read and insert.
      if (createError?.code === '23505') return 'duplicate';
      console.error('[email] could not record delivery:', createError?.message ?? 'unknown error');
      return 'failed';
    }
    delivery = created as { id: string; status: string };
  }
  if (delivery.status === 'sending') return 'duplicate';

  const { data: claimed, error: claimError } = await admin.from('email_deliveries').update({
    status: 'sending', recipient: to, attempted_at: new Date().toISOString(), error: null,
  }).eq('id', delivery.id).in('status', ['pending', 'failed']).select('id').maybeSingle();
  if (claimError || !claimed) return 'duplicate';

  try {
    const { id } = await sendResendEmail({
      to,
      subject: rendered.subject,
      text: rendered.text,
      html: rendered.html,
      idempotencyKey: `bayse-member-email/${delivery.id}`,
    });
    await admin.from('email_deliveries').update({ status: 'sent', provider_id: id, sent_at: new Date().toISOString(), error: null }).eq('id', delivery.id);
    return 'sent';
  } catch (error) {
    const status = error instanceof ResendEmailError ? `Resend HTTP ${error.status}` : 'Email provider request failed';
    await admin.from('email_deliveries').update({ status: 'failed', error: status }).eq('id', delivery.id);
    console.error('[email] member message failed:', status);
    return 'failed';
  }
}

