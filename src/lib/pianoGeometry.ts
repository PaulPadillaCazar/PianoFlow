import type { KeyCount, KeyboardLayout, KeyRect, NoteEvent } from '../types';

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;
const BLACK_SEMITONES = new Set([1, 3, 6, 8, 10]);

export const KEYBOARD_RANGES: Record<KeyCount, { startMidi: number; endMidi: number; label: string }> = {
  61: { startMidi: 36, endMidi: 96, label: '61 Keys (C2–C7)' },
  76: { startMidi: 28, endMidi: 103, label: '76 Keys (E1–G7)' },
  88: { startMidi: 21, endMidi: 108, label: '88 Keys (A0–C8)' },
};

export function isBlackKey(midi: number): boolean {
  return BLACK_SEMITONES.has(((midi % 12) + 12) % 12);
}

export function midiToNoteName(midi: number, includeOctave = true): string {
  const semitone = ((midi % 12) + 12) % 12;
  const octave = Math.floor(midi / 12) - 1;
  return includeOctave ? `${NOTE_NAMES[semitone]}${octave}` : NOTE_NAMES[semitone];
}

/**
 * Computes pixel-exact key coordinates shared by both the 60 FPS waterfall canvas
 * and the interactive 2D piano keyboard.
 */
export function buildKeyboardLayout(
  startMidi: number,
  endMidi: number,
  canvasWidth: number,
): KeyboardLayout {
  const clampedStart = Math.max(21, Math.min(108, startMidi));
  const clampedEnd = Math.max(clampedStart + 11, Math.min(108, endMidi));

  // Count white keys in visible span
  let totalWhiteKeys = 0;
  for (let m = clampedStart; m <= clampedEnd; m++) {
    if (!isBlackKey(m)) totalWhiteKeys++;
  }

  const safeWidth = Math.max(1, canvasWidth);
  const whiteKeyWidth = safeWidth / Math.max(1, totalWhiteKeys);
  const blackKeyWidth = whiteKeyWidth * 0.64;

  const keys: KeyRect[] = [];
  const byMidi = new Map<number, KeyRect>();

  let whiteIndex = 0;

  // First pass: position white keys
  for (let m = clampedStart; m <= clampedEnd; m++) {
    const semitone = ((m % 12) + 12) % 12;
    const octave = Math.floor(m / 12) - 1;
    const black = BLACK_SEMITONES.has(semitone);

    if (!black) {
      const rect: KeyRect = {
        midi: m,
        name: midiToNoteName(m, true),
        octave,
        isBlack: false,
        isC: semitone === 0,
        isF: semitone === 5,
        x: whiteIndex * whiteKeyWidth,
        width: whiteKeyWidth,
      };
      keys.push(rect);
      byMidi.set(m, rect);
      whiteIndex++;
    }
  }

  // Second pass: position black keys around exact white-key boundaries
  for (let m = clampedStart; m <= clampedEnd; m++) {
    const semitone = ((m % 12) + 12) % 12;
    if (!BLACK_SEMITONES.has(semitone)) continue;

    const prevWhite = byMidi.get(m - 1);
    const nextWhite = byMidi.get(m + 1);
    let boundaryX = 0;

    if (prevWhite) {
      boundaryX = prevWhite.x + prevWhite.width;
    } else if (nextWhite) {
      boundaryX = nextWhite.x;
    } else {
      continue;
    }

    // Subtle acoustic piano offset per black key
    let offsetFactor = 0.5;
    if (semitone === 1) offsetFactor = 0.58; // C#
    else if (semitone === 3) offsetFactor = 0.42; // D#
    else if (semitone === 6) offsetFactor = 0.6; // F#
    else if (semitone === 8) offsetFactor = 0.5; // G#
    else if (semitone === 10) offsetFactor = 0.4; // A#

    const rect: KeyRect = {
      midi: m,
      name: midiToNoteName(m, true),
      octave: Math.floor(m / 12) - 1,
      isBlack: true,
      isC: false,
      isF: false,
      x: boundaryX - blackKeyWidth * offsetFactor,
      width: blackKeyWidth,
    };
    keys.push(rect);
    byMidi.set(m, rect);
  }

  // Keep deterministic MIDI sort order
  keys.sort((a, b) => a.midi - b.midi);

  return {
    startMidi: clampedStart,
    endMidi: clampedEnd,
    totalWhiteKeys,
    whiteKeyWidth,
    keys,
    byMidi,
  };
}

/**
 * Computes an ideal 3-octave (36-semitone, C-aligned) focus window for narrow portrait
 * screens based on the active song's melody range and current transpose.
 */
export function computeSmartFocusStartMidi(
  notes: NoteEvent[],
  transpose: number,
  hardwareRange: { startMidi: number; endMidi: number },
): number {
  const maxWindowStart = Math.max(hardwareRange.startMidi, hardwareRange.endMidi - 36);
  if (notes.length === 0) {
    // Default C3–C6 focus (MIDI 48–84)
    return Math.max(hardwareRange.startMidi, Math.min(maxWindowStart, 48));
  }

  let minMidi = 127;
  let maxMidi = 0;
  for (const n of notes) {
    const shifted = n.midi + transpose;
    if (shifted < minMidi) minMidi = shifted;
    if (shifted > maxMidi) maxMidi = shifted;
  }

  const center = (minMidi + maxMidi) / 2;
  // Snap window start to the nearest C below (center - 18)
  const rawStart = Math.floor((center - 18) / 12) * 12;
  // Ensure the lowest note stays visible when the song spans <= 3 octaves
  const adjustedStart =
    maxMidi - minMidi <= 34
      ? Math.floor(Math.max(hardwareRange.startMidi, minMidi - 2) / 12) * 12
      : rawStart;

  return Math.max(hardwareRange.startMidi, Math.min(maxWindowStart, adjustedStart));
}

/**
 * Counts how many notes fall outside the selected physical keyboard range and
 * recommends an octave-aligned transpose to bring them comfortably in range.
 */
export function analyzeRangeFit(
  notes: NoteEvent[],
  transpose: number,
  keyCount: KeyCount,
): { outOfRangeCount: number; suggestedTranspose: number } {
  const { startMidi, endMidi } = KEYBOARD_RANGES[keyCount];
  if (notes.length === 0) {
    return { outOfRangeCount: 0, suggestedTranspose: transpose };
  }

  let outOfRangeCount = 0;
  let rawMin = 127;
  let rawMax = 0;

  for (const n of notes) {
    if (n.midi < rawMin) rawMin = n.midi;
    if (n.midi > rawMax) rawMax = n.midi;
    const shifted = n.midi + transpose;
    if (shifted < startMidi || shifted > endMidi) {
      outOfRangeCount++;
    }
  }

  // Test octave shifts (-24, -12, 0, +12, +24) to find best fit closest to 0
  const candidates = [0, -12, 12, -24, 24];
  let bestShift = 0;
  let bestMisses = Infinity;
  for (const shift of candidates) {
    let misses = 0;
    for (const n of notes) {
      const m = n.midi + shift;
      if (m < startMidi || m > endMidi) misses++;
    }
    if (misses < bestMisses) {
      bestMisses = misses;
      bestShift = shift;
    }
  }

  return { outOfRangeCount, suggestedTranspose: bestShift };
}
