import { NextResponse } from "next/server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { createSession } from "@/lib/auth";
import { recordActivity } from "@/lib/activity";

const schema = z.object({ email: z.string().email().max(254), password: z.string().min(10).max(128), name: z.string().trim().min(1).max(80) });
export async function POST(req: Request) {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Datos inválidos. La contraseña debe tener al menos 10 caracteres." }, { status: 400 });
  const { email, password, name } = parsed.data;
  try {
    const user = await prisma.user.create({ data: { email: email.toLowerCase(), name: name.trim(), passwordHash: await bcrypt.hash(password, 12) } });
    await createSession(user.id);
    await recordActivity(user.id, "account_created", "Se creó la cuenta").catch(() => undefined);
    return NextResponse.json({ user: { id: user.id, name: user.name, email: user.email, role: user.role } }, { status: 201 });
  } catch (e: unknown) {
    if (typeof e === "object" && e !== null && "code" in e && e.code === "P2002") return NextResponse.json({ error: "Ese correo ya está registrado." }, { status: 409 });
    return NextResponse.json({ error: "No se pudo crear la cuenta." }, { status: 500 });
  }
}
