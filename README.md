# Notely

Notion-style notes with AI built in: rich text editing, voice notes transcribed by Whisper, semantic search over your notes, and answers to questions that cite the notes they came from. Installable as a PWA with offline editing.

**Live:** [notely.joypinness.com](https://notely.joypinness.com)

![Notely](public/screenshot-wide.png)

## Features

- Rich text editor (Plate) with slash commands, tables, callouts, toggles and drag and drop
- AI completion, summarization and writing assist (Vercel AI SDK, OpenAI), with per-user quotas
- Voice notes: recorded in the browser, stored in Cloudflare R2, transcribed with Whisper
- Semantic search: `text-embedding-3-small` vectors in Postgres (pgvector), falling back to keyword search
- Ask your notes: answers grounded in your most relevant notes, cited as [1], [2]
- Folders, tags, trash, bulk actions, export, print and public share links
- PWA: installable, offline page, background sync for offline edits, Web Share Target
- Reminders with push notifications (Web Push, VAPID) and scheduled cron jobs

## Stack

Next.js (App Router) · TypeScript · Prisma · Postgres (Neon in production, Docker locally) · pgvector · Clerk · OpenAI · Cloudflare R2 · Tailwind · Radix UI · Vitest · Vercel

## Architecture

- `src/app/(dashboard)`: notes, ask and settings pages
- `src/app/api`: route handlers for notes, folders, tags, uploads, AI (`ai/complete`, `ai/summarize`, `ai/search`, `ai/ask`, `ai/transcribe`), push, reminders and the Clerk webhook
- `src/lib/embeddings.ts`: embedding upserts and cosine ranking in SQL
- `public/sw.js`: service worker for offline support and background sync
- Migrations in `prisma/migrations` run on Vercel after a successful build

## Getting Started

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` and fill in your credentials:

```bash
cp .env.example .env
```

**Required services:**
- **Clerk** (authentication): Get keys from [dashboard.clerk.com](https://dashboard.clerk.com)
- **Postgres** (database): locally, the Docker container from `compose.yaml` (see step 3). Deployed environments use Neon; their connection strings are never pulled to your machine
- **OpenAI** (AI features): Get API key from [platform.openai.com](https://platform.openai.com)
- **Cloudflare R2** (voice notes): private `notely-audio` bucket. Create an R2 API token with Object Read & Write on it and set the `R2_*` variables (see `.env.example`)
- **VAPID keys** (push notifications): Generate with:
  ```bash
  npx web-push generate-vapid-keys
  ```

### 3. Setup Database

Start the local Postgres (port 5433, data kept in the `notely-db` Docker volume) and apply the migrations:

```bash
docker compose up -d --wait
npx prisma migrate deploy
```

The database URLs go in `.env` (copied from `.env.example`), not `.env.local`, because the Prisma CLI only reads `.env`. `vercel env pull` writes `.env.local` and does not include any database URL: the Development environment on Vercel has none, so local work can never reach Neon.

To change the schema, edit `prisma/schema.prisma` and run `npx prisma migrate dev --name <change>` against the local database. Commit the generated folder in `prisma/migrations`. `0_init` is the baseline that matches the schema the production database was created with.

To start over with an empty local database: `docker compose down -v && docker compose up -d --wait && npx prisma migrate deploy`.

On Vercel, committed migrations apply automatically. The build command in `vercel.json` runs `prisma migrate deploy` after `next build` succeeds, and Prisma connects through `DATABASE_URL_UNPOOLED` (`directUrl` in the schema). A failed build never migrates, and a failed migration fails the deployment.

- **Production** (`main`) migrates the main Neon branch.
- **Preview** deployments all share one long-lived Neon branch, `preview`. Its `DATABASE_URL` and `DATABASE_URL_UNPOOLED` are set by hand as Preview-only variables; the Neon integration is connected to Production only. Preview migrations never touch production data.

To refresh the preview branch with a copy of production's current schema and data:

```bash
neonctl branches reset preview --parent --project-id square-fog-51482525
```

### 4. Run Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.
