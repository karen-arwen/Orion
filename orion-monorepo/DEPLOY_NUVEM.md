# NEXUS na nuvem: Railway (API + Postgres + Redis) + Vercel (web)

```
celular / PC ──► Vercel (web, HTTPS) ──► Railway: API ──► Postgres + Redis (Railway)
```

Repositório: `github.com/karen-arwen/Orion`, branch `nexus/game-layer`.
**Atenção:** o código fica na subpasta `orion-monorepo/` do repositório.

## Por que não EAS Hosting
O EAS Hosting (usado no PetWatch) serve apps Expo e funções serverless que dormem entre uma
requisição e outra. A API do NEXUS precisa de um processo sempre ligado (cron dos briefs e alertas,
filas BullMQ), de Postgres e de Redis. O "app no celular" aqui é o PWA: abre o site e instala.

## Custo
- Railway Hobby: US$ 5/mês, com US$ 5 de uso incluídos (API + Postgres + Redis de 1 pessoa cabem nisso)
- Vercel Hobby: grátis

---

## Parte 1 · Railway (você faz os passos 1 e 2)
1. Entre em https://railway.com → **Login with GitHub** (use a conta `karen-arwen`).
2. **Account → Plans → Hobby** e cadastre o cartão.
3. **New Project → Deploy from GitHub repo → karen-arwen/Orion**
   - Settings do serviço: **Root Directory** = `orion-monorepo` · **Branch** = `nexus/game-layer`
   - O `railway.json` já define o Dockerfile, o healthcheck (`/health`) e o start (aplica as migrations e sobe a API)
4. No mesmo projeto: **+ New → Database → PostgreSQL** e **+ New → Database → Redis**
5. Serviço da API → **Variables**:
   - `DATABASE_URL` = `${{Postgres.DATABASE_URL}}` (referência, não copie o valor)
   - `REDIS_URL` = `${{Redis.REDIS_URL}}`
   - `NODE_ENV` = `production`
   - `APP_TZ` = `America/Sao_Paulo`
   - `WEB_ORIGIN` e `FRONTEND_URL` = URL do Vercel (parte 2)
   - `API_URL` = URL pública da API (Settings → Networking → **Generate Domain**)
   - chaves do `.env`: `ANTHROPIC_API_KEY`, `CLERK_SECRET_KEY`, `CLERK_PUBLISHABLE_KEY` (mínimo) + as das integrações
   - `*_REDIRECT_URI` de cada integração = `https://<api>/v1/integrations/<provedor>/callback`

## Parte 2 · Vercel
1. https://vercel.com → **Continue with GitHub**
2. **Add New → Project → karen-arwen/Orion**
   - **Root Directory** = `orion-monorepo/apps/web` (o `vercel.json` cuida do build do monorepo)
   - **Production Branch**: Settings → Git → `nexus/game-layer` (ou faça o merge em `main` depois)
3. Environment Variables:
   - `VITE_API_URL` = `https://<api>.up.railway.app`
   - `VITE_CLERK_PUBLISHABLE_KEY` = a mesma `pk_...` do `.env` do web
4. Deploy → copie a URL (`https://<projeto>.vercel.app`) e coloque em `WEB_ORIGIN`/`FRONTEND_URL` no Railway

## Parte 3 · Contas externas (painéis de cada serviço)
- **Clerk** (dashboard → Domains/Allowed origins): adicionar a URL do Vercel. A chave `pk_test` funciona,
  mas mostra o aviso de "development". A instância de produção exige domínio próprio.
- **Google, Microsoft, GitHub, Spotify, Slack, Discord, Atlassian, Linear, Todoist**: em cada console,
  adicionar a nova redirect URI `https://<api>/v1/integrations/<provedor>/callback`
  (as de localhost podem continuar lá para o dev no PC).

## Parte 4 · Levar os dados do PC para a nuvem
Hoje os dados (hábitos, tarefas, memórias, conversas) estão no Postgres do **Docker no seu PC**
(`localhost:5433`). Depois que a API subir no Railway, ela cria as tabelas vazias (migration `0_init`). Aí:
1. No PC, com o Docker ligado e o schema atualizado (o INICIAR.bat já roda o `db push`):
   `docker exec orion_postgres pg_dump -U orion -d orion --data-only --no-owner --exclude-table=_prisma_migrations > nexus-dados.sql`
2. Importar no Postgres do Railway (URL pública em Postgres → Connect):
   `docker exec -i orion_postgres psql "<DATABASE_PUBLIC_URL>" < nexus-dados.sql`
3. Apagar o `nexus-dados.sql` do PC depois (ele contém seus dados pessoais).

Depois disso, o banco que vale é o da nuvem. O PC pode continuar usando o Docker local só para desenvolver.

## Instalar no celular
- Android (Chrome): abrir a URL do Vercel → menu ⋮ → **Instalar app**
- iPhone (Safari): Compartilhar → **Adicionar à Tela de Início**
