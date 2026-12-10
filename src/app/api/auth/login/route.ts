import { NextResponse } from "next/server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { createSession } from "@/lib/auth";
import { recordActivity } from "@/lib/activity";

const schema = z.object({ email: z.string().email().max(254), password: z.string().min(1).max(128) });
export async function POST(req: Request) {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Correo o contraseña inválidos." }, { status: 400 });
  const user = await prisma.user.findUnique({ where: { email: parsed.data.email.toLowerCase() } });
  if (!user || !(await bcrypt.compare(parsed.data.password, user.passwordHash))) return NextResponse.json({ error: "Credenciales incorrectas." }, { status: 401 });
  await createSession(user.id);
  await recordActivity(user.id, "login", "Inicio de sesión").catch(() => undefined);
  return NextResponse.json({ user: { id: user.id, name: user.name, email: user.email, role: user.role } });
}
