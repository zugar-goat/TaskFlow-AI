import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = { title: "TaskFlow AI", description: "Organiza tus tareas con un asistente inteligente en español." };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="es"><body>{children}</body></html>; }
