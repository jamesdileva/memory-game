# Working Memory Arcade — Game Concept & Design Blueprint

## 1. Cognitive Science Foundation (Why the Game Works)
Before locking in the game mechanics, here is what cognitive psychology research says about the exact rules we discovered during our session:

* **True Capacity is 3–5 Chunks (Not 7):** While George Miller's classic 1956 paper popularized "7 ± 2" items, modern working memory research—most notably Nelson Cowan's **"Magical Number 4"** framework—demonstrates that when rehearsal and grouping are prevented, the average adult's pure focus of attention holds **3 to 5 meaningful chunks** (averaging **4 items**).
* **Why 5+ Items Requires Strategy (Chunking):** Going beyond 4 unrelated items doesn't mean expanding raw mental "slots"; it means binding items into larger chunks (like **2-pair visual scenes** or **spatial/action chains**). Training users to actively chunk and visualize is far more effective for real-world memory than brute-force repetition.
* **The Typing Bottleneck (Dual-Task Interference):** In working memory models (Baddeley & Hitch), hunting for keys and spelling words recruits your phonological loop and executive control. That secondary task overwrites the short-term buffer before you finish typing the last word.
* **Why Speaking Aloud Fixes It:** Saying the words out loud once during the recall window engages auditory/motor encoding, which may help hold the sequence before your fingers touch the keyboard—or removing keyboard friction entirely via voice/tap input.
* **Built-In Safeguards Against Noise:**
  * **Phonological Distinctiveness:** Avoid back-to-back words that start with the same sound or rhyme (e.g., *Chameleon / Cheeseburger / Catapult / Chandelier*), which cause acoustic confusion.
  * **Semantic Separation:** Avoid grouping words from the same category (e.g., *Snowman* and *Igloo*) unless intentional, to prevent false memory substitutions (like recalling *Snowmobile*).
  * **Anti-Carryover Cooldown:** Never reuse words from the previous 5–8 rounds to prevent proactive interference.

---

## 2. Core Gameplay Loop (The 4-Phase Sprint)
Every round follows a fast, rhythmic 4-phase loop designed to prevent "cheating" (reading off the screen) and force genuine visual encoding:

1. **Study Phase (Timed Reveal):** Words appear one by one or as a clean list for a set window (e.g., **2 seconds per word** by default, adjustable; try 1.5 once 8 of the last 10 rounds are clean). No sentences or pre-written stories—clean, concrete nouns so the player builds their own mental picture.
2. **Look-Away / Lock-In Phase (3–5 Seconds):** The screen clears (or flashes a visual prompt: *"Close eyes / Picture the scene"*). During the final 2 seconds, an optional **"Say It Out Loud"** cue prompts the player to vocalize the words once before answering.
3. **Recall Phase (Input):** Player enters the words via their chosen input mode (Voice, Tap-Grid, Fast-Prefix Typing, or Full Typing).
4. **Feedback & Streak Scoring:** Instant grading with exact position highlights, streak multiplier updates, and smart coaching hints if a middle or tail word drops.

---

## 3. Game Modes

### Mode A: Fixed Sprint Modes (3-Word, 4-Word, 5-Word)
* **3-Word Warm-Up (Confidence & Speed):** Ideal for daily warm-ups, fast streaks, and practicing clean visualization without overload.
* **4-Word Core (The Cognitive Sweet Spot):** Directly targets the 4-chunk working memory threshold. Includes optional toggleable **2-Pair Grouping dividers** (Pair 1 + Pair 2) for players practicing chunking.
* **5-Word Challenge (Chunking Mastery):** Designed to push past the 4-chunk ceiling using **2 Pairs + 1 Finisher** or custom visual chaining.

### Mode B: Adaptive Ramp-Up Mode ("Streak Ladder")
* **How It Works:** Starts at **3 words**. Every time you hit a **3-round clean sweep streak**, the ladder steps up by **+1 word** (3 → 4 → 5 → 6+).
* **Grace & Step-Down Mechanic:**
  * Missing 1 word on a round breaks the active streak counter but gives you a **"Second Chance" retry** at the current word count.
  * Missing on the retry (or missing 2+ words) steps the ladder back down by **-1 word** (floor of 3 words) so the player never hits a frustrating brick wall.
* **Goal:** Reach your highest sustainable tier and maintain a multiplier streak at your personal cognitive edge.

### Mode C: Guitar Hero Rhythm Mode ("Note Highway")
* **Visual Presentation:** Words scroll down a 3- or 4-lane highway toward a strike line in time with a steady, low-BPM lo-fi/synth beat.
* **Encoding on the Beat:** As each word crosses the strike line, a pulse/chime triggers—cueing the player to lock in that mental snapshot on the beat (preventing rushing or re-reading).
* **Recall Solo ("Encore Phase"):** After the highway clears and a 4-beat pause ("Say them out loud!"), a reverse-highway or rhythm-prompt bar asks the player to fire back each word on the beat.
* **Scoring & Combos:**
  * **Hit Streaks & Multipliers:** `1x` → `2x` → `4x` → `8x` Overdrive multiplier for consecutive clean rounds.
  * **Timing Bonus:** Extra points for fast, rhythmic recall without hesitation.
  * **Visual Feedback:** Lane sparks, combo meter, and end-of-set accuracy breakdown (Front / Middle / Tail recall percentages).

### Mode D: Zero-Typing / Low-Friction Mode ("Voice & Tap")
Rather than making "no typing" just an easy mode, make **Input Style** a global setting that works across *all* modes—plus a dedicated **Hands-Free Voice Mode**:
* **1. Hands-Free Voice Recognition (Planned; needs a working speech engine):**
  * After the 3-second look-away pause, the mic automatically listens while you **say the words out loud**.
  * Completely eliminates keyboard hunting, spelling anxiety, and visual re-checking.
* **2. Tap-Tile Grid (Zero-Typing Visual Recall):**
  * Presents a grid of 9–12 word tiles (your target words mixed with unrelated distractors). You simply tap your words in order—no keyboard required.
* **3. Fast-Prefix Typing (2–3 Letters):**
  * For desktop keyboard play, typing just the first 2–3 letters (e.g., `pel bur acc gla`) auto-completes and submits the word so your fingers keep up with your brain.

---

## 4. Word Bank & Smart Generator Rules
To keep sessions crisp and prevent artificial mix-ups, the word generator enforces four rules:
1. **High Imageability:** Concrete, visually distinct nouns only (animals, foods, instruments, vehicles, landmarks—e.g., *Penguin, Waffle, Trombone, Glacier*). Abstract nouns (e.g., *Justice, Concept*) are excluded.
2. **Phonetic Filter:** No two words in the same round may share starting consonant clusters or rhyming endings.
3. **Category Diversity:** Each slot pulls from a distinct bucket (e.g., `[Creature] + [Food] + [Object/Instrument] + [Place/Vehicle]`) so words naturally form absurd, memorable scenes.
4. **Session History Cooldown:** Words used in the last 8 rounds are locked out of the pool.

---

## 5. Progression, Stats & Gamification
* **Recall Heatmap:** Tracks accuracy by slot position (**Slot 1, Slot 2, Middle, Tail**) so players can see whether they drop middle items (serial position effect) or tail items (typing interference).
* **Session Fatigue Guard:** Gently suggests a 60-second breather or a drop to 3-Word Mode after 15–20 consecutive sprints if accuracy dips.
* **Daily 3-Minute Warm-Up:** A structured 6-round set (`2x 3-word` → `3x 4-word` → `1x 5-word`) for quick daily cognitive conditioning.

---

## 6. Mode E: Real-Life Practice
Practising a technique on the material you care about is more useful day to day than drilling random words. Gains are still mostly specific to what you practise.

| Drill | What you do | Technique coached |
|---|---|---|
| Names & Faces | Meet 3-6 illustrated characters, recall names later | Link a name to a visible feature |
| Errand List | Study a shopping or to-do list, recall after a delay | Memory palace (method of loci) |
| Instructions | Hear 3-5 steps, then carry them out in order | Picture each action |
| Numbers | Door codes and times (made-up ones only) | Grouping into chunks |

* **Delayed recall:** ask again after 2 minutes of other rounds, then at 1, 3, 7 and 14 days. A miss returns to 1 day. These intervals are a starting point to tune.
* **Recall, not rereading:** always try to answer before the answer is shown.
* **Real-world check:** once a week, record one real task (for example, how many shopping items you remembered without looking). This shows whether the app is helping outside the app.

**Future idea:** a history refresher pack (checked facts, tested with delayed recall). Not in the first version.

## 7. Build Order (MVP)
1. Sprint modes with typing and tap input.
2. Streak Ladder and stats.
3. Delayed recall and Real-Life Practice.
4. Note Highway and voice.
