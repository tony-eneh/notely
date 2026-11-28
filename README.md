This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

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
- **Neon** (database): Postgres connected to the Vercel project through the Neon integration. `vercel env pull` gives you `DATABASE_URL` and `DATABASE_URL_UNPOOLED`
- **OpenAI** (AI features): Get API key from [platform.openai.com](https://platform.openai.com)
- **Cloudflare R2** (voice notes): private `notely-audio` bucket. Create an R2 API token with Object Read & Write on it and set the `R2_*` variables (see `.env.example`)
- **VAPID keys** (push notifications): Generate with:
  ```bash
  npx web-push generate-vapid-keys
  ```

### 3. Setup Database

```bash
npx prisma generate
npx prisma migrate dev
```

Migrations live in `prisma/migrations`. `0_init` is the baseline that matches the schema the production database was created with.

Run `migrate dev` against a local or branch database only, never production: it can reset the database.

On Vercel, committed migrations apply automatically. The build command in `vercel.json` runs `prisma migrate deploy` after `next build` succeeds, and Prisma connects through `DATABASE_URL_UNPOOLED` (`directUrl` in the schema). A failed build never migrates, and a failed migration fails the deployment.

- **Production** (`main`) migrates the main Neon branch.
- **Preview** deployments all share one long-lived Neon branch, `preview`. Its `DATABASE_URL` and `DATABASE_URL_UNPOOLED` are set by hand as Preview-only variables; the Neon integration is connected to Production and Development only. Preview migrations never touch production data.

To refresh the preview branch with a copy of production's current schema and data:

```bash
neonctl branches reset preview --parent --project-id square-fog-51482525
```

### 4. Run Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Features

- 📝 Rich text editing with Plate editor
- 🤖 AI-powered text completion and summarization
- 🎙️ Voice notes with automatic transcription (Whisper)
- 🔍 Semantic search across notes
- 📱 Progressive Web App (installable, offline support)
- 🔔 Push notifications
- 🔗 Web Share Target (receive shared content from other apps)
- 🌐 Background sync for offline edits

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
