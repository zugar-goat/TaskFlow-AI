const baseUrl = process.env.SMOKE_BASE_URL || "http://localhost:3000";
const cookieJar = new Map();

async function request(path, options = {}) {
  const headers = { "content-type": "application/json", ...(options.headers || {}) };
  const cookie = [...cookieJar.entries()].map(([key, value]) => `${key}=${value}`).join("; ");
  if (cookie) headers.cookie = cookie;
  const response = await fetch(`${baseUrl}${path}`, { ...options, headers });
  const setCookie = response.headers.get("set-cookie");
  if (setCookie) {
    for (const item of setCookie.split(",")) {
      const match = item.match(/^([^=]+)=([^;]+)/);
      if (match) cookieJar.set(match[1], match[2]);
    }
  }
  const text = await response.text();
  let body;
  try { body = text ? JSON.parse(text) : null; } catch { body = text; }
  return { status: response.status, body };
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const run = async () => {
  const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const email = `smoke-${suffix}@example.test`;
  const password = "PruebaSegura123!";

  let response = await request("/api/auth/register", { method: "POST", body: JSON.stringify({ email, password, name: "Prueba MCP" }) });
  assert(response.status === 201, `registro esperado 201, recibido ${response.status}: ${JSON.stringify(response.body)}`);

  response = await request("/api/tasks", { method: "POST", body: JSON.stringify({ title: `Tarea smoke ${suffix}`, description: "Creada por prueba automatizada" }) });
  assert(response.status === 201, `creación esperada 201, recibido ${response.status}`);
  const taskId = response.body.task.id;

  response = await request("/api/mcp", { method: "POST", body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }) });
  assert(response.status === 200, "tools/list debe responder 200");
  assert(response.body.result.tools.length >= 6, "MCP debe publicar al menos seis herramientas");

  response = await request("/api/mcp", { method: "POST", body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "get_task_summary", arguments: {} } }) });
  assert(response.status === 200 && response.body.result.isError === false, "get_task_summary debe ejecutarse");

  response = await request("/api/mcp", { method: "POST", body: JSON.stringify({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "update_task", arguments: { id: taskId, completed: true } } }) });
  assert(response.status === 200 && response.body.result.isError === false, "update_task debe ejecutarse");

  response = await request("/api/mcp", { method: "POST", body: JSON.stringify({ jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "recent_activity", arguments: { limit: 5 } } }) });
  assert(response.status === 200 && response.body.result.isError === false, "recent_activity debe consultar MongoDB");

  response = await request("/api/mcp", { method: "POST", body: JSON.stringify({ jsonrpc: "2.0", id: 5, method: "tools/call", params: { name: "admin_task_summary", arguments: {} } }) });
  assert(response.body.result?.isError === true, "un usuario normal no puede usar la herramienta admin");

  await request("/api/tasks", { method: "GET" });
  console.log(JSON.stringify({ ok: true, baseUrl, tools: response.body.result?.tools?.length || "varias", testTaskId: taskId }, null, 2));
};

run().catch(error => { console.error(error instanceof Error ? error.message : error); process.exit(1); });
