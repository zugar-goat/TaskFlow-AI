import { ObjectId } from "mongodb";
import { contextDb } from "@/lib/mongo";

export async function recordActivity(userId: string, type: string, detail: string) {
  const db = await contextDb();
  await db.collection("activity").insertOne({ userId, type, detail, createdAt: new Date() });
}
export async function recentActivity(userId: string, limit = 10) {
  const db = await contextDb();
  const rows = await db.collection("activity").find({ userId }).sort({ createdAt: -1 }).limit(limit).toArray();
  return rows.map(({ _id, ...row }) => ({ id: (_id as ObjectId).toString(), ...row, createdAt: row.createdAt.toISOString() }));
}
