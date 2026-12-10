import { NextResponse } from "next/server";
import { clearSession, currentUser } from "@/lib/auth";
export async function GET() { const user = await currentUser(); return user ? NextResponse.json({ user }) : NextResponse.json({ user: null }, { status: 401 }); }
export async function DELETE() { await clearSession(); return NextResponse.json({ ok: true }); }
