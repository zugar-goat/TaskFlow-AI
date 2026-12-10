import { NextResponse } from "next/server";
import { z } from "zod";
import { currentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { recordActivity } from "@/lib/activity";
const schema = z.object({ title: z.string().trim().min(1).max(160).optional(), description: z.string().trim().max(2000).optional(), completed: z.boolean().optional() }).refine(x => Object.keys(x).length > 0);
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser(); if (!user) return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  const { id } = await params; const input = schema.safeParse(await req.json().catch(() => null));
  if (!input.success) return NextResponse.json({ error: "Cambios inválidos." }, { status: 400 });
  const existing = await prisma.task.findFirst({ where: { id, userId: user.id } });
  if (!existing) return NextResponse.json({ error: "Tarea no encontrada." }, { status: 404 });
  const task = await prisma.task.update({ where: { id }, data: input.data });
  await recordActivity(user.id, "task_updated", `Tarea actualizada: ${task.title}`).catch(() => undefined);
  return NextResponse.json({ task });
}
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser(); if (!user) return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  const { id } = await params; const result = await prisma.task.deleteMany({ where: { id, userId: user.id } });
  if (!result.count) return NextResponse.json({ error: "Tarea no encontrada." }, { status: 404 });
  await recordActivity(user.id, "task_deleted", "Se eliminó una tarea").catch(() => undefined);
  return NextResponse.json({ ok: true });
}
