# CS CareerPrep

Student-controlled workspace for discovering CS opportunities, tracking deadlines, following career roadmaps, and exploring AI-assisted career guidance.

## Architecture & Mode

- **Frontend (`apps/web/`)**: React + Vite SPA styled with a custom neo-brutalist design system and Tailwind v4 tokens.
- **Database & Auth**: Firebase Auth + Cloud Firestore (NoSQL document database), secured by `firestore.rules`.
- **Content Curation**: Admin-curated only. Students and guests cannot submit events; only admins can add drafts, scrape public events, or import content via the Admin dashboard.
- **Serverless Backends**:
  - `functions/`: Firebase Cloud Functions (admin-only `onCall` functions for `setAdminRole`, `syncYouTubeResources`, `syncNewsAndOss`, `seedCareerPaths`, `seedCertificationGuides`, plus `aiCareerChat`, `parseEventFlyerOrCaption`, `scrapePublicEvents`, and `youtubeResourceSearch`).
  - `api/aiCareerChat.js`: Standalone Vercel serverless function for the AI Career Assistant on the free Firebase Spark plan (also mounted locally at `/api/aiCareerChat` by Vite dev middleware).

## Run locally

```powershell
cd apps\web
npm install
npm run dev
```

When `VITE_USE_PLACEHOLDERS` is unset in local dev, the app runs in demo mode with bundled mock data and opens as a **Guest** — browse every public surface without an account. Student and Admin views require signing in; there is no role switcher in the UI.

In production builds (`npm run build`), if Firebase client environment variables are present and `VITE_USE_PLACEHOLDERS` is unset, placeholder mode is automatically disabled so live Firestore is used.

## Environment variables

### Web client (`apps/web/.env.local` or hosting env)
- `VITE_USE_PLACEHOLDERS` — `true` for offline demo/tests, `false` to force live Firebase.
- `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`
- `VITE_CHAT_API_URL` — optional Vercel endpoint URL (e.g. `https://your-app.vercel.app/api/aiCareerChat`). If omitted, the client calls the authenticated Firebase Cloud Function `aiCareerChat`.

### Vercel AI endpoint (`api/aiCareerChat.js`)
- `GEMINI_API_KEY` — Gemini API key (server-side only).
- `FIREBASE_PROJECT_ID` — Firebase project ID for read-only Firestore grounding.
- `ALLOWED_ORIGINS` — comma-separated list of allowed production origins (required in production; wildcard `*` is disabled in production).
- `GEMINI_MODEL` — optional model override (defaults to `gemini-3.5-flash-lite`).
- `FIREBASE_WEB_API_KEY` — optional Firebase Web API key.

### Firebase Cloud Functions (`functions/`)
- Secrets: `GEMINI_API_KEY`, `YOUTUBE_API_KEY` (via `firebase functions:secrets:set`).
- Optional env var: `GEMINI_MODEL` (defaults to `gemini-3.5-flash-lite`).

## Routes

`/`, `/sign-in`, `/create-account`, `/opportunities`, `/opportunities/:id`, `/tracker`, `/pathways`, `/pathways/:slug`, `/learning`, `/assistant`, `/news`, `/profile`, `/submit-opportunity` *(admin-only)*, and `/admin/{review,content,import,youtube,analytics,audit}`.

## Validation

From `apps/web`:

```powershell
npm run lint
npm run typecheck
npm run test
npm run build
```

From `functions`:

```powershell
npm run lint
npm run test
npm run build
```
