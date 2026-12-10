import { MongoClient } from "mongodb";

const uri = process.env.MONGODB_URI;
if (!uri) throw new Error("MONGODB_URI is required");
const globalForMongo = globalThis as unknown as { mongo?: MongoClient; mongoPromise?: Promise<MongoClient> };
const client = globalForMongo.mongo ?? new MongoClient(uri);
if (process.env.NODE_ENV !== "production") globalForMongo.mongo = client;
export const mongoClient = globalForMongo.mongoPromise ?? client.connect();
if (process.env.NODE_ENV !== "production") globalForMongo.mongoPromise = mongoClient;
export async function contextDb() {
  const connected = await mongoClient;
  return connected.db(process.env.MONGODB_DATABASE || "taskflow_context");
}
