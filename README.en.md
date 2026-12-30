# Nihongo 問 — JLPT (N5–N2) study web app for Vietnamese speakers

[![CI](https://github.com/Duy18ND/QuizApp_Japan/actions/workflows/ci.yml/badge.svg?branch=develop)](https://github.com/Duy18ND/QuizApp_Japan/actions/workflows/ci.yml)

[Tiếng Việt](README.md) | **English** | [日本語](README.ja.md)

A study app that combines a daily study roadmap, FSRS spaced-repetition reviews, kanji stroke practice, grammar exercises, JLPT-style mock tests and mini-games. Reviews work offline (PWA) and progress syncs between PC and phone. Tutors can hand out their own material to learners and, with each learner's consent, follow their progress.

**Demo:** https://duy18nd.github.io/QuizApp_Japan/

On the login screen, press "**Dùng thử, không cần tài khoản**" (try without an account) or "**Học thử 5 phút**" (12 sample N5 SRS cards) to start studying right away. If you create an account afterwards, you can carry over your trial progress without duplicates.

Step-by-step user guide with screenshots (in Vietnamese): [docs/huong-dan-su-dung.md](docs/huong-dan-su-dung.md).

> The interface is in Vietnamese because the target users are Vietnamese learners of Japanese.

## Screenshots

| Home | Study roadmap |
| :---: | :---: |
| ![Home](docs/images/home.jpg) | ![Study roadmap](docs/images/roadmap.jpg) |
| **JLPT-style mock test** | **Kanji stroke practice** |
| ![JLPT-style mock test](docs/images/jlpt-test.jpg) | ![Kanji stroke practice](docs/images/kanji-practice.jpg) |
| **Mini-games** | **For tutors: learner report** |
| ![Mini-games](docs/images/mini-games.jpg) | ![Learner report](docs/images/tutor-learner-report.jpg) |

<p align="center"><img src="docs/images/mobile-home.jpg" width="260" alt="Mobile view"></p>

## Overview

| Item | Details |
| :--- | :--- |
| Type | Solo project (Sept–Dec 2026, about 185 commits) |
| My role | Planning, requirements (SRS), UI design, frontend, database design, testing, deployment, operation |
| Users | Vietnamese-speaking learners of Japanese (N5–N2) and their tutors |
| Setup | React SPA (GitHub Pages) + Supabase (PostgreSQL, Auth, Edge Function) |

## Features

- **Spaced-repetition (SRS/FSRS) & offline reviews**: `/review` powered by `ts-fsrs` for vocabulary, kanji and grammar (keyboard shortcuts `Space` and `1`–`4`), a 4:00 AM local study-day cutoff, flexible streaks (1 rest day per week without breaking the streak), and a Sunday weekly recap card. A Service Worker caches app assets for offline study and syncs queued logs when back online.
- **Study roadmap**: adjusts vocabulary, kanji, grammar and quiz workload to a daily target of 10–120 minutes (45–120 min splits into multiple short sessions) and computes recommended daily minutes backwards from a target exam date. Stages unlock one after another.
- **Practice by area**: vocabulary (flashcards, quizzes), grammar (rule-based question generator, review of wrong answers), kanji (3 stroke-practice modes), reading and listening (read aloud with the Web Speech API).
- **JLPT-style mock tests (N5–N2)**: 20 full papers, 24 mini tests and 16 NAT-TEST-style papers. Timed, scored out of 180 with the pass marks per section.
- **6 mini-games**: XP and belt ranks to keep learners coming back.
- **For tutors (free)**:
  - Share a custom roadmap and its questions with an 8-character code or a link.
  - Learners press "update" to get the latest version; their own progress is kept.
  - Only if a learner agrees, the tutor sees cleared stages, quiz and mini-game scores and wrong answers, can download them as Excel, and can leave a comment per learner.
- **Also**: select Japanese text anywhere to look it up, PDF export of study material, smart due-card Web Push study reminders (PWA), self-service account & full data deletion, and an admin panel with 3 permission levels plus a client error log tab.

## Engineering highlights

1. **Sharing data safely without a server**
   - Problem: GitHub Pages has no server, so permission checks cannot be left to the browser.
   - Solution: every table has PostgreSQL row-level security (RLS). Share codes and learner reports can only be written through `SECURITY DEFINER` RPCs that validate their input. A tutor reads only the rows of learners in their own roadmap; a learner reads only their own row. Admins cannot read learners' progress either.
   - Checked by: automated tests on a throwaway PostgreSQL (PGlite).
   - Files: `supabase/migrations_manual/add_shared_roadmaps.sql`, `add_roadmap_members.sql`, `client/tests/db/`
2. **Treating share codes as untrusted input**
   - Problem: anyone can craft a long share code (`NIHON-…`), so it may carry bad links or very large data.
   - Solution: a size limit, links restricted to pages inside the app, invalid items dropped and counted. Importing the same roadmap again updates it in place and keeps the learner's progress and personal settings such as reminder times. A code older than the version already imported does not overwrite it.
   - Files: `client/src/services/roadmapShareCodec.ts`, `client/tests/unit/roadmapShare.test.ts`
3. **Multi-device sync and account isolation**
   - Problem: PC and phone can overwrite each other's progress, and switching accounts can leave the previous user's data behind.
   - Solution: device data is merged field by field (learned words and kanji as a union, high scores by maximum, settings by the latest change). Local study data is cleared on sign-out and on account switch.
   - Files: `client/src/services/sessionScope.ts`, `deviceSyncService.ts`, `deviceSyncMerge.ts`
4. **Excel export without a library**
   - Problem: Excel on Windows with Vietnamese regional settings reads CSV with ";" as separator, so the columns break.
   - Solution: a small .xlsx writer (stored ZIP, CRC32, SpreadsheetML). Cells are written only as text or numbers, never as formulas.
   - Files: `client/src/utils/xlsxWriter.ts`, `client/tests/unit/xlsx.test.ts`
5. **Google sign-in with HashRouter and in-app browsers**
   - Problem: GitHub Pages needs `#/` routes, so the OAuth callback (`#access_token=…`) clashes with the router. Google also blocks sign-in inside in-app browsers such as Zalo and Messenger.
   - Solution: the token is taken out before the router starts, and the user returns to the page they were on. In-app browsers are detected and the user is told to open an external browser.
   - Files: `client/src/services/supabaseClient.ts`, `client/src/components/auth/ProtectedRoute.tsx`
6. **Push notifications in an iOS PWA, and build size**
   - Problem: iOS cuts the network request as soon as the app is closed, so test notifications could get lost. The Japanese font package also shipped the old `.woff` format and made the build larger.
   - Solution: the Edge Function sends in the background with `EdgeRuntime.waitUntil()` and stops reminders based on when the app was last opened. A Vite plugin keeps only `.woff2`.
   - Files: `supabase/functions/send-study-reminders/index.ts`, `client/vite.config.ts`
7. **Trial mode without sign-up, with progress carry-over**
   - Nothing is created on the server; the data stays in that browser tab. If the learner creates an account afterwards, a 7-day snapshot lets them merge their trial progress cleanly without duplicates.
   - Files: `client/src/context/AuthContext.tsx`, `client/src/services/demoCarryOver.ts`
8. **Event-sourced FSRS sync and offline PWA**
   - Problem: reviewing offline on two devices can overwrite next-due timestamps and corrupt spaced-repetition schedules.
   - Solution: review logs with UUIDs (`srs_review_logs`) are stored append-only, synced in deduplicated batches of 500 via `submit_srs_reviews`, and card schedules are deterministically replayed from the log. The Service Worker reads `asset-manifest.json` so `/review` works without a network connection.
   - Files: `client/src/services/srs/srsEngine.ts`, `client/src/services/srs/srsSyncService.ts`, `client/public/sw.js`, `supabase/migrations_manual/add_srs_tables.sql`

## Tech stack

| Area | Technology |
| :--- | :--- |
| Frontend | React 19, TypeScript 6, Vite 8, Tailwind CSS v4, Redux Toolkit (6 slices), React Router v7 (HashRouter, 29 lazy-loaded pages), `ts-fsrs` |
| Backend | Supabase (PostgreSQL with 20 tables, 23 SQL/RPC functions, RLS, Auth: email / Google, 2 Deno Edge Functions: `send-study-reminders`, `delete-account`) |
| Browser APIs | IndexedDB (local SRS store), hanzi-writer (strokes), Web Speech API (read aloud), Intl.Segmenter (word split), Service Worker (offline cache and Web Push) |
| Testing | Vitest, PGlite, Playwright, Lighthouse CI |
| CI/CD | GitHub Actions → GitHub Pages |

## Architecture

```mermaid
flowchart LR
    Client["React SPA + Offline PWA<br/>(GitHub Pages)"] -->|"Email / Google OAuth"| Auth["Supabase Auth"]
    Client -->|"REST + JWT (RLS)"| DB["PostgreSQL<br/>20 tables"]
    Client -->|"RPC: SRS sync, share codes, learner reports, error logs"| DB
    Client -->|"Self-service deletion"| DelEdge["Edge Function<br/>delete-account"]
    DelEdge -->|"Delete all user data"| Auth
    Cron["External cron<br/>(x-cron-secret)"] -->|"scheduled call"| Edge["Edge Function<br/>send-study-reminders"]
    Edge -->|"Due-card count → Web Push (VAPID)"| Client
```

## Tests and CI

| Kind | Tool | What it covers |
| :--- | :--- | :--- |
| Unit | Vitest | FSRS scheduling (1,000 seeded sequences), daily queue, exam-date planner, flexible streaks, tutor regularity metrics, multi-device merge, JLPT 180 scoring, grammar generator, share codes, Excel output, roadmap helpers, N2 question pack checks (33 files) |
| Database | Vitest + PGlite | RLS and RPC permissions, batch SRS sync, tutor nudges (once/day limit and opt-out), PII-scrubbed/rate-limited `client_errors`, full account deletion with last `SUPER_ADMIN` protection, 4:00 AM study-day SQL parity across 4 timezones (10 files) |
| E2E | Playwright | 10 scenarios covering trial, review, offline, exam plan and roadmap on desktop and mobile (20 runs), plus a 2-browser tutor ↔ learner flow with a mocked Supabase backend |
| CI | GitHub Actions | On push to `develop` and on PRs to `main`: lint, type check, all Vitest, all Playwright suites and Lighthouse CI. On push to `main`: tests, then deploy |

```bash
cd client
npm run lint        # oxlint (0 errors)
npx tsc -b          # type check, including tests
npm test            # Vitest: unit + database (43 files, 680 passed)
npm run test:e2e    # Playwright (first time: npx playwright install chromium)
npx playwright test -c playwright.tutor.config.ts  # 2-browser tutor ↔ learner E2E
```

## How it was built, and use of AI

- Requirements ([SRS](docs/SRS_Nihongo_App.md)) → task breakdown ([WBS](docs/Nihongo_Project_Management.xlsx)) → implementation → tests → deployment. Design notes per feature are in [docs/design/](docs/design/) (Vietnamese).
- AI coding tools (Claude Code, Gemini) were used to write code and study content. Example prompts used for data generation are in [docs/prompts/](docs/prompts/).
- I decided the features and specs, reviewed the AI's code and asked for fixes, tested on PC and phone, checked the study content, and applied SQL to the production database myself.
- AI output is not merged as is: it has to pass lint, type check and the automated tests first.

## Study content and copyright

- Current size (N5–N2): 2,074 words, 323 grammar patterns, 551 kanji, 1,315 JLPT practice questions.
- Vocabulary and grammar lessons follow the table of contents of published textbooks (Minna no Nihongo, Shin Kanzen Master and others). Example sentences, explanations and questions were written for this project; no text or questions are copied from the books. N2 material is grouped by topics common in the JLPT.
- The JLPT-style mock tests are practice papers written to match the test format. They are not past papers.

## Run locally

Requires Node.js 22 or later.

```bash
cd client
npm install
npm run dev   # http://localhost:5173/QuizApp_Japan/
```

- Without any Supabase setup, the study features work in trial mode.
- For sign-in and sync, copy `client/.env.example` to `client/.env` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
- For a new Supabase project, run `supabase/schema.sql`, then apply the incremental migrations in `supabase/migrations_manual/` (`add_community_counters.sql`, `add_srs_tables.sql`, `add_smart_reminder_columns.sql`, `add_client_errors.sql`, `add_tutor_nudges.sql`), and deploy both Edge Functions (`send-study-reminders`, `delete-account`).

## Known limits and next steps

- N2 has its first batch of material (200 words, 42 grammar patterns, 61 kanji, 95 practice questions, 2 full papers). N1 is only a skeleton so far.
- Listening audio uses the Web Speech API, so the voice depends on the device.

## License

All rights reserved. You may read the code as a portfolio and run it locally to evaluate it. See [LICENSE](LICENSE).
