'use server';

import { redirect } from 'next/navigation';
import { requireStaff } from '@/lib/auth/session';
import { sendResendEmail, ResendEmailError } from '@/lib/email/resend';

/** Sends a provider test only to the signed-in administrator's own address. */
export async function sendAdminTestEmail() {
  const { user, isAdmin } = await requireStaff('overview');
  if (!isAdmin) redirect('/admin/launch?email_test=denied');
  if (!user.email) redirect('/admin/launch?email_test=no_address');
  if (!process.env.RESEND_API_KEY?.trim()) redirect('/admin/launch?email_test=not_configured');

  let result = 'failed';
  try {
    await sendResendEmail({
      to: user.email,
      subject: 'BAYSE Club email connection test',
      text: 'This is a test of the BAYSE Club transactional email connection. If this reached your inbox, Resend accepted and delivered the message from the configured sender. Member emails remain disabled until they are explicitly enabled in Admin → Feature flags.',
      html: '<div style="font-family:Arial,sans-serif;line-height:1.6;color:#242321;max-width:560px;margin:0 auto;padding:24px"><p style="font-size:12px;letter-spacing:.18em;text-transform:uppercase;color:#9b756f">THE BAYSE CLUB</p><h1 style="font-size:24px">Email connection test</h1><p>This test checks the BAYSE Club transactional email connection.</p><p>If this reached your inbox, Resend accepted and delivered a message from the configured sender.</p><p style="font-size:13px;color:#68635e">Member emails remain disabled until they are explicitly enabled in Admin → Feature flags.</p></div>',
    });
    result = 'sent';
  } catch (error) {
    // Keep recipients, API keys, and provider response bodies out of the logs.
    console.error('[email-test] Resend send failed:', error instanceof ResendEmailError ? `HTTP ${error.status}` : 'unexpected error');
  }

  redirect(`/admin/launch?email_test=${result}`);
}
