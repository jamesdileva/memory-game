# AGENTS.md — Working Memory Arcade

Guidance for AI agents working in this repository. Follow the workflow below for **every** task.

## Project Overview

A Windows-only desktop working-memory training game ("Working Memory Arcade") that drills the 3–5 chunk focus of attention via timed study → look-away → recall loops.

- **Stack:** Tauri v2 (Rust shell) + React 19 + TypeScript + Vite 8 + Tailwind CSS v4.
- **Persistence:** SQLite via `@tauri-apps/plugin-sql` (`memory_arcade.db` in the OS app data dir).
- **Modes:** Fixed Sprint (3/4/5 words), Streak Ladder, Note Highway (rhythm), Voice & Tap input styles, Real-Life Practice drills.
- **Target platform:** Windows 11 only (WebView2).

## Sources of Truth

| File | Purpose |
|---|---|
| `working-memory-arcade-design.md` | Game rules, cognitive-science rationale, mode definitions, build order. |
| `architecture-tauri-sqlite.md` | Technical blueprint: directory structure, SQLite schema (`001_init.sql`), engine algorithms (word generator, streak ladder, grader, rhythm engine), implementation checklist. |
| `src/assets/wordBank.json` | 228 concrete nouns across 8 categories, each tagged with `onset`, `rhyme`, `length`, `prefix3` for phonetic filtering. |

When a decision conflicts between the two design docs, the **architecture doc wins for technical details** and the **design doc wins for gameplay rules**; flag the conflict to the user.

## Mandatory Workflow

Work through these steps in order. Do not skip steps.

### 1. Plan
- Read the relevant sections of the design/architecture docs and existing code.
- Write a short plan: goal, affected files, approach, risks.
- If the task touches engine invariants (phonetic anti-collision, cooldown, ladder state machine, grading tolerance), cite the exact doc section that defines them.

### 2. Scope
- State exactly what **will** change and what **will not** change.
- Identify open questions; ask the user when ambiguous rather than guessing.
- Keep scope minimal — one task, one coherent change set.

### 3. Implement
- Follow existing conventions and the directory structure in `architecture-tauri-sqlite.md` §2.
- No new libraries without checking whether the repo already uses one.
- Respect the guardrails: anti-cheat (study text gone from DOM before recall mounts), keyboard-first flow, fatigue guard thresholds.
- Update `wordBank.json` consumers if the word schema changes.

### 4. Verify
Run all applicable checks and confirm they pass **before** committing:
- Typecheck: `npm run typecheck` (or `tsc --noEmit`).
- Lint: `npm run lint`.
- Unit tests: `npm test` (word generator invariants, streak ladder transitions, grader tolerance/error classification).
- Rust: `cargo check` / `cargo test` inside `src-tauri/`.
- Manual smoke: `npm run tauri dev` boots, SQLite file is created/migrated on first boot, one full round completes end-to-end.

If a check is not yet wired up (repo still pre-scaffold), say so explicitly instead of silently skipping it.

### 5. Commit + Push (verified)
- Only commit after step 4 passes.
- `git status` + `git diff` review first; stage only intended files; never commit secrets or large generated artifacts (`node_modules/`, `src-tauri/target/`, `dist/`).
- Concise commit message matching repo style (imperative, scoped, e.g. `engine: enforce cooldown exclusion in word generator`).
- `git push` to `origin/main`.

## Repo / Environment Facts

- Git repo root: this directory. Remote: `https://github.com/jamesdileva/memory-game` (public).
- Current state: Sprints 0–6 complete (§6 checklist + §7 Mode E done) — Tauri v2 scaffold (React 19 + TypeScript + Vite 8, `tauri-plugin-sql` sqlite, identifier `com.workingmemory.arcade`), SQLite migration + typed repository layer + boot check, pure game engine with unit tests (word generator, grader, streak ladder, rhythm audio, review scheduler), the full game-loop UI (StudyReveal, RecallInput with prefix/full-type/tap-grid, NoteHighwayCanvas rhythm mode, StatsDashboard front/middle/tail heatmap, ModeSelector, FeedbackPanel, GameScreen orchestrator with persistence, ladder wiring, fatigue guard, highway timing bonus), and Real-Life Practice (`engine/scheduler.ts` 0→1→3→7→14-day ladder with miss reset to 1, `db/starterDrills.ts` 8 built-in drills auto-seeded on first boot, repository `listDueReviewItems`/`recordReview` with a 10-item due batch cap, `components/RealLifeDrill.tsx` study → distractor → recall → result loop with list-order-insensitive grading; `warmup` enabled in ModeSelector and routed in App). Tailwind v4 is wired (`src/index.css` `@theme` tokens `arcade-*`); UI uses those classes. Word bank: `src/assets/wordBank.json` (228 words).
- Tests: vitest + jsdom + @testing-library/react (122 tests); config in `vite.config.ts` (`globals: true` is required for RTL auto-cleanup). Engine tests in `src/engine/__tests__/`, component tests in `src/components/__tests__/` (eslint grants node globals only to `src/engine/__tests__/**` and `src/test/**`; component tests must use browser globals). `src/components/__tests__/fixtures.ts` holds the synthetic 10-word bank used by GameScreen/RecallInput tests; GameScreen tests mock `src/db/repository` via `vi.mock("../../db/repository", ...)`. Web Audio in tests: `vi.stubGlobal("AudioContext", vi.fn(function () { return fakeCtx; }))` — arrow impls fail because vitest 5 needs constructable mocks. RealLifeDrill tests mock the repository via `vi.hoisted()` fixtures (vitest 5 hoists `vi.mock` factories above module-scope consts).
- Next: voice input spike — Web Speech API on WebView2 (Mode D); ModeSelector keeps the voice option disabled until it lands. Deferred from Sprint 6: custom review-item authoring UI, weekly real-world check-in, illustrated names/faces.
- Manual smoke without a screen reader: boot `npm run tauri dev` with `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9222`, then drive the live DOM over CDP (`http://127.0.0.1:9222/json/list` → WebSocket → `Runtime.evaluate`): click testids, read `data-testid` text, set input value via the native setter + dispatch `input`/`keydown` events, then verify rows in `%APPDATA%\com.workingmemory.arcade\memory_arcade.db` with `node:sqlite`.
- Template versions differ from the architecture doc (React 19 vs 18); the newer template versions win, per §8 ("check current template versions when scaffolding").

## Known Caveats (from the docs)

- Voice input via Web Speech API is unproven in WebView2 — spike it before committing to it; keyboard and tap input ship first. `RecallInput` currently falls back to text mode when `inputStyle === "voice"`, and ModeSelector disables the voice option until the spike lands.
- `onset`/`rhyme` tags are rough spelling-based hints, not pronunciation-accurate.
- Migrations live in `src-tauri/migrations/`; retry rounds use fresh words; carryover detection reads the last 2 rows of `rounds`.
- Bare sqlite timestamps (`datetime('now')` → `YYYY-MM-DD HH:MM:SS`, UTC) must be parsed with `engine/scheduler.ts` `parseDueMs` (appends `Z`); raw `Date.parse` reads them as host-local and shifts due dates by the UTC offset (this host is UTC−8).