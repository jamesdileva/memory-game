# Working Memory Arcade — Technical Architecture (Tauri v2 + React + SQLite)

> **Purpose:** Supplemental technical blueprint (`architecture-tauri-sqlite.md`) designed to sit alongside the game design document (`working-memory-arcade-design.md`) for agentic code generation and project scaffolding.

---

## 1. Tech Stack & Runtime Targets
* **Desktop Shell:** Tauri v2 (Rust backend, OS native WebView — WebView2 on Windows 11; Windows is the only target for now).
* **Frontend:** React 18 + TypeScript + Vite + Tailwind CSS.
* **Local Persistence:** SQLite via `@tauri-apps/plugin-sql` (`sqlite:memory_arcade.db` stored in OS app data directory).
* **Audio & Rhythm Engine:** Native Web Audio API (`AudioContext` + lookahead scheduler) + HTML5 `<canvas>` (`requestAnimationFrame` at 60+ FPS).
* **Input Modalities:**
  1. **Fast-Prefix Keyboard:** Instant 2–3 character prefix matching (`pel bur acc gla`) with auto-advance.
  2. **Tap-Tile Grid:** Zero-typing 3x3 or 3x4 randomized tile matrix (target words + phonetically/semantically distinct distractors).
  3. **Voice Recall (Say It Out Loud):** Web Speech API (`webkitSpeechRecognition` / `SpeechRecognition`) **Test in WebView2 with a small mic spike first;** browser speech recognition may send audio online. Ship keyboard and tap first; plan `whisper-rs` for offline voice.

---

## 2. Repository Directory Structure
```text
working-memory-arcade/
├── docs/
│   ├── working-memory-arcade-design.md     # Core game rules & cognitive science
│   └── architecture-tauri-sqlite.md        # This technical architecture spec
├── src/
│   ├── assets/
│   │   └── wordBank.json                   # Categorized, phonetically-tagged noun dataset
│   ├── types/
│   │   └── game.ts                         # Shared interfaces (Round, Mode, InputStyle, SlotResult)
│   ├── engine/
│   │   ├── wordGenerator.ts                # Category diversity, phonetic filter, & SQLite cooldown
│   │   ├── grader.ts                       # Exact order, fuzzy/typo tolerance, & prefix matcher
│   │   ├── streakLadder.ts                 # Adaptive ramp-up state machine (3 -> 4 -> 5 -> 6+)
│   │   └── rhythmAudio.ts                  # Web Audio API synth metronome & Note Highway timing
│   ├── db/
│   │   └── repository.ts                   # Typed SQLite queries via @tauri-apps/plugin-sql
│   ├── components/
│   │   ├── ModeSelector.tsx                # 3/4/5 Sprint, Streak Ladder, Note Highway, Warm-Up
│   │   ├── StudyReveal.tsx                 # Timed reveal + 3–5s Look-Away + "Say Out Loud" prompt
│   │   ├── RecallInput.tsx                 # Unified router for Prefix-Type, Tap-Grid, & Voice
│   │   ├── NoteHighwayCanvas.tsx           # Guitar Hero rhythm lane renderer & Encore solo
│   │   └── StatsDashboard.tsx              # Slot-position recall heatmap & fatigue guard
│   ├── App.tsx
│   └── main.tsx
└── src-tauri/
    ├── Cargo.toml                          # tauri v2, tauri-plugin-sql (features = ["sqlite"])
    ├── tauri.conf.json                     # Window size (960x720), CSP, SQL plugin permissions
    ├── capabilities/
    │   └── default.json                    # sql:default, sql:allow-load, sql:allow-execute, sql:allow-select
    └── src/
        └── lib.rs                          # App builder + SQLite migration registration
```

---

## 3. SQLite Database Schema (`001_init.sql`)
Registered in `src-tauri/src/lib.rs` using `tauri_plugin_sql::Builder::default().add_migrations(...)`.

```sql
-- 1. Play sessions (tracks fatigue guard & daily warm-ups)
CREATE TABLE IF NOT EXISTS sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    started_at TEXT NOT NULL DEFAULT (datetime('now')),
    ended_at TEXT,
    mode TEXT NOT NULL,               -- 'sprint_3' | 'sprint_4' | 'sprint_5' | 'ladder' | 'highway' | 'warmup'
    input_style TEXT NOT NULL,        -- 'prefix' | 'full_type' | 'tap_grid' | 'voice'
    rounds_played INTEGER NOT NULL DEFAULT 0,
    clean_sweeps INTEGER NOT NULL DEFAULT 0
);

-- 2. Individual rounds
CREATE TABLE IF NOT EXISTS rounds (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id INTEGER NOT NULL,
    played_at TEXT NOT NULL DEFAULT (datetime('now')),
    mode TEXT NOT NULL,
    word_count INTEGER NOT NULL,
    is_retry INTEGER NOT NULL DEFAULT 0,
    target_words_json TEXT NOT NULL,  -- JSON array: ["pelican","burrito","accordion","glacier"]
    user_words_json TEXT NOT NULL,    -- JSON array of user entries
    correct_count INTEGER NOT NULL,
    is_clean_sweep INTEGER NOT NULL,  -- 1 if correct_count == word_count
    recall_ms INTEGER,                -- Time from recall phase start to submit
    score INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE
);

-- 3. Slot-level accuracy tracking (powers the Front / Middle / Tail Recall Heatmap)
CREATE TABLE IF NOT EXISTS slot_results (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    round_id INTEGER NOT NULL,
    word_count INTEGER NOT NULL,
    slot_index INTEGER NOT NULL,      -- 0-based position (0 = Front, word_count-1 = Tail)
    target_word TEXT NOT NULL,
    recalled_word TEXT,
    was_correct INTEGER NOT NULL,     -- 1 or 0
    error_type TEXT,                  -- 'none' | 'dropped' | 'carryover' | 'semantic_swap' | 'order_swap'
    FOREIGN KEY (round_id) REFERENCES rounds(id) ON DELETE CASCADE
);

-- 4. Word cooldown log (prevents proactive interference across recent rounds)
CREATE TABLE IF NOT EXISTS word_cooldowns (
    word TEXT PRIMARY KEY,
    last_used_round_id INTEGER NOT NULL,
    times_seen INTEGER NOT NULL DEFAULT 1,
    times_recalled INTEGER NOT NULL DEFAULT 0
);

-- 5. Persistent user settings & Streak Ladder high-water mark
CREATE TABLE IF NOT EXISTS user_state (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
);

INSERT OR IGNORE INTO user_state (key, value) VALUES
    ('ladder_current_level', '3'),
    ('ladder_streak_at_level', '0'),
    ('ladder_second_chance_active', '0'),
    ('ladder_highest_level', '3'),
    ('preferred_input_style', 'prefix'),  -- default until voice works
    ('study_seconds_per_word', '2'),
    ('look_away_seconds', '4'),
    ('say_aloud_prompt', 'true'),
    ('pair_grouping_guides', 'true');
```

---

## 4. Core Engine Algorithms

### 4.1 Word Generator (`src/engine/wordGenerator.ts`)
Selects `N` words (`N` = 3 to 8) from `wordBank.json` enforcing four strict invariants:
1. **Cooldown Exclusion:** Query `word_cooldowns` for the most recent `8` rounds (`MAX(last_used_round_id) - 8`). Exclude all matching words.
2. **Category Diversity:** Shuffle available categories (`animal`, `food`, `instrument`, `vehicle`, `landmark_nature`, `tool_object`, `apparel_gear`, `character`). Pick 1 word per distinct category first; only repeat a category if `N > total_categories`.
3. **Phonetic Anti-Collision:** For each candidate word, verify:
   * `candidate.onset !== existing.onset` (no shared starting consonant cluster like `ch-`, `tr-`, `st-`, `fl-`).
   * `candidate.rhyme !== existing.rhyme` (no shared ending syllable/rhyme).
   * Levenshtein distance `>= 3` between candidate and all selected words (blocks near-identical words).
   * `candidate.prefix3` is unique within the round (e.g. never *panda* with *pancake*).
4. **Distractor Generation (for Tap-Tile Grid mode):** Fill a 9-tile (N=3) or 12-tile (N=4-6) grid, using a 4x4 grid for N=7-8, with distractor words from `wordBank.json` that also pass the phonetic anti-collision check so the grid tests true recall rather than guessing.

### 4.2 Adaptive "Streak Ladder" State Machine (`src/engine/streakLadder.ts`)
* **Initial State:** `level = 3`, `streak = 0`, `secondChance = false`.
* **On Clean Sweep (`correctCount === wordCount`):**
  * `secondChance = false`
  * `streak += 1`
  * If `streak >= 3`:
    * `level = Math.min(8, level + 1)`
    * `streak = 0`
    * Update `ladder_highest_level` if `level > highest`.
* **On Imperfect Round (`correctCount < wordCount`):**
  * `streak = 0`
  * If `wordCount - correctCount === 1` AND `!secondChance`:
    * `secondChance = true` (grants immediate retry at current `level`).
  * Else:
    * `secondChance = false`
    * `level = Math.max(3, level - 1)`

### 4.3 Input Grader & Fast-Prefix Matcher (`src/engine/grader.ts`)
* **Fast-Prefix Mode:** Accept space-delimited tokens of 3+ letters and advance to the next slot without showing whether they are right (auto-locking on a target match would leak the answer). Grade on submit.
* **Typo Tolerance:** Use Damerau-Levenshtein distance (swapped letters count as 1): allow `<= 1` for lengths 5-7 and `<= 2` for 8+, never accepting an entry that exactly matches another bank word (e.g., `accordian` -> `accordion`, `pyrtamid` -> `pyramid`, `brocolli` -> `broccoli`) so minor spelling slips never penalize valid recall.
* **Error Classification (for Heatmap):**
  * `dropped`: Slot left blank or missing.
  * `carryover`: User entered a word from the previous 2 rounds (`word_cooldowns`).
  * `semantic_swap`: User entered a non-target word sharing the target's category.
  * `order_swap`: Word is in `targetWords` but placed at the wrong index.

### 4.4 Guitar Hero "Note Highway" Engine (`src/engine/rhythmAudio.ts` & `NoteHighwayCanvas.tsx`)
* **Tempo:** Default `85 BPM` (configurable `70–110 BPM`), 3 beats per word (about 2.1 s, close to the 2 s study default).
* **Phase 1 — Highway Study:**
  * Words spawn at the top of 3 or 4 color-coded vertical lanes and descend smoothly toward the strike line.
  * Crossing the strike line plays a soft marimba/synth harmonic (`Web Audio API` oscillator + gain envelope) to anchor each visual snapshot on the beat.
* **Phase 2 — Look-Away Bridge (1 Bar / 4 Beats):**
  * Highway dims with a pulsing visual metronome: *"Close Eyes — Say Them Out Loud!"*
* **Phase 3 — Encore Recall Solo:**
  * Player fires back the words in order via Voice, Tap-Grid, or Fast-Prefix typing.
  * Consecutive clean rounds escalate the combo multiplier (`1x` -> `2x` -> `4x` -> `8x Overdrive`) with particle bursts on the canvas.

---

## 5. UX & Cognitive Guardrails
* **Fatigue Guard:** Track `rounds_played` in the active `sessions` row. From `15` rounds, if accuracy over the last 5 has dropped, display a non-intrusive banner suggesting a 60-second eye rest or a 3-word cooldown round.
* **Anti-Cheat Enforcement:** During `StudyReveal`, words are hidden immediately when the study timer expires (`0ms` lingering text in DOM) before the `RecallInput` mounts, preventing accidental peripheral reading.
* **Keyboard-First Flow:** `Enter` starts next round, `R` replays audio chime outside text fields, `1–9` keys can select tiles in Tap-Grid mode.

---

## 6. Agent Implementation Checklist (Sprint Order)
1. **Scaffold:** `npm create tauri-app@latest working-memory-arcade -- --template react-ts` + add `tauri-plugin-sql` (`sqlite` feature).
2. **Database:** Add `001_init.sql` and `src/db/repository.ts`; verify SQLite file creation on first boot.
3. **Engine:** Implement `wordGenerator.ts`, `grader.ts`, and `streakLadder.ts` with unit tests verifying phonetic and cooldown rules.
4. **Core UI:** Build `StudyReveal.tsx` (with 3–5s Look-Away & Say-Aloud cue) and `RecallInput.tsx` (Fast-Prefix + Tap-Grid + Web Speech Voice).
5. **Rhythm & Stats:** Build `NoteHighwayCanvas.tsx` (Web Audio synth) and `StatsDashboard.tsx` (Front/Middle/Tail recall heatmap).

---

## 7. Real-Life Practice & Delayed Recall (Design Mode E)
Add to `001_init.sql`:

```sql
CREATE TABLE IF NOT EXISTS review_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    drill TEXT NOT NULL,           -- 'names' | 'errands' | 'instructions' | 'numbers'
    prompt TEXT NOT NULL,
    answer TEXT NOT NULL,
    interval_days INTEGER NOT NULL DEFAULT 0,
    due_at TEXT NOT NULL DEFAULT (datetime('now')),
    lapses INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    item_id INTEGER NOT NULL REFERENCES review_items(id) ON DELETE CASCADE,
    reviewed_at TEXT NOT NULL DEFAULT (datetime('now')),
    was_correct INTEGER NOT NULL
);
```

* `engine/scheduler.ts`: correct moves 0 → 1 → 3 → 7 → 14 days; a miss returns to 1 day.
* `components/RealLifeDrill.tsx`: study, distractor, recall.
* Keep stats separate by input style, since tapping (recognition) is easier than typing from memory (recall).

## 8. Notes Before Scaffolding
* Put `001_init.sql` in `src-tauri/migrations/`.
* A retry after one miss uses new words.
* Carryover detection should read the last 2 rows of `rounds`, not `word_cooldowns`.
* The `onset` and `rhyme` tags are rough, spelling-based hints. Review by ear, or derive them from a pronunciation dictionary.
* Check current template versions (React, Tailwind) when scaffolding.
