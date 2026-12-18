import { NextResponse } from "next/server";
import { getStripe } from "@/lib/stripe";
import { settle } from "@/lib/backoffice/orders";
import { dbReady } from "@/lib/backoffice/env";

/**
 * Stripe webhook: Stripe > Developers > Webhooks > add  https://<site>/api/webhook  with the events
 *   checkout.session.completed, checkout.session.async_payment_succeeded
 * A paid checkout becomes an order on the board at /store (see lib/backoffice/orders `settle`).
 *
 * The message itself is never trusted: only the session id is taken from it, and the session is read
 * back from Stripe with the secret key before anything is saved. So it works with or without
 * STRIPE_WEBHOOK_SECRET; when the secret is set, the signature is checked as well.
 */
const EVENTS = ["checkout.session.completed", "checkout.session.async_payment_succeeded"];

export async function POST(req: Request) {
  const stripe = getStripe();
  if (!stripe || !dbReady()) return NextResponse.json({ error: "Not set up" }, { status: 503 });

  const payload = await req.text();
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  type Incoming = { type?: string; data?: { object?: { id?: string } } } | null;
  let event: Incoming = null;
  if (secret) {
    try {
      event = stripe.webhooks.constructEvent(payload, req.headers.get("stripe-signature") ?? "", secret) as unknown as Incoming;
    } catch (e) {
      return NextResponse.json({ error: `Invalid signature: ${e instanceof Error ? e.message : ""}` }, { status: 400 });
    }
  } else {
    try {
      event = JSON.parse(payload);
    } catch {
      event = null;
    }
  }
  if (!event?.type || !EVENTS.includes(event.type)) return NextResponse.json({ ignored: true });

  try {
    const site = process.env.NEXT_PUBLIC_SITE_URL ?? new URL(req.url).origin;
    await settle(event.data?.object?.id, site.replace(/\/$/, ""));
    return NextResponse.json({ received: true });
  } catch (e) {
    console.error("[webhook]", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "Error" }, { status: 500 }); // Stripe tries again later
  }
}
