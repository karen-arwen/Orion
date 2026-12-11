import "dotenv/config";
import { defineConfig } from "prisma/config";

/**
 * Config do Prisma 7 — a URL do banco saiu do schema e vem daqui.
 * Em build (prisma generate) a variável pode não existir, então há fallback.
 */
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations", seed: "tsx prisma/seed.ts" },
  datasource: { url: process.env.DATABASE_URL ?? "postgresql://build:build@localhost:5432/build" },
});
