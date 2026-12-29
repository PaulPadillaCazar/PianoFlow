import type { NoteEvent, WrittenChordEvent } from '../types';

export interface ChordPaletteEntry {
  whiteTop: string;
  whiteBottom: string;
  whiteActive: string;
  blackTop: string;
  blackBottom: string;
  blackActive: string;
  rim: string;
  glow: string;
  spark: string;
  keyTop: string;
  keyMid: string;
  keyBottom: string;
  previewRgb: string; // "r, g, b" for smooth alpha pre-lighting on keys
  labelText: string;
}

/**
 * Curated dark-studio harmonic color palette (6 distinct, calm, high-contrast tones).
 * Deterministic per root pitch class so returning chords always share the same visual identity.
 */
export const CHORD_PALETTE: ChordPaletteEntry[] = [
  // 0: Sky Cyan
  {
    whiteTop: '#0ea5e9',
    whiteBottom: '#38bdf8',
    whiteActive: '#bae6fd',
    blackTop: '#0284c7',
    blackBottom: '#0ea5e9',
    blackActive: '#7dd3fc',
    rim: 'rgba(186, 230, 253, 0.42)',
    glow: 'rgba(56, 189, 248, 0.72)',
    spark: '#7dd3fc',
    keyTop: '#7dd3fc',
    keyMid: '#38bdf8',
    keyBottom: '#0284c7',
    previewRgb: '56, 189, 248',
    labelText: '#7dd3fc',
  },
  // 1: Emerald Mint
  {
    whiteTop: '#059669',
    whiteBottom: '#34d399',
    whiteActive: '#a7f3d0',
    blackTop: '#047857',
    blackBottom: '#10b981',
    blackActive: '#6ee7b7',
    rim: 'rgba(167, 243, 208, 0.42)',
    glow: 'rgba(52, 211, 153, 0.72)',
    spark: '#6ee7b7',
    keyTop: '#6ee7b7',
    keyMid: '#34d399',
    keyBottom: '#059669',
    previewRgb: '52, 211, 153',
    labelText: '#6ee7b7',
  },
  // 2: Warm Amber
  {
    whiteTop: '#d97706',
    whiteBottom: '#fbbf24',
    whiteActive: '#fde68a',
    blackTop: '#b45309',
    blackBottom: '#f59e0b',
    blackActive: '#fcd34d',
    rim: 'rgba(253, 230, 138, 0.42)',
    glow: 'rgba(251, 191, 36, 0.72)',
    spark: '#fcd34d',
    keyTop: '#fde68a',
    keyMid: '#fbbf24',
    keyBottom: '#d97706',
    previewRgb: '251, 191, 36',
    labelText: '#fcd34d',
  },
  // 3: Soft Violet
  {
    whiteTop: '#7c3aed',
    whiteBottom: '#a78bfa',
    whiteActive: '#ddd6fe',
    blackTop: '#6d28d9',
    blackBottom: '#8b5cf6',
    blackActive: '#c4b5fd',
    rim: 'rgba(221, 214, 254, 0.42)',
    glow: 'rgba(167, 139, 250, 0.72)',
    spark: '#c4b5fd',
    keyTop: '#c4b5fd',
    keyMid: '#a78bfa',
    keyBottom: '#7c3aed',
    previewRgb: '167, 139, 250',
    labelText: '#c4b5fd',
  },
  // 4: Coral Rose
  {
    whiteTop: '#e11d48',
    whiteBottom: '#fb7185',
    whiteActive: '#fecdd3',
    blackTop: '#be123c',
    blackBottom: '#f43f5e',
    blackActive: '#fda4af',
    rim: 'rgba(254, 205, 211, 0.42)',
    glow: 'rgba(251, 113, 133, 0.72)',
    spark: '#fda4af',
    keyTop: '#fda4af',
    keyMid: '#fb7185',
    keyBottom: '#e11d48',
    previewRgb: '251, 113, 133',
    labelText: '#fda4af',
  },
  // 5: Ocean Teal
  {
    whiteTop: '#0d9488',
    whiteBottom: '#2dd4bf',
    whiteActive: '#99f6e4',
    blackTop: '#0f766e',
    blackBottom: '#14b8a6',
    blackActive: '#5eead4',
    rim: 'rgba(153, 246, 228, 0.42)',
    glow: 'rgba(45, 212, 191, 0.72)',
    spark: '#5eead4',
    keyTop: '#5eead4',
    keyMid: '#2dd4bf',
    keyBottom: '#0d9488',
    previewRgb: '45, 212, 191',
    labelText: '#5eead4',
  },
];

// Classic mode palettes (Right Hand Cyan, Left Hand Amber)
export const CLASSIC_RIGHT_PALETTE: ChordPaletteEntry = CHORD_PALETTE[0];
export const CLASSIC_LEFT_PALETTE: ChordPaletteEntry = {
  whiteTop: '#ea580c',
  whiteBottom: '#fb923c',
  whiteActive: '#fde68a',
  blackTop: '#c2410c',
  blackBottom: '#f59e0b',
  blackActive: '#fed7aa',
  rim: 'rgba(254, 215, 170, 0.4)',
  glow: 'rgba(251, 146, 60, 0.7)',
  spark: '#fdba74',
  keyTop: '#fed7aa',
  keyMid: '#fb923c',
  keyBottom: '#ea580c',
  previewRgb: '251, 146, 60',
  labelText: '#fdba74',
};

const ROOT_LABELS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'] as const;

// Map each of the 12 pitch classes around the circle of fifths to 6 well-separated palette hues
// so common neighboring chords (I - IV - V - vi) always receive distinct colors!
const PC_TO_PALETTE_INDEX: readonly number[] = [
  0, // C  -> Sky Cyan
  3, // C# -> Violet
  5, // D  -> Teal
  2, // Eb -> Amber
  4, // E  -> Coral Rose
  1, // F  -> Emerald Mint
  0, // F# -> Sky Cyan
  2, // G  -> Warm Amber
  4, // Ab -> Coral Rose
  3, // A  -> Soft Violet
  5, // Bb -> Ocean Teal
  1, // B  -> Emerald Mint
];

export interface ChordSpan {
  startMs: number;
  endMs: number;
  label: string;
  rootPc: number;
  quality: 'maj' | 'min';
  palette: ChordPaletteEntry;
}

/**
 * Converts written MusicXML <harmony> symbols into transposed ChordSpans for exact Chord Colors
 * and Easy Left Hand accompaniment.
 */
export function buildChordSpansFromWrittenChords(
  writtenChords: WrittenChordEvent[],
  durationMs: number,
  transpose: number,
): ChordSpan[] {
  if (writtenChords.length === 0) return [];

  const spans: ChordSpan[] = [];
  for (let i = 0; i < writtenChords.length; i++) {
    const ch = writtenChords[i];
    const nextStart = i + 1 < writtenChords.length ? writtenChords[i + 1].startMs : durationMs;
    const endMs = Math.max(ch.startMs + 200, nextStart);

    const transposedRoot = (((ch.rootPc + transpose) % 12) + 12) % 12;
    const rootName = ROOT_LABELS[transposedRoot];
    let label = `${rootName}${ch.suffix}`;
    if (ch.bassPc !== undefined) {
      const transposedBass = (((ch.bassPc + transpose) % 12) + 12) % 12;
      if (transposedBass !== transposedRoot) {
        label = `${label}/${ROOT_LABELS[transposedBass]}`;
      }
    }

    const paletteIndex = PC_TO_PALETTE_INDEX[transposedRoot] ?? 0;
    const last = spans[spans.length - 1];
    if (last && last.label === label && Math.abs(last.endMs - ch.startMs) <= 25) {
      last.endMs = endMs;
    } else {
      spans.push({
        startMs: ch.startMs,
        endMs,
        label,
        rootPc: transposedRoot,
        quality: ch.quality,
        palette: CHORD_PALETTE[paletteIndex],
      });
    }
  }

  return spans;
}

/**
 * Detects measure-by-measure harmonic chords from either multi-note chords or single-line melodies.
 * Consecutive identical chords are merged into clean spans for readability on the waterfall.
 */
export function analyzeSongChords(
  notes: NoteEvent[],
  bpm: number,
  timeSignature: [number, number],
  transpose: number,
): ChordSpan[] {
  if (notes.length === 0) return [];

  const msPerBeat = 60000 / Math.max(40, bpm);
  const beatsPerBar = Math.max(2, timeSignature[0] || 4);
  const barMs = msPerBeat * beatsPerBar;
  const leadInMs = 1200;

  let maxEndMs = 0;
  for (const n of notes) {
    if (n.endMs > maxEndMs) maxEndMs = n.endMs;
  }

  const totalBars = Math.max(1, Math.ceil((maxEndMs - leadInMs + 200) / barMs));
  const rawSpans: ChordSpan[] = [];
  let prevRoot = -1;
  let prevQuality: 'maj' | 'min' = 'maj';

  for (let bar = 0; bar < totalBars; bar++) {
    const startMs = Math.round(leadInMs + bar * barMs);
    const endMs = Math.round(startMs + barMs);

    // Gather pitch-class weights inside this bar
    const weights = new Float64Array(12);
    let hasNotes = false;

    for (const n of notes) {
      if (n.endMs <= startMs || n.startMs >= endMs) continue;
      hasNotes = true;
      const pc = (((n.midi + transpose) % 12) + 12) % 12;
      const overlap = Math.min(n.endMs, endMs) - Math.max(n.startMs, startMs);
      const durWeight = Math.max(0.25, overlap / msPerBeat);

      // Notes starting near beat 1 or the midpoint of the bar carry stronger harmonic weight
      const beatInBar = (n.startMs - startMs) / msPerBeat;
      const isStrongBeat = Math.abs(beatInBar) < 0.2 || Math.abs(beatInBar - beatsPerBar / 2) < 0.2;
      const handWeight = n.hand === 'left' ? 1.55 : 1.0;

      weights[pc] += durWeight * (isStrongBeat ? 1.45 : 1.0) * handWeight;
    }

    if (!hasNotes) continue;

    // Score all 24 major & minor triads
    let bestScore = -Infinity;
    let bestRoot = 0;
    let bestQuality: 'maj' | 'min' = 'maj';

    for (let root = 0; root < 12; root++) {
      const fifth = (root + 7) % 12;
      for (const quality of ['maj', 'min'] as const) {
        const third = (root + (quality === 'maj' ? 4 : 3)) % 12;
        const chordTones = new Set([root, third, fifth]);

        let score = weights[root] * 1.35 + weights[third] * 1.15 + weights[fifth] * 0.95;

        // Penalize strong non-chord tones so melody fits cleanly into the implied triad
        for (let pc = 0; pc < 12; pc++) {
          if (!chordTones.has(pc) && weights[pc] > 0) {
            score -= weights[pc] * 0.45;
          }
        }

        // Small harmonic continuity bonus so adjacent identical measures stay stable
        if (root === prevRoot && quality === prevQuality) {
          score += 0.22;
        }

        if (score > bestScore) {
          bestScore = score;
          bestRoot = root;
          bestQuality = quality;
        }
      }
    }

    prevRoot = bestRoot;
    prevQuality = bestQuality;

    const label = `${ROOT_LABELS[bestRoot]}${bestQuality === 'min' ? 'm' : ''}`;
    const paletteIndex = PC_TO_PALETTE_INDEX[bestRoot] ?? 0;

    rawSpans.push({
      startMs,
      endMs,
      label,
      rootPc: bestRoot,
      quality: bestQuality,
      palette: CHORD_PALETTE[paletteIndex],
    });
  }

  // Merge consecutive identical chords so chord labels appear cleanly on changes
  const merged: ChordSpan[] = [];
  for (const span of rawSpans) {
    const last = merged[merged.length - 1];
    if (last && last.label === span.label && Math.abs(last.endMs - span.startMs) <= 20) {
      last.endMs = span.endMs;
    } else {
      merged.push({ ...span });
    }
  }

  return merged;
}

export function findChordForTime(spans: ChordSpan[], timeMs: number): ChordSpan | null {
  if (spans.length === 0) return null;
  for (let i = 0; i < spans.length; i++) {
    const sp = spans[i];
    if (timeMs >= sp.startMs - 40 && timeMs < sp.endMs) {
      return sp;
    }
  }
  return spans[0];
}
