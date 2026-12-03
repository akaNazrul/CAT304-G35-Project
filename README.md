# CS CareerPrep

Student-controlled workspace for discovering CS opportunities, tracking deadlines, following career roadmaps, and exploring sample AI guidance.

## Front-end handoff

### Run locally

```powershell
cd apps\web
npm install
npm run dev
```

The app is a front-end-only preview. Choose Guest, Student, or Admin from the **DEV ONLY** role preview in the header to inspect protected screens. No real sign-in, API calls, Firestore access, or secrets are included.

### Placeholder inventory

| File | Function / data | Replacing teammate |
|---|---|---|
| `apps/web/src/lib/placeholders/config.js` | `USE_PLACEHOLDERS` and preview configuration | Team integration |
| `apps/web/src/lib/placeholders/placeholderAuth.js` | `getPreviewRole`, `setPreviewRole`, `isSignedIn`, `isAdmin` | Adam |
| `apps/web/src/lib/placeholders/placeholderActions.js` | `placeholderSignIn` | Adam |
| `apps/web/src/lib/placeholders/placeholderActions.js` | `placeholderAskAssistant` | Adam |
| `apps/web/src/lib/placeholders/placeholderActions.js` | `placeholderSubmitOpportunity` | Haris |
| `apps/web/src/lib/placeholders/placeholderActions.js` | `placeholderAdminAction` | Haris |
| `apps/web/src/lib/placeholders/placeholderActions.js` | `placeholderSaveAction` (tracker and profile preview) | Nazrul |
| `apps/web/src/lib/placeholders/mock/mockData.ts` | `opportunities`, `careerPaths`, `learningResources`, `newsAndOssItems`, `pendingOpportunities` | Respective module owners |

Set `USE_PLACEHOLDERS` to `false` only after connecting the corresponding real data and action modules. Do not put API keys in the web client; secret-backed integrations belong in Cloud Functions.

### Routes

`/`, `/sign-in`, `/create-account`, `/opportunities`, `/opportunities/:id`, `/submit-opportunity`, `/tracker`, `/pathways`, `/pathways/:slug`, `/learning`, `/assistant`, `/news`, `/profile`, and `/admin/{review,content,import,youtube,analytics,audit}`.

All records are fictional and use `Example ...` names and `example.com` links.

### Validation

From `apps/web`, run:

```powershell
npm run lint
npm run typecheck
npm run test
npm run build
npm run test:e2e
npm run language-check
```

Playwright responsive screenshots are written to the repository-level `tests/screenshots/` directory. The supplied PNGs remain the visual comparison references. This workspace is intentionally not initialized as a Git repository; the project owner will create it.
