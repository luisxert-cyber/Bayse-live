// Transactional email wording and HTML. This file has no server imports so the templates can be unit tested.

export type MemberEmailKind =
  | 'welcome'
  | 'membership_started'
  | 'payment_failed'
  | 'membership_cancelled'
  | 'live_booking'
  | 'live_booking_cancelled'
  | 'live_class_cancelled'
  | 'live_class_launched';

export type MemberEmailData = {
  firstName?: string | null;
  planName?: string | null;
  trialEnd?: string | null;
  currentPeriodEnd?: string | null;
  cancelAt?: string | null;
  className?: string | null;
  startsAt?: string | null;
  minutes?: number | null;
  reason?: string | null;
};

export type RenderedEmail = { subject: string; text: string; html: string };

const DEFAULT_ORIGIN = 'https://www.thebayseclub.com';

const escapeHtml = (value: unknown) => String(value ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

const origin = (value: string) => (value || DEFAULT_ORIGIN).replace(/\/$/, '');
const link = (base: string, path: string) => `${origin(base)}${path}`;

const dateTime = (iso: string | null | undefined) => iso
  ? new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/London', weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit',
  }).format(new Date(iso))
  : '';

const dateOnly = (iso: string | null | undefined) => iso
  ? new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso))
  : '';

/** Convert a UK wall-clock date/time (as stored by the timetable) to an ISO instant. */
export function londonWallClockIso(day: string, time: string) {
  const guess = new Date(`${day}T${time.slice(0, 5)}:00Z`);
  if (Number.isNaN(guess.getTime())) return null;
  const london = new Date(guess.toLocaleString('en-US', { timeZone: 'Europe/London' }));
  const utc = new Date(guess.toLocaleString('en-US', { timeZone: 'UTC' }));
  return new Date(guess.getTime() - (london.getTime() - utc.getTime())).toISOString();
}

type Copy = { subject: string; headline: string; paragraphs: string[]; cta?: { label: string; path: string }; note?: string };

function copy(kind: MemberEmailKind, d: MemberEmailData): Copy {
  const name = d.firstName?.trim() || 'there';
  const className = d.className?.trim() || 'your BAYSE live class';
  const when = dateTime(d.startsAt);
  if (kind === 'welcome') return {
    subject: 'Welcome to The BAYSE Club',
    headline: `Welcome, ${name}`,
    paragraphs: [
      'Your BAYSE Club account is ready. You now have one place for Pilates, live classes, programmes, progress and community.',
      'Start with Today, choose a class that fits your energy, or explore Nourish when you are ready.',
    ],
    cta: { label: 'Open The BAYSE Club', path: '/today' },
    note: 'This is a service email about your BAYSE account. You will still receive essential account, payment and booking messages even if you do not opt into marketing.',
  };
  if (kind === 'membership_started') {
    const trial = d.trialEnd ? `Your free trial runs until ${dateOnly(d.trialEnd)}. Nothing is taken during the trial.` : 'Your membership is active.';
    return {
      subject: 'Your BAYSE membership is ready',
      headline: 'You’re in',
      paragraphs: [
        `${d.planName || 'Your BAYSE membership'} is now ready.`,
        trial,
        d.currentPeriodEnd ? `Your next renewal date is ${dateOnly(d.currentPeriodEnd)}.` : 'You can manage your membership any time from You → Membership.',
      ],
      cta: { label: 'Go to Today', path: '/today' },
      note: 'You can change your card or cancel from You → Membership.',
    };
  }
  if (kind === 'payment_failed') return {
    subject: 'Action needed: update your BAYSE payment',
    headline: 'Your payment needs attention',
    paragraphs: [
      'Your latest BAYSE membership payment did not go through. Your access may be limited if the payment is not fixed.',
      'Update your payment method and Stripe will try again. If you think this is a mistake, contact support@thebayseclub.com.',
    ],
    cta: { label: 'Update payment method', path: '/you/membership' },
    note: 'We never include card details in email.',
  };
  if (kind === 'membership_cancelled') return {
    subject: 'Your BAYSE membership cancellation',
    headline: 'Your cancellation is recorded',
    paragraphs: [
      d.cancelAt ? `Your access continues until ${dateOnly(d.cancelAt)}.` : 'Your membership has ended and no further renewal is scheduled.',
      'You can restart from the membership page whenever you are ready.',
    ],
    cta: { label: 'View membership', path: '/you/membership' },
  };
  if (kind === 'live_booking') return {
    subject: `Booked: ${className}`,
    headline: 'Your live class is booked',
    paragraphs: [
      `${className} is booked for you${when ? ` on ${when}` : ''}.${d.minutes ? ` It is a ${d.minutes}-minute class.` : ''}`,
      'The room opens 15 minutes before the start. Open Live in The BAYSE Club to join when it is time.',
    ],
    cta: { label: 'View my bookings', path: '/live#bookings' },
    note: 'Need to change it? Cancel from Live before the class starts. Separately paid classes are handled by support.',
  };
  if (kind === 'live_booking_cancelled') return {
    subject: `Booking cancelled: ${className}`,
    headline: 'Your live class booking is cancelled',
    paragraphs: [
      `Your booking for ${className}${when ? ` on ${when}` : ''} has been cancelled.`,
      'You can choose another class from the Live timetable any time.',
    ],
    cta: { label: 'See live classes', path: '/live' },
  };
  if (kind === 'live_class_cancelled') return {
    subject: `Class cancelled: ${className}`,
    headline: 'Your live class has been cancelled',
    paragraphs: [
      `${className}${when ? ` on ${when}` : ''} has been cancelled by BAYSE.`,
      d.reason ? `Reason: ${d.reason}` : 'We are sorry for the change. Please choose another class from the timetable.',
    ],
    cta: { label: 'Choose another class', path: '/live' },
    note: 'If you paid separately for this class, the payment is being handled under the booking terms.',
  };
  return {
    subject: `New live class: ${className}`,
    headline: 'A class you asked about is live',
    paragraphs: [
      `${className} is now available on the BAYSE timetable${d.startsAt ? ` at ${when}` : ''}.`,
      'Places are available to book from the Live tab.',
    ],
    cta: { label: 'See the new class', path: '/live' },
  };
}

function shell(c: Copy, base: string): RenderedEmail {
  const safeBase = origin(base);
  const paragraphs = c.paragraphs.map((p) => `<p style="margin:0 0 16px">${escapeHtml(p)}</p>`).join('');
  const button = c.cta ? `<p style="margin:24px 0"><a href="${escapeHtml(link(safeBase, c.cta.path))}" style="display:inline-block;background:#242321;color:#fff;text-decoration:none;padding:13px 20px;border-radius:999px;font-weight:700">${escapeHtml(c.cta.label)}</a></p>` : '';
  const note = c.note ? `<p style="margin:24px 0 0;border-top:1px solid #e5e0dc;padding-top:16px;color:#68635e;font-size:13px">${escapeHtml(c.note)}</p>` : '';
  const text = [c.headline, ...c.paragraphs, c.cta ? `${c.cta.label}: ${link(safeBase, c.cta.path)}` : '', c.note ?? ''].filter(Boolean).join('\n\n');
  const html = `<div style="font-family:Arial,sans-serif;line-height:1.6;color:#242321;max-width:560px;margin:0 auto;padding:24px"><span style="display:none!important;max-height:0;overflow:hidden">${escapeHtml(c.headline)}</span><p style="font-size:12px;letter-spacing:.18em;text-transform:uppercase;color:#9b756f;margin:0 0 24px">THE BAYSE CLUB</p><h1 style="font-size:28px;line-height:1.15;margin:0 0 24px">${escapeHtml(c.headline)}</h1>${paragraphs}${button}${note}<p style="margin:32px 0 0;color:#68635e;font-size:12px">The BAYSE Club · support@thebayseclub.com</p></div>`;
  return { subject: c.subject, text, html };
}

export function renderMemberEmail(kind: MemberEmailKind, data: MemberEmailData = {}, siteUrl = DEFAULT_ORIGIN): RenderedEmail {
  return shell(copy(kind, data), siteUrl);
}

