# CS CareerPrep

**CAT304 Group 35 — School of Computer Sciences, Universiti Sains Malaysia (USM)**  
Academic Session 2026/2027 | Supervisor: Assoc. Prof. Dr. Wong Li Pei

CS CareerPrep is a centralized, student-controlled web platform for discovering Computer Science opportunities, tracking personal deadlines, exploring post-graduation career roadmaps, browsing curated learning resources and open-source projects, and consulting an AI Career Assistant.

---

## 1. Problem Statements

1. **Fragmented Opportunities & Deadline Management:** Internships, hackathons, CTFs, conferences, and certifications are scattered across portals and social media, causing students to miss registration deadlines.
2. **Unclear Post-Graduation Career Pathways:** Students often struggle to map specific courses, certifications, and projects to target roles (Software Engineering, Data Analytics, Cybersecurity, Cloud Computing, Front-End Development, AI).
3. **Limited Immediate Career Guidance:** Academic advisors cannot answer routine, interest-specific career exploration questions on demand.
4. **Scattered Tech News, Beginner OSS & Governance:** Beginner-friendly open-source projects and curated AI/CS updates are hard to find without a moderated, administrator-curated platform.

## 2. Project Objectives

1. **Opportunity Discovery & Personal Tracker:** Searchable, filterable directory with countdown badges and student-declared participation statuses (`Saved`, `Exploring`, `Planning to apply`, `Registered`, `Completed`, `Not interested`).
2. **Career Pathways & Learning Hub:** 6 structured roadmaps with trackable stages linked to curated courses, certifications, bootcamps, and YouTube tutorials.
3. **Personal Interest Profile & AI Career Assistant:** Two-step account onboarding capturing interests and target career to personalize listings, roadmaps, and AI responses via a secure Node.js backend with official-source disclaimers.
4. **Tech News, Open Source & Admin CMS:** Curated AI/CS news and Good First Issue repositories managed via a role-based Admin dashboard with publication lifecycle (`draft`, `published`, `archived`), immutable `auditLogs`, and summary analytics.

**SDG Alignment:** SDG 4 (Quality Education — Targets 4.3, 4.4) and SDG 8 (Decent Work and Economic Growth).

---

## 3. Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | React 19, Vite 7, React Router 7, Tailwind CSS v4 (Compiler Daylight neo-brutalist design tokens), `lucide-react`, `react-hook-form`, `zod` |
| **Database & Auth** | Firebase Authentication (Email/Password + Google) & **Cloud Firestore** (NoSQL document store) secured by `firestore.rules` |
| **Serverless Backend (Spark / \$0)** | Vercel Serverless Functions (`api/aiCareerChat.js`, `api/parseEventFlyerOrCaption.js`, `api/scrapePublicEvents.js`) using Node.js, Firestore REST, Firebase ID token verification, and Gemini REST API |
| **Cloud Functions (Optional Blaze)** | `functions/` — TypeScript `onCall` functions (`aiCareerChat`, `parseEventFlyerOrCaption`, `scrapePublicEvents`, `youtubeResourceSearch`, `syncYouTubeResources`, `syncNewsAndOss`, `seedCareerPaths`, `seedCertificationGuides`, `setAdminRole`) |
| **Testing & Quality** | Vitest, React Testing Library, Node test runner, Playwright, ESLint, Stylelint, HTMLHint, TypeScript (`tsc --noEmit`) |

> **Database pivot note:** The initial proposal referenced a relational database. The implemented prototype uses **Cloud Firestore** to provide real-time `onSnapshot` tracker synchronization, unified Firebase Auth security rules, and zero-ops serverless deployment.

---

## 4. Folder Structure

```text
CAT304-G35-Project/
├── api/                         # Vercel serverless Node.js endpoints + tests
│   ├── _ingest.js               # Shared auth, validation, dedup, robots & Firestore REST helpers
│   ├── aiCareerChat.js
│   ├── parseEventFlyerOrCaption.js
│   ├── scrapePublicEvents.js
│   └── *.test.js
├── apps/web/                    # React + Vite web application
│   ├── index.html
│   ├── public/                  # Static pages, manifest, favicon, style guide
│   └── src/
│       ├── components/          # Shared UI primitives, Layout, Header, Footer, ErrorBoundary
│       ├── contexts/            # AppContext (Auth + custom claim role + toast notifications)
│       ├── features/            # Domain modules (opportunities, ai-assistant, news-oss, admin)
│       ├── lib/                 # Firebase services, schemas, countdown, dates, personalize.ts
│       ├── pages/               # Home, Auth, Profile, Tracker, Pathways, Learning, News, Admin
│       ├── styles/              # Compiler Daylight theme, base, layout, animations CSS
│       └── types/schema.ts      # Single source of truth for Firestore types & enums
├── functions/                   # Firebase Cloud Functions (TypeScript, Blaze plan)
│   └── src/                     # AI, scrapers, flyer parser, YouTube search, audit helpers
├── scripts/                     # Local Admin SDK seed & setAdminRole scripts
│   ├── seed/                    # opportunities, careerPaths, learningResources, newsAndOss JSON + seed.ts
│   └── setAdminRole.ts
├── tests/rules/                 # Firestore Security Rules unit tests
├── firebase.json                # Hosting, CSP headers, emulator & rules config
├── firestore.rules              # Deny-by-default role & ownership security rules
├── firestore.indexes.json       # Composite indexes for filtered queries
└── .gitignore                   # Single root gitignore (secrets, .env*, build outputs)
```

---

## 5. Run Locally

```powershell
cd apps\web
npm install
npm run dev
```

### Understanding `VITE_USE_PLACEHOLDERS`
- **`VITE_USE_PLACEHOLDERS=false`** → Forces the app to use **live Firebase** (Auth, Cloud Firestore, real tracker sync, real admin moderation).
- **`VITE_USE_PLACEHOLDERS=true`** → Forces **offline demo/mock data** (used by tests and UI previews).
- **Unset:** Uses mock data in local dev (`npm run dev`), and automatically switches to live Firebase in production builds (`npm run build`) when Firebase env vars are present.

---

## 6. Environment Variables

### Web client (`apps/web/.env.local`)
- `VITE_USE_PLACEHOLDERS` (`true` or `false`)
- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`
- `VITE_CHAT_API_URL` *(optional — Vercel endpoint e.g. `https://your-app.vercel.app/api/aiCareerChat`; if omitted, calls Firebase Cloud Function `aiCareerChat`)*

### Vercel Serverless endpoints (`api/`)
- `GEMINI_API_KEY` — Gemini API key (**server-side only**, required by `aiCareerChat.js` and `parseEventFlyerOrCaption.js`)
- `FIREBASE_PROJECT_ID` — Firebase project ID (import endpoints fall back to `VITE_FIREBASE_PROJECT_ID`)
- `FIREBASE_WEB_API_KEY` — Firebase Web API key for ID token verification (import endpoints fall back to `VITE_FIREBASE_API_KEY`)
- `ALLOWED_ORIGINS` — Comma-separated allowed origins (same-host Vercel requests are allowed automatically; wildcard `*` disabled in prod)
- `REQUIRE_AUTH` — Set to `true` in production to reject unauthenticated AI chat requests (`401`)
- `GEMINI_MODEL` — Optional model override

### Firebase Cloud Functions (`functions/`)
- Secrets via `firebase functions:secrets:set`: `GEMINI_API_KEY`, `YOUTUBE_API_KEY`

> Never commit `.env*` files or `serviceAccountKey.json`. Both are excluded by the root `.gitignore`.

---

## 7. Key Routes & Access Control

| Route | Access | Purpose |
|---|---|---|
| `/` | Public | Hero search, closing-soon deadlines, bento summary |
| `/sign-in`, `/create-account` | Public | 2-step onboarding: Account (+ confirm password) → Interests & target career |
| `/opportunities`, `/opportunities/:id` | Public | Search, facet filters, "Recommended for you" sorting, detail view |
| `/pathways`, `/pathways/:slug`, `/learning` | Public (progress saved when signed in) | 6 career roadmaps (target sorted first) & curated learning hub |
| `/news` | Public | Curated AI/CS news & beginner open-source repositories |
| `/assistant` | Public / Signed in | Grounded AI Career Assistant + floating widget |
| `/tracker` | Signed in | Personal board/list tracker (`Saved` → `Completed`), notes & reminders |
| `/profile` | Signed in | Edit full name, interest tags, and target career |
| `/submit-opportunity`, `/admin/*` | **Admin only** (Auth custom claim `role: 'admin'`) | Admin-curated drafts, review queue, content lifecycle, import, YouTube, analytics, audit log |

---

## 8. Validation & Testing

```powershell
# Frontend checks
npm --prefix apps/web run typecheck
npm --prefix apps/web run lint
npm --prefix apps/web run test
npm --prefix apps/web run build

# Cloud Functions checks
npm --prefix functions run lint
npm --prefix functions run test

# Vercel serverless endpoint tests
node --test api/aiCareerChat.test.js api/parseEventFlyerOrCaption.test.js api/scrapePublicEvents.test.js
```
