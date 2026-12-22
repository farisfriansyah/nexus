import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "@/generated/prisma/client";
import { databaseConnectionUrl } from "./db-config";

// Gunakan kembali client dan pool pada hot reload agar tidak membuat pool untuk setiap modul.
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export function getDb(): PrismaClient {
  if (!globalForPrisma.prisma) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) throw new Error("DATABASE_URL belum diatur");
    globalForPrisma.prisma = new PrismaClient({ adapter: new PrismaMariaDb(databaseConnectionUrl(connectionString)) });
  }
  return globalForPrisma.prisma;
}
