"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";

type User = { id: string; name: string; email: string; role: string; subscriptionStatus?: string };
type Task = { id: string; title: string; description?: string | null; completed: boolean; createdAt?: string };
type ChatMessage = { role: "assistant" | "user"; text: string };
type IconName = "grid" | "check" | "spark" | "search" | "plus" | "bell" | "arrow" | "clock" | "target" | "logout" | "send" | "close" | "trash" | "calendar" | "menu";

const iconPaths: Record<IconName, string[]> = {
  grid: ["M3 3h7v7H3z", "M14 3h7v7h-7z", "M14 14h7v7h-7z", "M3 14h7v7H3z"],
  check: ["m5 12 4 4L19 6"], spark: ["m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-2-5.8L4 11l6-2.2L12 3Z", "m19 14 1.1 2.9L23 18l-2.9 1.1L19 22l-1.1-2.9L15 18l2.9-1.1L19 14Z"],
  search: ["m21 21-4.3-4.3", "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16Z"], plus: ["M12 5v14", "M5 12h14"], bell: ["M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9", "M10 21h4"],
  arrow: ["M7 17 17 7", "M7 7h10v10"], clock: ["M12 8v4l3 2", "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z"], target: ["M12 22a10 10 0 1 0-10-10", "M12 18a6 6 0 1 0-6-6", "M12 14a2 2 0 1 0-2-2", "m12 12 7-7", "M19 5h-4", "M19 5v4"],
  logout: ["M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4", "m16 17 5-5-5-5", "M21 12H9"], send: ["m22 2-7 20-4-9-9-4Z", "M22 2 11 13"], close: ["m18 6-12 12", "m6 6 12 12"], trash: ["M3 6h18", "M8 6V4h8v2", "m19 6-1 14H6L5 6", "M10 11v5", "M14 11v5"], calendar: ["M8 2v4", "M16 2v4", "M3 10h18", "M5 4h14a2 2 0 0 1 2 2v14H3V6a2 2 0 0 1 2-2Z"], menu: ["M4 6h16", "M4 12h16", "M4 18h16"]
};
function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{iconPaths[name].map((d, i) => <path d={d} key={i} />)}</svg>;
}

export default function Home() {
  const [user, setUser] = useState<User | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [mode, setMode] = useState<"login" | "register">("login");
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState<"all" | "pending" | "completed">("all");
  const [query, setQuery] = useState("");
  const [showComposer, setShowComposer] = useState(false);
  const [activeNav, setActiveNav] = useState("Inicio");
  const [chatInput, setChatInput] = useState("");
  const [chatBusy, setChatBusy] = useState(false);
  const [chatError, setChatError] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([{ role: "assistant", text: "¡Hola! Soy tu asistente TaskFlow. Puedo ayudarte a organizar tus tareas o crear una nueva. ¿Qué tienes en mente?" }]);

  async function load() {
    try {
      const response = await fetch("/api/auth/me");
      if (response.ok) {
        const data = await response.json();
        setUser(data.user);
        const taskResponse = await fetch("/api/tasks");
        if (taskResponse.ok) setTasks((await taskResponse.json()).tasks || []);
      }
    } catch { setError("No se pudo conectar con el servidor. Inténtalo de nuevo."); }
    finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, []);

  async function auth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setBusy(true);
    const data = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const response = await fetch(`/api/auth/${mode === "login" ? "login" : "register"}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data) });
      const result = await response.json();
      if (!response.ok) { setError(result.error || "No se pudo completar la solicitud."); return; }
      setUser(result.user); const taskResponse = await fetch("/api/tasks"); if (taskResponse.ok) setTasks((await taskResponse.json()).tasks || []);
    } catch { setError("No se pudo conectar con el servidor."); }
    finally { setBusy(false); }
  }

  async function addTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    try {
      const response = await fetch("/api/tasks", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data) });
      const result = await response.json();
      if (!response.ok) { setError(result.error || "No se pudo crear la tarea."); return; }
      setTasks(current => [result.task, ...current]); form.reset(); setShowComposer(false);
    } catch { setError("No se pudo crear la tarea."); }
  }

  async function toggleTask(task: Task) {
    const response = await fetch(`/api/tasks/${task.id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ completed: !task.completed }) });
    if (response.ok) { const result = await response.json(); setTasks(current => current.map(item => item.id === task.id ? result.task : item)); }
    else setError("No se pudo actualizar la tarea.");
  }
  async function deleteTask(task: Task) {
    const response = await fetch(`/api/tasks/${task.id}`, { method: "DELETE" });
    if (response.ok) setTasks(current => current.filter(item => item.id !== task.id)); else setError("No se pudo eliminar la tarea.");
  }
  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const text = chatInput.trim(); if (!text || chatBusy) return;
    setMessages(current => [...current, { role: "user", text }]); setChatInput(""); setChatError(""); setChatBusy(true);
    try {
      const response = await fetch("/api/chat", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ message: text }) });
      const result = await response.json();
      if (!response.ok) { setChatError(result.error || "El asistente no está disponible en este momento."); return; }
      setMessages(current => [...current, { role: "assistant", text: result.reply }]);
      const taskResponse = await fetch("/api/tasks"); if (taskResponse.ok) setTasks((await taskResponse.json()).tasks || []);
    } catch { setChatError("No se pudo conectar con el asistente."); }
    finally { setChatBusy(false); }
  }
  async function subscribe() {
    setError(""); const response = await fetch("/api/billing/checkout", { method: "POST" }); const result = await response.json();
    if (result.url) window.location.href = result.url; else setError(result.error || "El plan todavía no está configurado.");
  }
  async function logout() { await fetch("/api/auth/me", { method: "DELETE" }); setUser(null); setTasks([]); }

  const completed = tasks.filter(task => task.completed).length;
  const pending = tasks.length - completed;
  const progress = tasks.length ? Math.round((completed / tasks.length) * 100) : 0;
  const visibleTasks = useMemo(() => tasks.filter(task => (filter === "all" || (filter === "pending" ? !task.completed : task.completed)) && `${task.title} ${task.description || ""}`.toLowerCase().includes(query.toLowerCase())), [tasks, filter, query]);
  const firstName = user?.name?.trim().split(/\s+/)[0] || "ahí";
  const dateLabel = new Intl.DateTimeFormat("es", { weekday: "long", day: "numeric", month: "long" }).format(new Date());

  if (loading) return <main className="loading-screen"><div className="loading-mark">✳</div><span>Preparando tu espacio...</span></main>;

  if (!user) return <main className="auth-page">
    <div className="auth-visual"><a className="brand auth-brand" href="#"><span className="brand-mark">✳</span> taskflow<span className="brand-ai">AI</span></a><div className="auth-art"><div className="art-orbit orbit-one"/><div className="art-orbit orbit-two"/><div className="art-card"><div className="art-card-top"><span className="art-dot"/> Tu semana, en foco <span className="art-menu">···</span></div><div className="art-big-number">12<span> tareas</span></div><div className="art-progress"><i/></div><div className="art-row"><span className="art-check">✓</span> Preparar propuesta <b>Hecha</b></div><div className="art-row"><span className="art-check empty"/> Revisar objetivos <b>Hoy</b></div><div className="art-row"><span className="art-check empty purple"/> Planificar la semana <b>Mañana</b></div><div className="art-ai"><span className="mini-spark">✦</span><span>Buen ritmo. Te quedan 3 tareas importantes.</span></div></div><div className="floating-note"><span>✦</span> Un paso a la vez.</div></div><div className="auth-visual-copy"><p>MENOS RUIDO. MÁS AVANCE.</p><h2>Tu trabajo, con<br/>un plan más claro.</h2><span>Organiza tus tareas y deja que la IA te ayude a avanzar.</span></div><div className="auth-foot">© 2025 TaskFlow AI</div></div>
    <section className="auth-panel"><div className="auth-mobile-brand"><span className="brand-mark">✳</span> taskflow<span className="brand-ai">AI</span></div><div className="auth-form-wrap"><div className="auth-welcome"><span className="auth-kicker">TU ESPACIO DE TRABAJO</span><h1>{mode === "login" ? "Qué bueno verte." : "Empieza con claridad."}</h1><p>{mode === "login" ? "Inicia sesión y vuelve a lo que importa." : "Crea tu cuenta y organiza tus ideas."}</p></div><form className="auth-form" onSubmit={auth}>{mode === "register" && <label>Nombre completo<input name="name" placeholder="Tu nombre" autoComplete="name" required maxLength={100}/></label>}<label>Correo electrónico<input name="email" type="email" placeholder="nombre@correo.com" autoComplete="email" required/></label><label>Contraseña<input name="password" type="password" placeholder="Mínimo 8 caracteres" autoComplete={mode === "login" ? "current-password" : "new-password"} required minLength={8}/></label>{error && <div className="form-error" role="alert">{error}</div>}<button className="primary-button auth-submit" disabled={busy}>{busy ? "Un momento…" : mode === "login" ? "Iniciar sesión" : "Crear cuenta"}<span>→</span></button></form><p className="auth-switch">{mode === "login" ? "¿Aún no tienes cuenta?" : "¿Ya tienes una cuenta?"}<button onClick={() => { setError(""); setMode(mode === "login" ? "register" : "login"); }}>{mode === "login" ? "Regístrate" : "Inicia sesión"}</button></p><div className="auth-security"><span>◇</span> Tus tareas son privadas y solo tú puedes verlas.</div></div><div className="auth-panel-foot">Hecho para ayudarte a hacer que las cosas pasen.</div></section>
  </main>;

  return <main className="app-shell">
    <aside className="sidebar"><a className="brand" href="#inicio" onClick={() => setActiveNav("Inicio")}><span className="brand-mark">✳</span> taskflow<span className="brand-ai">AI</span></a><div className="workspace-label">ESPACIO DE TRABAJO</div><nav className="side-nav"><button className={`nav-item ${activeNav === "Inicio" ? "active" : ""}`} onClick={() => { setActiveNav("Inicio"); window.scrollTo({ top: 0, behavior: "smooth" }); }}><Icon name="grid"/>Inicio</button><button className={`nav-item ${activeNav === "Mis tareas" ? "active" : ""}`} onClick={() => { setActiveNav("Mis tareas"); document.getElementById("tasks")?.scrollIntoView({ behavior: "smooth" }); }}><Icon name="check"/>Mis tareas<span className="nav-count">{pending}</span></button><button className={`nav-item ${activeNav === "Asistente IA" ? "active" : ""}`} onClick={() => { setActiveNav("Asistente IA"); document.getElementById("assistant")?.scrollIntoView({ behavior: "smooth" }); }}><Icon name="spark"/>Asistente IA<span className="nav-new">AI</span></button></nav><div className="sidebar-spacer"/><div className="sidebar-tip"><div className="tip-icon"><Icon name="target" size={17}/></div><strong>Un buen día empieza<br/>con una prioridad.</strong><p>Elige tu siguiente paso y empieza por ahí.</p><button onClick={() => { setShowComposer(true); document.getElementById("tasks")?.scrollIntoView({ behavior: "smooth" }); }}>+ Nueva tarea</button><div className="tip-decoration">✳</div></div><button className="user-menu" onClick={logout}><span className="avatar">{user.name.slice(0, 1).toUpperCase()}</span><span className="user-meta"><b>{user.name}</b><small>{user.email}</small></span><Icon name="logout" size={16}/></button><div className="sidebar-version">TASKFLOW AI <span>·</span> TU ESPACIO PERSONAL</div></aside>
    <section className="main-area"><header className="topbar"><div className="breadcrumb"><span>Mi espacio</span><span className="crumb-slash">/</span><b>{activeNav}</b></div><div className="topbar-right"><span className="today-date"><Icon name="calendar" size={15}/>{dateLabel}</span><button className="icon-button notification" aria-label="Notificaciones"><Icon name="bell" size={18}/><i/></button><span className="top-avatar">{user.name.slice(0, 1).toUpperCase()}</span></div></header>
      <div className="dashboard-content"><div className="welcome-row"><div><div className="eyebrow"><span className="live-dot"/> TU ESPACIO, A TU RITMO</div><h1>Buenos días, {firstName}<span className="wave">✳</span></h1><p>Un poco de claridad puede cambiar todo tu día.</p></div><button className="primary-button add-top" onClick={() => setShowComposer(true)}><Icon name="plus" size={17}/> Nueva tarea</button></div>
        {error && <div className="global-error" role="alert">{error}<button onClick={() => setError("")} aria-label="Cerrar"><Icon name="close" size={15}/></button></div>}
        <section className="overview-grid"><article className="overview-card focus-card"><div className="card-label">TU PROGRESO <span className="label-icon"><Icon name="target" size={15}/></span></div><div className="progress-layout"><div><div className="big-stat">{progress}<span>%</span></div><p>{tasks.length ? "del trabajo completado" : "tu espacio está listo"}</p></div><div className="progress-ring" style={{ "--progress": `${progress}%` } as React.CSSProperties}><div><b>{completed}</b><span>de {tasks.length}</span></div></div></div><div className="progress-caption"><span><i className="legend-dot done-dot"/>Completadas <b>{completed}</b></span><span><i className="legend-dot todo-dot"/>Pendientes <b>{pending}</b></span></div></article><article className="overview-card stat-card"><div className="stat-icon lavender"><Icon name="check" size={18}/></div><span className="stat-caption">COMPLETADAS</span><div className="stat-number">{completed}<span> tareas</span></div><div className="stat-foot">{completed ? "Buen trabajo, sigue así" : "Cada paso cuenta"}<span>↗</span></div></article><article className="overview-card stat-card"><div className="stat-icon peach"><Icon name="clock" size={18}/></div><span className="stat-caption">POR HACER</span><div className="stat-number">{pending}<span> tareas</span></div><div className="stat-foot">{pending ? "A tu propio ritmo" : "Todo al día, genial"}<span>✦</span></div></article></section>
        <div className="content-grid"><section className="tasks-panel" id="tasks"><div className="panel-heading"><div><div className="section-overline">TU LISTA DE TRABAJO</div><h2>Mis tareas <span className="task-total">{tasks.length}</span></h2></div><button className="text-action" onClick={() => setShowComposer(!showComposer)}>{showComposer ? "Cerrar" : <><Icon name="plus" size={16}/> Añadir tarea</>}</button></div>
          {showComposer && <form className="task-composer" onSubmit={addTask}><div className="composer-top"><span className="composer-icon"><Icon name="check" size={17}/></span><input name="title" placeholder="¿Qué necesitas hacer?" autoFocus required maxLength={160} aria-label="Título de la tarea"/></div><div className="composer-bottom"><input name="description" placeholder="Añade una nota o detalle (opcional)" maxLength={2000} aria-label="Descripción"/><button className="primary-button composer-submit" type="submit"><Icon name="plus" size={15}/> Crear tarea</button></div></form>}
          <div className="task-toolbar"><div className="filter-tabs"><button className={filter === "all" ? "selected" : ""} onClick={() => setFilter("all")}>Todas <span>{tasks.length}</span></button><button className={filter === "pending" ? "selected" : ""} onClick={() => setFilter("pending")}>Pendientes <span>{pending}</span></button><button className={filter === "completed" ? "selected" : ""} onClick={() => setFilter("completed")}>Hechas <span>{completed}</span></button></div><label className="task-search"><Icon name="search" size={15}/><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Buscar" aria-label="Buscar tareas"/></label></div>
          <div className="task-list">{visibleTasks.length ? visibleTasks.map((task, index) => <article className={`task-row ${task.completed ? "is-complete" : ""}`} key={task.id}><button className={`task-checkbox ${task.completed ? "checked" : ""}`} onClick={() => void toggleTask(task)} aria-label={task.completed ? "Marcar pendiente" : "Marcar completada"}>{task.completed && <Icon name="check" size={14}/>}</button><div className="task-copy"><h3>{task.title}</h3>{task.description && <p>{task.description}</p>}<span className="task-date"><Icon name="calendar" size={13}/>{task.createdAt ? new Intl.DateTimeFormat("es", { day: "numeric", month: "short" }).format(new Date(task.createdAt)) : "Añadida recientemente"}</span></div><span className={`task-status ${task.completed ? "status-done" : index === 0 ? "status-today" : "status-pending"}`}>{task.completed ? "Completada" : index === 0 ? "En curso" : "Pendiente"}</span><button className="delete-task" onClick={() => void deleteTask(task)} aria-label={`Eliminar ${task.title}`} title="Eliminar tarea"><Icon name="trash" size={16}/></button></article>) : <div className="empty-state"><span className="empty-illustration">✳</span><b>{query ? "No encontramos coincidencias" : filter === "completed" ? "Aún no hay tareas completadas" : filter === "pending" ? "No tienes tareas pendientes" : "Un espacio listo para tus ideas"}</b><p>{query ? "Prueba con otra búsqueda." : "Añade una tarea y convierte tus planes en progreso."}</p>{!query && filter !== "completed" && <button className="empty-add" onClick={() => setShowComposer(true)}><Icon name="plus" size={15}/> Crear mi primera tarea</button>}</div>}</div><div className="tasks-footer"><span><span className="footer-pulse"/>Tus tareas se guardan de forma privada</span><span>{completed} de {tasks.length} completadas</span></div></section>
          <aside className="assistant-panel" id="assistant"><div className="assistant-heading"><div className="assistant-avatar"><Icon name="spark" size={20}/><span/></div><div><h2>Tu copiloto</h2><span><i className="online-dot"/> IA lista para ayudar</span></div><button className="assistant-more" aria-label="Opciones">···</button></div><div className="assistant-intro"><span className="intro-spark">✦</span><h3>Hola, {firstName}.</h3><p>¿En qué puedo ayudarte hoy?</p></div><div className="suggestion-chips"><button onClick={() => setChatInput("¿Qué tareas tengo pendientes?")}>Ver mis pendientes <span>↗</span></button><button onClick={() => setChatInput("Ayúdame a priorizar mis tareas")}>Ayúdame a priorizar <span>✦</span></button></div><div className="chat-messages" aria-live="polite">{messages.map((message, index) => <div className={`chat-message ${message.role}`} key={index}>{message.role === "assistant" && <span className="chat-mini-avatar">✦</span>}<p>{message.text}</p></div>)}{chatBusy && <div className="chat-message assistant"><span className="chat-mini-avatar">✦</span><p className="typing"><i/><i/><i/></p></div>}</div>{chatError && <p className="chat-error">{chatError}</p>}<form className="chat-form" onSubmit={sendMessage}><input value={chatInput} onChange={event => setChatInput(event.target.value)} placeholder="Escribe lo que necesitas…" maxLength={2000} aria-label="Mensaje para el asistente"/><button disabled={chatBusy || !chatInput.trim()} aria-label="Enviar mensaje"><Icon name="send" size={17}/></button></form><div className="ai-disclaimer"><Icon name="spark" size={13}/> La IA puede equivocarse. Revisa antes de actuar.</div></aside></div>
        <footer className="dashboard-footer"><span>Un paso a la vez. Vas por buen camino. <b>✳</b></span><button onClick={() => void subscribe()}>Explorar plan <Icon name="arrow" size={14}/></button></footer>
      </div>
    </section>
  </main>;
}
