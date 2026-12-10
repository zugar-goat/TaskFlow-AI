import { prisma } from "@/lib/prisma";
import bcrypt from "bcryptjs";
async function main() {
  const email = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password || password.length < 12) throw new Error("Define ADMIN_EMAIL y ADMIN_PASSWORD (mínimo 12 caracteres) en el entorno para crear administrador.");
  await prisma.user.upsert({ where: { email }, update: { role: "ADMIN" }, create: { email, name: "Administrador", passwordHash: await bcrypt.hash(password, 12), role: "ADMIN" } });
}
main().finally(() => prisma.$disconnect());
