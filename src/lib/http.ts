import { NextResponse } from "next/server";
export function jsonError(message: string, status = 400) { return NextResponse.json({ error: message }, { status }); }
export function isJson(req: Request) { return req.headers.get("content-type")?.includes("application/json") ?? false; }
