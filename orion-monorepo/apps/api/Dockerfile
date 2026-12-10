# ── NEXUS / ORION API — imagem de produção (Railway) ─────────────────
# Roda o TypeScript direto com tsx (igual ao dev). O build com tsc fica
# para quando os erros de tipo antigos forem limpos — ver NEXUS_PLANO.md.
# Build a partir da RAIZ do monorepo:  docker build -f apps/api/Dockerfile .
# ──────────────────────────────────────────────────────────────────────

FROM node:20-alpine
WORKDIR /app

# openssl: exigido pelo Prisma no Alpine
RUN apk add --no-cache openssl

COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY packages/types/package.json packages/types/
RUN npm ci --workspace=@orion/api --workspace=@orion/types --include-workspace-root

COPY packages/types packages/types
COPY apps/api apps/api
RUN npx prisma generate --schema=apps/api/prisma/schema.prisma

ENV NODE_ENV=production
RUN chown -R node:node /app
USER node

EXPOSE 3001

# aplica migrations pendentes e sobe a API (Railway injeta PORT)
CMD ["sh", "-c", "npx prisma migrate deploy --schema=apps/api/prisma/schema.prisma && npx tsx apps/api/src/server.ts"]
