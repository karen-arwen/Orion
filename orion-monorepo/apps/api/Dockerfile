# ── NEXUS / ORION API — imagem de produção (Railway) ─────────────────
# Roda o TypeScript direto com tsx (igual ao dev). Prisma 7: a URL do
# banco vem de apps/api/prisma.config.ts, por isso o CLI roda de lá.
# Build a partir da RAIZ do monorepo:  docker build -f apps/api/Dockerfile .
# ──────────────────────────────────────────────────────────────────────

FROM node:22-alpine
WORKDIR /app

# openssl: exigido pelo Prisma no Alpine
RUN apk add --no-cache openssl

COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY packages/types/package.json packages/types/
RUN npm ci --workspace=@orion/api --workspace=@orion/types --include-workspace-root

COPY packages/types packages/types
COPY apps/api apps/api
RUN cd apps/api && npx prisma generate

ENV NODE_ENV=production
RUN chown -R node:node /app
USER node

EXPOSE 3001

# aplica migrations pendentes e sobe a API (Railway injeta PORT)
CMD ["sh", "-c", "cd apps/api && npx prisma migrate deploy && cd /app && npx tsx apps/api/src/server.ts"]
