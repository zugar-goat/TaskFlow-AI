import Stripe from "stripe";
import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
function stripeClient() { if (!process.env.STRIPE_SECRET_KEY) throw new Error("Stripe no configurado"); return new Stripe(process.env.STRIPE_SECRET_KEY); }
export async function POST() {
  const user = await currentUser(); if (!user) return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  if (!process.env.STRIPE_PRICE_ID || !process.env.APP_URL) return NextResponse.json({ error: "Pagos no configurados." }, { status: 503 });
  try {
    const stripe = stripeClient();
    let customerId = (await prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { stripeCustomerId: true } })).stripeCustomerId;
    if (!customerId) {
      const customer = await stripe.customers.create({ email: user.email, name: user.name, metadata: { userId: user.id } });
      customerId = customer.id; await prisma.user.update({ where: { id: user.id }, data: { stripeCustomerId: customerId } });
    }
    const session = await stripe.checkout.sessions.create({ mode: "subscription", customer: customerId, line_items: [{ price: process.env.STRIPE_PRICE_ID, quantity: 1 }], success_url: `${process.env.APP_URL}/?subscription=success`, cancel_url: `${process.env.APP_URL}/?subscription=cancelled`, metadata: { userId: user.id }, subscription_data: { metadata: { userId: user.id } } });
    return NextResponse.json({ url: session.url });
  } catch { return NextResponse.json({ error: "No se pudo iniciar el checkout de prueba." }, { status: 502 }); }
}
