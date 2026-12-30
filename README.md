# AutoTech ResQ — Growth OS

Unified acquisition, CRM, AI agent, campaign, unified inbox, and workflow automation platform built with React, TypeScript, Vite, Tailwind CSS v4, Express, Firebase (Auth + Firestore), and Gemini Interactions API.

## Architecture & Open-Source Components Integrated

Rather than deploying separate dashboards, AutoTech ResQ Growth OS unifies patterns and libraries inside one frontend, one auth system, and one Firestore database:

- **CRM Tables**: Strongly-typed sortable React CRM table (inspired by Twenty CRM patterns)
- **Visual Workflows**: `@xyflow/react` (React Flow, inspired by n8n node workflows)
- **Analytics Charts**: `recharts` (real metrics computed strictly from Firestore)
- **AI Agents & Grounding**: `@google/genai` (server-side Interactions API with function calling, Google Search & Maps grounding)
- **Database & Auth**: `firebase` JS SDK + `firebase-admin` (ID token verification only)
- **Backend API**: `express` + `zod` + `cors` (`server.ts`)
- **Import / Export**: `read-excel-file` + `write-excel-file` + CSV/JSON

Note on external repositories: Standalone platforms (`Twenty CRM`, `Chatwoot`, `n8n`, `Langflow`, `Flowise`, `Mastra`, `OpenRefine`, `Crawlee`, `Firecrawl`, `EspoCRM`) require their own databases/servers and are **not** embedded as separate apps. Unofficial WhatsApp automation (`WPPConnect`) is intentionally excluded in favor of Meta's official **WhatsApp Business Cloud API**.

## Local Setup

```bash
npm install
cp .env.example .env
# Populate server-side environment variables in .env
npm run dev
```

The app runs on `http://0.0.0.0:3000`.

## Firebase Setup

Configured for Firebase project `gen-lang-client-0054450689` (`firebase-applet-config.json`):
- **Google Sign-In** works out of the box.
- To enable **Email/Password signup & login**, enable **Email/Password** in Firebase Console → Authentication → Sign-in method.
- Deploy updated rules with `firebase deploy --only firestore:rules` (rules are audited with `@firebase/eslint-plugin-security-rules`).

## Vercel Deployment

`vercel.json` is preconfigured for the Vite frontend:
1. Deploy the Express backend (`server.ts`) to Render, Cloud Run, or Railway with `npm run start` and set your environment variables from `.env.example`.
2. Once your backend is live, add `{ "source": "/api/(.*)", "destination": "https://YOUR-BACKEND-HOST/api/$1" }` above the SPA rewrite in `vercel.json` (and set `ALLOWED_ORIGINS` on your backend to your Vercel URL).
3. Import this repository into Vercel and deploy (`npm run build`, output directory `dist`).
4. Add your Vercel domain to Firebase Console → Authentication → Authorized domains.

## Required External Credentials (Server-Side Only)

See `.env.example`:
- `GEMINI_API_KEY`: Enables AI Command Centre, specialized AI agents, and Search/Maps grounding.
- `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET`: Official Meta WhatsApp Cloud API messaging & webhook verification.
- `GOOGLE_PLACES_API_KEY`: Optional direct Google Places API (New) search.
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN`: Optional Gmail API integration.
- `N8N_WEBHOOK_URL`: Optional external n8n background workflow worker.

## Verification

```bash
npm run lint
npm run build
npx eslint firestore.rules
node --test tests/workspace.test.mjs
```
