import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth/session';
import { createAdminClient } from '@/lib/supabase/admin';
import { getStripe } from '@/lib/billing/stripe';
import { parseSessionId } from '@/lib/live/session';
import { settleClassCheckout } from '@/lib/live/drop-in-server';
import { bookPath, type CheckoutLike } from '@/lib/live/drop-in';

export const metadata = { title: 'Booking your class', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

// Where the payment form lands when it finishes. The Checkout Session is fetched from Stripe with the server's
// key and must belong to the signed-in buyer and to this class; only then is it applied, through the same
// repeat-safe database function the webhook uses. The booking page then shows where things stand: booked,
// payment being confirmed (it refreshes itself), or not finished. Nothing depends on this page being reached:
// the webhook does the same job in the background.

export default async function BookDone({ params, searchParams }: { params: Promise<{ session: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { session: raw } = await params;
  const sp = await searchParams;
  const user = await requireUser(bookPath(raw));
  const session = parseSessionId(raw);
  if (!session) redirect('/live');
  const checkoutId = sp.session_id;
  if (!checkoutId || !/^cs_[A-Za-z0-9_]+$/.test(checkoutId)) redirect(bookPath(raw));

  let open = false;
  try {
    const checkout = await (await getStripe()).checkout.sessions.retrieve(checkoutId);
    const mine = checkout.client_reference_id === user.id && checkout.metadata?.live_class_id === session.classId && checkout.metadata?.live_class_date === session.date;
    if (mine) {
      open = checkout.status === 'open';
      if (!open) await settleClassCheckout(createAdminClient(), checkout as unknown as CheckoutLike);
    }
  } catch (e) {
    // The webhook will still record the payment; the booking page checks again.
    console.error('[class] could not confirm a checkout on return:', e instanceof Error ? e.message : e);
  }
  redirect(open ? `${bookPath(raw)}?checkout=open` : bookPath(raw));
}
