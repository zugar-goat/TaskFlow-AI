import OpenAI from "openai";
import { NextResponse } from "next/server";
import { z } from "zod";
import { currentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { recentActivity, recordActivity } from "@/lib/activity";

const schema = z.object({ message: z.string().trim().min(1).max(2000) });
const tools = [
  { type: "function" as const, function: { name: "get_account", description: "Consultar perfil y suscripción del usuario autenticado", parameters: { type: "object", properties: {}, additionalProperties: false } } },
  { type: "function" as const, function: { name: "list_tasks", description: "Consultar las tareas propias", parameters: { type: "object", properties: { completed: { type: "boolean" } }, additionalProperties: false } } },
  { type: "function" as const, function: { name: "create_task", description: "Crear una tarea propia cuando el usuario lo solicite claramente", parameters: { type: "object", properties: { title: { type: "string" }, description: { type: "string" } }, required: ["title"], additionalProperties: false } } },
  { type: "function" as const, function: { name: "update_task", description: "Modificar una tarea propia por su identificador", parameters: { type: "object", properties: { id: { type: "string" }, title: { type: "string" }, description: { type: "string" }, completed: { type: "boolean" } }, required: ["id"], additionalProperties: false } } },
  { type: "function" as const, function: { name: "delete_task", description: "Eliminar una tarea propia por su identificador", parameters: { type: "object", properties: { id: { type: "string" } }, required: ["id"], additionalProperties: false } } },
  { type: "function" as const, function: { name: "recent_activity", description: "Consultar actividad propia reciente", parameters: { type: "object", properties: { limit: { type: "integer" } }, additionalProperties: false } } },
  { type: "function" as const, function: { name: "get_task_summary", description: "Obtener resumen propio de tareas", parameters: { type: "object", properties: {}, additionalProperties: false } } }
];

async function callMcpTool(name: string, args: Record<string, unknown>, userId: string) {
  if (name === "get_account") {
    return prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { id: true, name: true, email: true, role: true, subscriptionStatus: true } });
  }
  if (name === "list_tasks") return prisma.task.findMany({ where: { userId, ...(typeof args.completed === "boolean" ? { completed: args.completed } : {}) }, orderBy: { createdAt: "desc" }, take: 100 });
  if (name === "create_task") {
    const input = z.object({ title: z.string().trim().min(1).max(160), description: z.string().max(2000).optional() }).parse(args);
    const task = await prisma.task.create({ data: { ...input, userId } });
    await recordActivity(userId, "task_created", `Tarea creada: ${task.title}`).catch(() => undefined);
    return task;
  }
  if (name === "update_task") {
    const input = z.object({ id: z.string().min(1), title: z.string().trim().min(1).max(160).optional(), description: z.string().max(2000).optional(), completed: z.boolean().optional() }).refine(value => Object.keys(value).some(key => key !== "id")).parse(args);
    const existing = await prisma.task.findFirst({ where: { id: input.id, userId } });
    if (!existing) throw new Error("Tarea no encontrada o fuera de tu cuenta.");
    const { id, ...data } = input;
    const task = await prisma.task.update({ where: { id }, data });
    await recordActivity(userId, "task_updated", `Tarea actualizada: ${task.title}`).catch(() => undefined);
    return task;
  }
  if (name === "delete_task") {
    const input = z.object({ id: z.string().min(1) }).parse(args);
    const result = await prisma.task.deleteMany({ where: { id: input.id, userId } });
    if (!result.count) throw new Error("Tarea no encontrada o fuera de tu cuenta.");
    await recordActivity(userId, "task_deleted", "Se eliminó una tarea").catch(() => undefined);
    return { deleted: true, id: input.id };
  }
  if (name === "recent_activity") return recentActivity(userId, Math.min(20, Math.max(1, Number(args.limit) || 10)));
  if (name === "get_task_summary") {
    const [total, completed] = await Promise.all([prisma.task.count({ where: { userId } }), prisma.task.count({ where: { userId, completed: true } })]);
    return { totalTasks: total, completedTasks: completed, pendingTasks: total - completed };
  }
  throw new Error("Herramienta no permitida para el chat.");
}

export async function POST(req: Request) {
  const user = await currentUser(); if (!user) return NextResponse.json({ error: "Inicia sesión para usar el asistente." }, { status: 401 });
  const input = schema.safeParse(await req.json().catch(() => null)); if (!input.success) return NextResponse.json({ error: "Mensaje inválido." }, { status: 400 });
  if (!process.env.OPENAI_API_KEY) return NextResponse.json({ error: "El asistente no está configurado. Añade OPENAI_API_KEY en el servidor." }, { status: 503 });
  try {
    const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
    const first = await openai.chat.completions.create({ model: process.env.OPENAI_MODEL || "gpt-4o-mini", messages: [{ role: "system", content: `Eres TaskFlow, un asistente en español. Usa herramientas MCP para consultar o modificar únicamente datos propios. Nunca inventes datos. Usuario autenticado: ${user.name}.` }, { role: "user", content: input.data.message }], tools, tool_choice: "auto" });
    const message = first.choices[0]?.message;
    if (!message) return NextResponse.json({ error: "El asistente no devolvió respuesta." }, { status: 502 });
    if (!message.tool_calls?.length) return NextResponse.json({ reply: message.content || "¿En qué puedo ayudarte con tus tareas?" });
    const results = await Promise.all(message.tool_calls.map(async call => {
      const args = JSON.parse(call.function.arguments || "{}") as Record<string, unknown>;
      return { role: "tool" as const, tool_call_id: call.id, content: JSON.stringify(await callMcpTool(call.function.name, args, user.id)) };
    }));
    const second = await openai.chat.completions.create({ model: process.env.OPENAI_MODEL || "gpt-4o-mini", messages: [{ role: "system", content: "Responde en español, de forma útil y concisa, basándote únicamente en resultados autorizados." }, { role: "user", content: input.data.message }, message, ...results], tools, tool_choice: "none" });
    return NextResponse.json({ reply: second.choices[0]?.message.content || "Listo." });
  } catch (e) {
    console.error("chat request failed", e instanceof Error ? e.message : "unknown");
    return NextResponse.json({ error: "No se pudo procesar la solicitud del asistente." }, { status: 502 });
  }
}
