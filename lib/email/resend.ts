import 'server-only';

const DEFAULT_FROM = 'The BAYSE Club <hello@thebayseclub.com>';

export type ResendMessage = {
  to: string;
  subject: string;
  text: string;
  html: string;
  idempotencyKey?: string;
};

export class ResendEmailError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
    this.name = 'ResendEmailError';
  }
}

/** Server-only Resend configuration. The sender can be overridden in Netlify. */
export function resendConfig() {
  return {
    apiKey: process.env.RESEND_API_KEY?.trim() ?? '',
    from: process.env.RESEND_FROM_EMAIL?.trim() || DEFAULT_FROM,
  };
}

/** Send one transactional message through Resend. Never call this from browser code. */
export async function sendResendEmail(message: ResendMessage): Promise<{ id: string | null }> {
  const { apiKey, from } = resendConfig();
  if (!apiKey) throw new Error('RESEND_API_KEY is not set.');

  let response: Response;
  try {
    response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      cache: 'no-store',
      signal: AbortSignal.timeout(15_000),
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        ...(message.idempotencyKey ? { 'Idempotency-Key': message.idempotencyKey } : {}),
      },
      body: JSON.stringify({
        from,
        to: [message.to],
        subject: message.subject,
        text: message.text,
        html: message.html,
      }),
    });
  } catch {
    throw new ResendEmailError(0, 'Could not reach Resend.');
  }

  const result = await response.json().catch(() => null) as { id?: unknown; message?: unknown } | null;
  if (!response.ok) {
    const detail = typeof result?.message === 'string' ? result.message.slice(0, 180) : 'Resend rejected the message.';
    throw new ResendEmailError(response.status, detail);
  }

  return { id: typeof result?.id === 'string' ? result.id : null };
}
