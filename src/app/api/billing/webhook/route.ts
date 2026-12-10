import Stripe from "stripe";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
export async function POST(req: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret || !process.env.STRIPE_SECRET_KEY) return NextResponse.json({ error: "Webhook no configurado." }, { status: 503 });
  const signature = req.headers.get("stripe-signature"); if (!signature) return NextResponse.json({ error: "Firma requerida." }, { status: 400 });
  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
  let event: Stripe.Event;
  try { event = stripe.webhooks.constructEvent(await req.text(), signature, secret); }
  catch { return NextResponse.json({ error: "Firma de webhook inválida." }, { status: 400 }); }
  const subscription = event.data.object as Stripe.Subscription;
  if (["customer.subscription.created", "customer.subscription.updated", "customer.subscription.deleted"].includes(event.type)) {
    const customerId = typeof subscription.customer === "string" ? subscription.customer : subscription.customer.id;
    const status = subscription.status === "active" ? "ACTIVE" : subscription.status === "trialing" ? "TRIALING" : subscription.status === "past_due" ? "PAST_DUE" : subscription.status === "canceled" ? "CANCELED" : "INACTIVE";
    await prisma.user.updateMany({ where: { stripeCustomerId: customerId }, data: { subscriptionStatus: status, stripeSubscriptionId: subscription.id } });
  }
  return NextResponse.json({ received: true });
}
