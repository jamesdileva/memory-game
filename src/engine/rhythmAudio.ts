export const DEFAULT_BPM = 85;
export const MIN_BPM = 70;
export const MAX_BPM = 110;
export const BEATS_PER_WORD = 3;
export const LOOK_AWAY_BEATS = 4;

export const PAR_RECALL_MS_PER_WORD = 1500;
export const TIMING_BONUS_PER_BEAT = 5;
export const MAX_TIMING_BONUS_BEATS = 8;

export const CHIME_PEAK = 0.22;
export const CHIME_ATTACK_S = 0.012;
export const CHIME_DECAY_S = 0.35;

const PENTATONIC_FREQS = [523.25, 587.33, 659.25, 783.99];

export interface HighwayTimeline {
  bpm: number;
  beatMs: number;
  wordDurationMs: number;
  studyMs: number;
  bridgeMs: number;
  totalMs: number;
  strikeTimesMs: number[];
  laneCount: number;
}

export function clampBpm(bpm: number): number {
  if (!Number.isFinite(bpm)) return DEFAULT_BPM;
  return Math.min(MAX_BPM, Math.max(MIN_BPM, Math.round(bpm)));
}

export function beatMs(bpm: number): number {
  return 60000 / clampBpm(bpm);
}

export function wordDurationMs(bpm: number): number {
  return BEATS_PER_WORD * beatMs(bpm);
}

export function laneForIndex(index: number, laneCount: number): number {
  const lanes = Math.max(1, Math.round(laneCount));
  return ((Math.round(index) % lanes) + lanes) % lanes;
}

export function buildTimeline(
  wordCount: number,
  bpm = DEFAULT_BPM,
  laneCount = 3,
): HighwayTimeline {
  const count = Math.max(1, Math.round(wordCount));
  const beats = beatMs(bpm);
  const wordMs = BEATS_PER_WORD * beats;
  const studyMs = count * wordMs;
  const bridgeMs = LOOK_AWAY_BEATS * beats;
  return {
    bpm: clampBpm(bpm),
    beatMs: beats,
    wordDurationMs: wordMs,
    studyMs,
    bridgeMs,
    totalMs: studyMs + bridgeMs,
    strikeTimesMs: Array.from({ length: count }, (_, i) => (i + 1) * wordMs),
    laneCount: Math.max(1, Math.round(laneCount)),
  };
}

export function strikeFrequencyHz(laneIndex: number): number {
  return PENTATONIC_FREQS[laneForIndex(laneIndex, PENTATONIC_FREQS.length)];
}

export function createAudioContext(): AudioContext | null {
  if (typeof AudioContext !== "function") {
    return null;
  }
  try {
    return new AudioContext();
  } catch {
    return null;
  }
}

export function playStrikeChime(
  ctx: AudioContext,
  when?: number,
  freqHz?: number,
): void {
  const startAt = when ?? ctx.currentTime;
  const freq = freqHz ?? PENTATONIC_FREQS[0];
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(freq, startAt);
  gain.gain.setValueAtTime(0.0001, startAt);
  gain.gain.exponentialRampToValueAtTime(CHIME_PEAK, startAt + CHIME_ATTACK_S);
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + CHIME_DECAY_S);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(startAt);
  osc.stop(startAt + CHIME_DECAY_S + 0.05);
}

export function computeTimingBonus(
  recallMs: number | null,
  wordCount: number,
  bpm = DEFAULT_BPM,
): number {
  if (recallMs === null || !Number.isFinite(recallMs)) return 0;
  const par = Math.max(1, Math.round(wordCount)) * PAR_RECALL_MS_PER_WORD;
  const savedMs = par - Math.max(0, recallMs);
  if (savedMs <= 0) return 0;
  const savedBeats = Math.floor(savedMs / beatMs(bpm));
  return Math.min(savedBeats, MAX_TIMING_BONUS_BEATS) * TIMING_BONUS_PER_BEAT;
}