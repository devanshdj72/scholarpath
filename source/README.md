# SCHOLARPATH

Offline academic, productivity, international-admissions and scholarship platform, built as an installable Progressive Web App.
One administrator (mentor) and five students use the same app. Each device keeps its own local database, and progress moves between devices only through packages that someone exports and imports by hand.

**Status:** phases 1–9 are implemented. 31 single-device and 9 cross-device automated acceptance checks pass (see *Testing*).

---

## 1. Architecture

```
┌──────────────────────── Browser / installed PWA (one per device) ────────────────────────┐
│  React UI  (pages/, ui/)                                                                 │
│     │  route guards (app/App.tsx: /a/* admin, /s/* student)                              │
│     ▼                                                                                    │
│  Data-access layer  lib/repo.ts   ← permission checks on every read/write                │
│     │   • a student sees only own rows + global reference rows                           │
│     │   • mentor-created / mandatory / locked rows: student may update progress only      │
│     ▼                                                                                    │
│  IndexedDB (lib/db.ts, 35 stores, versioned migrations)                                  │
│  Web Crypto (lib/crypto.ts): PBKDF2-SHA256 600k · AES-256-GCM per-user data key · SHA-256│
│  Service worker (sw.js): cache-first app shell, offline fallback                         │
└──────────────────────────────────────────────────────────────────────────────────────────┘
        ▲  student-progress package (.spx = AES-GCM-encrypted ZIP / .zip / .json)  │
        │  mentor-feedback package · onboarding package · backups                  ▼
   Student devices (STU001…STU005)                                     Administrator device (ADMIN001)
```

* **No backend, no cloud, no external requests.** The app is static files only. Fonts, icons and charts are all bundled or local.
* **Roles:** `admin` and `student`. They are enforced in two places: route guards in the UI and permission checks in `repo.ts`.
* **Analytics** (`lib/analytics.ts`) are calculated from stored records every time; no number is hard-coded. Overdue pending targets count as *missed*, and partial targets get credit for their completion %.
* **Data freshness:** the admin views always show the last import time. The risk engine reports *stale data* separately and never treats missing data as student inactivity.

### Roadmap ownership (including your addition)
| Roadmap | Who builds it | Student can | Mentor can |
|---|---|---|---|
| **From template** (MBA / MS / Other PG) | Student applies a template | Edit everything | Review, approve or reject, comment |
| **Self-created** | Student, from scratch | Edit everything | Review, approve or reject, comment |
| **Mentor-created** | Admin, for one student (blank or from a template) | Update progress and status, submit evidence | Edit structure, approve or reject |

Mentor-created roadmaps reach the student through the mentor-feedback package. Self-created roadmaps reach the mentor through the progress package.
Milestone verification moves through three stages: **Student-reported → Evidence submitted → Mentor verified**. Approvals are saved as separate review records, so they never conflict with the student's own progress edits.

---

## 2. Project structure

```
scholarpath/
├─ build.mjs                 esbuild bundle + icons + SW precache list
├─ public/                   index.html (CSP), styles.css, manifest, sw.template.js, offline.html, icons/
├─ dist/                     ready-to-deploy build (static files)
├─ src/
│  ├─ main.tsx               entry, SW registration
│  ├─ app/                   App.tsx (shell, guards, theme, offline indicator), router.ts, routes.tsx
│  ├─ lib/
│  │  ├─ types.ts            domain model
│  │  ├─ db.ts               IndexedDB stores, indexes, migrations v1→v3
│  │  ├─ crypto.ts           PBKDF2, AES-GCM key wrapping, recovery codes, package envelopes
│  │  ├─ auth.ts             login, lockout, sessions, inactivity logout, password change/reset/recovery
│  │  ├─ repo.ts             permission-checked data access + settings
│  │  ├─ analytics.ts        period stats, exam/goal/application progress, risk engine, freshness
│  │  ├─ roadmap.ts          roadmap engine (template / student / mentor), verification
│  │  ├─ schedule.ts         recurrence expansion, overlap detection
│  │  ├─ transfer.ts         packages: build, checksum, encrypt, validate (Zod), plan, import, backup/restore
│  │  ├─ presets.ts          roadmap templates, exam presets (editable), document categories
│  │  └─ seed.ts             device setup + clearly labelled demo data
│  ├─ ui/                    components (forms with Zod validation, tables, modals, toasts), charts, icons, CRUD page
│  └─ pages/  auth/ · shared/ (every student page, reused read-only or with mentor actions by admin) · admin/
├─ tests/                    serve.mjs, e2e.mjs, e2e-crossdevice.mjs, screenshots/
└─ docs/                     (this README is the main doc)
```

## 3. Database design (IndexedDB `scholarpath`, v3)

Every record has: `id` (UUID v4), `studentId` (owner, or `null` for global reference data), `createdAt`, `updatedAt`, `deletedAt` (a soft-delete tombstone, so deletions also travel in packages), `createdBy` and `createdByRole`. Every store is indexed on `studentId` and `updatedAt`.

| Group | Stores (extra indexes) |
|---|---|
| Accounts | `users` (unique `loginId`, `role`), `studentProfiles`, `settings` |
| Planning | `goals` (`parentId`), `goalSubtasks`, `tasks` (`date`, `goalId`), `taskCompletions`, `schedules` (recurring series), `scheduleSessions` (`date`, `seriesId`), `timetableTemplates` |
| Roadmaps | `roadmapTemplates`, `roadmaps` (`source`), `roadmapStages` (`roadmapId`), `roadmapMilestones` (`roadmapId`, `stageId`), `milestoneDependencies`, `milestoneEvidence`, `mentorReviews` (`targetId`), `feedback` |
| Exams | `examinations`, `examTopics` (`examId`), `mockTests` (`examId`), `mockTestScores` |
| Admissions | `universities`, `programmes`, `universityShortlists`, `scholarships`, `scholarshipApplications`, `universityApplications`, `documents` |
| Other | `studyResources`, `journalEntries` (encrypted), `notifications`, `activityLogs`, `importHistory` (`packageId`), `exportHistory` |

Migrations: v1 creates the 31 stores from the spec, v2 adds `roadmaps`, and v3 adds journal, resources and timetable templates. Package format `schemaVersion` 1 has a migration hook in `transfer.ts`.

## 4. Import / export

A package contains: student ID and login ID, a unique package ID, export date, reporting period, schema version, the record IDs for each store, the changed records (incremental mode is the default: records changed since the last export), and a SHA-256 checksum over its canonical JSON.

Formats: **Encrypted ZIP** (`.spx`: a ZIP holding `package.json` + CSV reports, encrypted with AES-256-GCM using a PBKDF2 key derived from a passphrase), plain **ZIP**, or **JSON**. A **CSV**-only report is also available.

Import pipeline: validate (Zod) → verify the checksum and the record lists → identify the student (ID and login ID must match an account on this device) → check schema compatibility → flag duplicate packages (package ID already in history) → classify each record as new / updated / unchanged / **conflict** (the local copy is newer) / rejected (wrong owner, or a store not accepted from that role) → **preview** → confirm → apply in one transaction → write import history.
Newer local records are never overwritten unless the user explicitly picks "Use package copies".
Journal entries and document *files* never leave the device in progress packages.

Transfer methods: download, then USB or any file-sharing app, or the **Share…** button (Web Share API on phones). QR codes and local Wi-Fi transfer are **not implemented**. Bluetooth is deliberately not offered.

## 5. Security — and its limits

* Passwords: PBKDF2-HMAC-SHA-256 with 600,000 iterations and a 16-byte random salt. Only a verifier is stored, and comparison is constant-time. **Argon2id is not available in Web Crypto.** No WASM library could be installed in this build environment, so `derive()` in `crypto.ts` is the single place to swap in a WASM Argon2id such as hash-wasm.
* Lockout: 5 failed attempts → 5-minute lock, doubling on each repeat. Inactivity logout defaults to 15 minutes and is configurable.
* Encryption at rest: each user has a random AES-256 data key, wrapped by a key derived from their password and, separately, by a one-time **recovery code**. Journal entries and document files are encrypted with it. There is no universal key in the code. An admin password reset issues a new key, so encrypted items written under the old key can't be read; the UI warns about this and recommends the recovery code instead.
* No passwords are hard-coded. Demo passwords are generated randomly at setup and shown once.
* A CSP meta tag blocks every non-self connection.
* **Limitation:** this is a client-side app. Anyone with full control of the device and the browser's developer tools can read unencrypted records and bypass role checks. Real protection comes from the operating system: one OS account or device per person, screen lock, and full-disk encryption. The in-app Settings page explains this.

## 6. Installation & running locally

The prebuilt `dist/` folder is all you need: any static web server works. Service workers need `https://` or `http://localhost`.

```bash
node tests/serve.mjs dist 4173      # zero-dependency server → http://localhost:4173
# or: npx serve dist   |   python3 -m http.server -d dist 4173
```

First run offers four choices: **Administrator device**, **Student device** (import an onboarding package), **Demo** (all six accounts plus labelled demo data on one device), or **Restore a backup**.

Rebuild from source (Node 18+):
```bash
npm i react react-dom zod jszip esbuild sharp typescript   # sharp is optional (icons)
npx tsc -p .            # type-check
node build.mjs          # → dist/
```

## 7. Deployment

`dist/` is a static site. Host it on any HTTPS static host (GitHub Pages, Netlify, Cloudflare Pages, an intranet server), or keep it on `localhost`. Then, on each device, open the URL once while online and choose **Install** / **Add to Home Screen**. After that the app needs no network.
Updates: deploy a new `dist/`. The cache version is a content hash, so devices pick up the update the next time they open it online.
Recommended: add `frame-ancestors 'none'` as a real HTTP header (it is ignored in a meta tag).

## 8. Offline testing guide

1. Serve `dist/` and open it once online. **Offline diagnostics** (bottom of the sidebar) should show *Service worker: Active* and a populated cache.
2. Install the app, switch on airplane mode, close the app and reopen it.
3. Sign in and use every page. The header shows **Offline**.
4. Diagnostics → "External requests this session" should read **None ✓**.
5. Tap **Request persistent storage** so the browser doesn't evict data. Installed apps are usually granted this.

## 9. Testing

```bash
node tests/serve.mjs dist 4173 &
PLAYWRIGHT_BROWSERS_PATH=… node tests/e2e.mjs              # 31 checks
PLAYWRIGHT_BROWSERS_PATH=… node tests/e2e-crossdevice.mjs  # 9 checks (two isolated devices)
```
Covered: the admin account and all five student accounts; lockout warnings; role guards both ways; student data isolation; all 16 admin and 19 student pages rendering; detail tabs A–P; mentor-created roadmaps (locked for the student); student self-created roadmaps; mandatory-task protection; planned vs actual time; overlap detection; persistence across reloads; encrypted export; wrong-passphrase rejection; integrity verification; duplicate-record and duplicate-package detection; import freshness; offline reload through the service worker; no external requests; no page errors. The cross-device suite covers onboarding → forced password change → student export → admin import → mentor roadmap → student import, plus wrong-package rejection.

Not automated (verify by hand): PWA install prompts on specific phones, drag-and-drop in the calendar and kanban, local notifications, and DST changeover days.

## 10. Deviations from the specified stack (and why)

The build environment had no package-registry access, so the app uses what was available locally:

| Specified | Used | Swap path |
|---|---|---|
| Vite | esbuild (`build.mjs`) | Vite uses esbuild under the hood; add `vite.config.ts` |
| Tailwind CSS | Hand-written design system (`public/styles.css`, CSS variables) | Map the tokens to a Tailwind theme |
| Dexie.js | Thin IndexedDB wrapper with the same concepts (`lib/db.ts`) | Replace `idb*` functions |
| Recharts | Small SVG charts (`ui/charts.tsx`) | Drop-in at the page level |
| React Router | 20-line hash router (`app/router.ts`) | Hash routes map 1:1 |
| Workbox | Hand-written SW with a generated precache list | `workbox-build` injectManifest |
| Argon2id | PBKDF2-SHA256 600k (Web Crypto) | Change `derive()` only |
| Calendar / DnD libraries | Native HTML5 drag-and-drop calendar and kanban | Touch drag on phones isn't supported by HTML5 DnD; use the edit form on mobile |

React, TypeScript, Zod, JSZip, IndexedDB, Web Crypto and the service worker are used as specified.

## 11. Development checklist

- [x] P1 Foundation, design system (dark + light), PWA, navigation, authentication
- [x] P2 Admin and student dashboards, account management, permissions
- [x] P3 Goals (SMART, subgoals, dependencies), targets (daily → yearly), calendar (day/week/month/agenda/range, drag, recurrence, overlaps), timetable templates
- [x] P4 Roadmap engine, MBA/MS/PG templates, template editor, **student-created and mentor-created roadmaps**, four views, evidence and approvals, Stage 8 preparation vs outcomes
- [x] P5 Exams (editable syllabus, topics, mocks, weak areas, revision schedule, charts), study resources, journal
- [x] P6 University DB and shortlist, scholarship DB and tracking, applications, document vault
- [x] P7 Analytics, comparison, risk engine, reports (print/PDF, CSV), mentor feedback thread, notifications and reminders
- [x] P8 Import/export, onboarding, backup and restore (merge/replace, versioning, duplicates)
- [x] P9 Offline diagnostics, automated acceptance tests
- [ ] Not implemented: QR-code summaries, local Wi-Fi transfer, Argon2id (WASM), touch drag-and-drop
