import { NextResponse } from "next/server";
import { z } from "zod";
import { currentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { recordActivity } from "@/lib/activity";
const createSchema = z.object({ title: z.string().trim().min(1).max(160), description: z.string().trim().max(2000).optional() });
export async function GET() {
  const user = await currentUser(); if (!user) return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  const tasks = await prisma.task.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" } });
  return NextResponse.json({ tasks });
}
export async function POST(req: Request) {
  const user = await currentUser(); if (!user) return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  const input = createSchema.safeParse(await req.json().catch(() => null)); if (!input.success) return NextResponse.json({ error: "Datos de tarea inválidos." }, { status: 400 });
  const task = await prisma.task.create({ data: { ...input.data, userId: user.id } });
  await recordActivity(user.id, "task_created", `Tarea creada: ${task.title}`).catch(() => undefined);
  return NextResponse.json({ task }, { status: 201 });
}
