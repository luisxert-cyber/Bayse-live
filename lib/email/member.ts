import 'server-only';
import { SITE } from '@/lib/site/seo';
import { sendResendEmail } from '@/lib/email/resend';

const html = (value: string) => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

export function sendMemberEmail(to: string, key: string, subject: string, message: string, path: string, button: string) {
  const url = new URL(path, SITE).href;
  return sendResendEmail({
    to, subject, idempotencyKey: key,
    text: `${message}\n\n${button}: ${url}`,
    html: `<p>${html(message)}</p><p><a href="${html(url)}">${html(button)}</a></p>`,
  });
}
