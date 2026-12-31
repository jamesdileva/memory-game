-- 001_init.sql — initial schema (architecture-tauri-sqlite.md §3 + §7)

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

-- 6. Real-Life Practice (Mode E) — architecture-tauri-sqlite.md §7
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

-- Indexes for hot query paths (heatmap, cooldown window, due reviews)
CREATE INDEX IF NOT EXISTS idx_rounds_session ON rounds(session_id);
CREATE INDEX IF NOT EXISTS idx_rounds_played ON rounds(played_at);
CREATE INDEX IF NOT EXISTS idx_slot_results_round ON slot_results(round_id);
CREATE INDEX IF NOT EXISTS idx_slot_results_word_count ON slot_results(word_count);
CREATE INDEX IF NOT EXISTS idx_word_cooldowns_last_used ON word_cooldowns(last_used_round_id);
CREATE INDEX IF NOT EXISTS idx_reviews_item ON reviews(item_id);
CREATE INDEX IF NOT EXISTS idx_review_items_due ON review_items(due_at);