import { NextResponse } from "next/server";
import { z } from "zod";
import { currentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { recentActivity, recordActivity } from "@/lib/activity";

const tools = [
  { name: "get_account", description: "Devuelve el perfil y estado de suscripción de la cuenta autenticada.", inputSchema: { type: "object", properties: {}, additionalProperties: false } },
  { name: "list_tasks", description: "Lista tareas propias, opcionalmente filtradas por estado.", inputSchema: { type: "object", properties: { completed: { type: "boolean" } }, additionalProperties: false } },
  { name: "create_task", description: "Crea una tarea para la cuenta autenticada.", inputSchema: { type: "object", properties: { title: { type: "string", minLength: 1, maxLength: 160 }, description: { type: "string", maxLength: 2000 } }, required: ["title"], additionalProperties: false } },
  { name: "update_task", description: "Actualiza una tarea propia por su identificador.", inputSchema: { type: "object", properties: { id: { type: "string", minLength: 1 }, title: { type: "string", minLength: 1, maxLength: 160 }, description: { type: "string", maxLength: 2000 }, completed: { type: "boolean" } }, required: ["id"], additionalProperties: false } },
  { name: "delete_task", description: "Elimina una tarea propia por su identificador.", inputSchema: { type: "object", properties: { id: { type: "string", minLength: 1 } }, required: ["id"], additionalProperties: false } },
  { name: "recent_activity", description: "Consulta actividad reciente propia almacenada en MongoDB.", inputSchema: { type: "object", properties: { limit: { type: "integer", minimum: 1, maximum: 20 } }, additionalProperties: false } },
  { name: "get_task_summary", description: "Devuelve el conteo propio de tareas totales, pendientes y completadas.", inputSchema: { type: "object", properties: {}, additionalProperties: false } },
  { name: "admin_task_summary", description: "Resumen global de tareas; exclusivo para administradores.", inputSchema: { type: "object", properties: {}, additionalProperties: false } }
];

const callInput = z.object({ name: z.string(), arguments: z.record(z.string(), z.unknown()).default({}) });

async function invoke(name: string, args: Record<string, unknown>, user: NonNullable<Awaited<ReturnType<typeof currentUser>>>) {
  switch (name) {
    case "get_account":
      return { id: user.id, name: user.name, email: user.email, role: user.role, subscriptionStatus: user.subscriptionStatus };
    case "list_tasks": {
      const completed = typeof args.completed === "boolean" ? args.completed : undefined;
      return prisma.task.findMany({ where: { userId: user.id, ...(completed === undefined ? {} : { completed }) }, orderBy: { createdAt: "desc" }, take: 100 });
    }
    case "create_task": {
      const input = z.object({ title: z.string().trim().min(1).max(160), description: z.string().max(2000).optional() }).parse(args);
      const task = await prisma.task.create({ data: { ...input, userId: user.id } });
      await recordActivity(user.id, "task_created", `Tarea creada: ${task.title}`).catch(() => undefined);
      return task;
    }
    case "update_task": {
      const input = z.object({ id: z.string().min(1), title: z.string().trim().min(1).max(160).optional(), description: z.string().max(2000).optional(), completed: z.boolean().optional() }).refine(value => Object.keys(value).some(key => key !== "id")).parse(args);
      const existing = await prisma.task.findFirst({ where: { id: input.id, userId: user.id } });
      if (!existing) throw new Error("Tarea no encontrada o fuera de tu cuenta.");
      const { id, ...data } = input;
      const task = await prisma.task.update({ where: { id }, data });
      await recordActivity(user.id, "task_updated", `Tarea actualizada: ${task.title}`).catch(() => undefined);
      return task;
    }
    case "delete_task": {
      const input = z.object({ id: z.string().min(1) }).parse(args);
      const result = await prisma.task.deleteMany({ where: { id: input.id, userId: user.id } });
      if (!result.count) throw new Error("Tarea no encontrada o fuera de tu cuenta.");
      await recordActivity(user.id, "task_deleted", "Se eliminó una tarea").catch(() => undefined);
      return { deleted: true, id: input.id };
    }
    case "recent_activity": {
      const limit = z.object({ limit: z.number().int().min(1).max(20).optional() }).parse(args).limit;
      return recentActivity(user.id, limit ?? 10);
    }
    case "get_task_summary": {
      const [total, completed] = await Promise.all([prisma.task.count({ where: { userId: user.id } }), prisma.task.count({ where: { userId: user.id, completed: true } })]);
      return { totalTasks: total, completedTasks: completed, pendingTasks: total - completed };
    }
    case "admin_task_summary": {
      if (user.role !== "ADMIN") throw new Error("Permiso denegado: herramienta exclusiva para administradores.");
      const [total, completed] = await Promise.all([prisma.task.count(), prisma.task.count({ where: { completed: true } })]);
      return { totalTasks: total, completedTasks: completed, pendingTasks: total - completed };
    }
    default: throw new Error("Herramienta desconocida.");
  }
}

export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ jsonrpc: "2.0", error: { code: -32001, message: "No autenticado" }, id: null }, { status: 401 });
  const body = await req.json().catch(() => null);
  if (!body || body.jsonrpc !== "2.0" || typeof body.method !== "string") return NextResponse.json({ jsonrpc: "2.0", error: { code: -32600, message: "Solicitud JSON-RPC inválida" }, id: body?.id ?? null }, { status: 400 });
  const id = body.id ?? null;
  if (body.method === "notifications/initialized") return new Response(null, { status: 202 });
  if (body.method === "initialize") return NextResponse.json({ jsonrpc: "2.0", id, result: { protocolVersion: "2024-11-05", capabilities: { tools: {} }, serverInfo: { name: "taskflow-mcp", version: "1.1.0" } } });
  if (body.method === "tools/list") return NextResponse.json({ jsonrpc: "2.0", id, result: { tools } });
  if (body.method === "tools/call") {
    const parsed = callInput.safeParse(body.params);
    if (!parsed.success) return NextResponse.json({ jsonrpc: "2.0", id, error: { code: -32602, message: "Parámetros inválidos" } }, { status: 400 });
    try {
      const result = await invoke(parsed.data.name, parsed.data.arguments, user);
      return NextResponse.json({ jsonrpc: "2.0", id, result: { content: [{ type: "text", text: JSON.stringify(result) }], structuredContent: result, isError: false } });
    } catch (e) {
      return NextResponse.json({ jsonrpc: "2.0", id, result: { content: [{ type: "text", text: e instanceof Error ? e.message : "Error al ejecutar herramienta" }], isError: true } });
    }
  }
  return NextResponse.json({ jsonrpc: "2.0", id, error: { code: -32601, message: "Método no encontrado" } }, { status: 404 });
}
