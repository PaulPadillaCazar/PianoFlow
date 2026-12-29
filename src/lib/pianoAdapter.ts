import type {
  EasyLeftStyle,
  HandType,
  NoteEvent,
  Song,
  SongAdapterConfig,
  TrackRole,
  WrittenChordEvent,
} from '../types';
import { analyzeSongChords, buildChordSpansFromWrittenChords } from './chordAnalyzer';

function hasExplicitPianoHandTracks(song: Song): boolean {
  if (!song.tracks || song.tracks.length !== 2) return false;
  const isRightName = (name: string) => /\b(right(\s*hand)?|rh)\b/i.test(name);
  const isLeftName = (name: string) => /\b(left(\s*hand)?|lh)\b/i.test(name);
  const [t0, t1] = song.tracks;
  return (
    (isRightName(t0.name) && isLeftName(t1.name)) ||
    (isRightName(t1.name) && isLeftName(t0.name))
  );
}

export function getDefaultAdapterConfig(song: Song): SongAdapterConfig {
  const trackRoles: Record<number, TrackRole> = {};
  if (song.tracks) {
    for (const tr of song.tracks) {
      trackRoles[tr.trackIndex] = tr.defaultRole;
    }
  }
  const hasSeparatedHands =
    (song.source === 'musicxml' && song.hasLeftHand) ||
    (song.source === 'midi' && song.hasLeftHand && hasExplicitPianoHandTracks(song));
  return {
    // Two-hand MusicXML and explicit RH/LH multi-track MIDIs open ready in Original mode
    mode: hasSeparatedHands ? 'original' : 'melody',
    easyLeftStyle: 'bass',
    trackRoles,
  };
}

/**
 * Resolves raw song notes into active unmuted notes respecting per-track role assignments
 * (or Middle-C split for single-track MIDIs).
 */
function resolveActiveTrackNotes(
  song: Song,
  config: SongAdapterConfig,
  splitMidiNote: number,
): NoteEvent[] {
  const hasMultipleTracks = Boolean(song.tracks && song.tracks.length >= 2);
  if (!hasMultipleTracks) {
    // Single-track MIDI or built-in starter melody
    if (song.source === 'built-in') return song.notes;
    // Allow muting even a 1-track MIDI if user explicitly muted it
    const singleTrackIndex = song.tracks?.[0]?.trackIndex;
    if (singleTrackIndex !== undefined && config.trackRoles[singleTrackIndex] === 'mute') {
      return [];
    }
    return song.notes.map((n) => ({
      ...n,
      hand: (n.midi >= splitMidiNote ? 'right' : 'left') as HandType,
    }));
  }

  const roleLookup = new Map<number, TrackRole>();
  for (const tr of song.tracks!) {
    roleLookup.set(tr.trackIndex, config.trackRoles[tr.trackIndex] ?? tr.defaultRole);
  }

  const active: NoteEvent[] = [];
  for (const n of song.notes) {
    const role =
      n.trackIndex !== undefined ? (roleLookup.get(n.trackIndex) ?? 'right') : 'right';
    if (role === 'mute') continue;
    active.push({
      ...n,
      hand: role === 'left' ? 'left' : 'right',
    });
  }
  return active;
}

/**
 * Skyline Melody Extractor:
 * Isolates the clean top singing melody line from busy single-track or multi-voice MIDIs.
 * Removes buried inner chord notes, duplicate octaves, and ultra-short grace-note clutter.
 */
export function extractSkylineMelody(sourceNotes: NoteEvent[]): NoteEvent[] {
  if (sourceNotes.length === 0) return [];

  // Prefer notes assigned to Right Hand; fall back to all active notes if user only enabled Left Hand
  const rightNotes = sourceNotes.filter((n) => n.hand === 'right');
  const candidates = rightNotes.length > 0 ? rightNotes : sourceNotes;

  // Sort chronologically, highest pitch first on ties
  const sorted = [...candidates].sort((a, b) => a.startMs - b.startMs || b.midi - a.midi);

  // Step 1: Group near-simultaneous onsets (within 48ms chord-roll window) and keep the top voice
  const onsetWindowMs = 48;
  const skylineRaw: NoteEvent[] = [];
  let i = 0;

  while (i < sorted.length) {
    const groupStart = sorted[i].startMs;
    let best = sorted[i];
    let j = i + 1;

    while (j < sorted.length && sorted[j].startMs - groupStart <= onsetWindowMs) {
      const candidate = sorted[j];
      const bestDur = best.endMs - best.startMs;
      const candDur = candidate.endMs - candidate.startMs;

      // Pick the highest pitch; ignore sub-55ms grace blip if a fuller note sits right next to it
      if (candidate.midi > best.midi && (candDur >= 55 || bestDur < 55)) {
        best = candidate;
      } else if (bestDur < 55 && candDur >= 80 && candidate.midi >= best.midi - 5) {
        best = candidate;
      }
      j++;
    }

    skylineRaw.push({ ...best, hand: 'right' });
    i = j;
  }

  // Step 2: Enforce clean monophonic readability (trim or drop lower inner-voice notes that enter
  // *underneath* an already-sustaining higher melody note)
  const cleanMelody: NoteEvent[] = [];

  for (const note of skylineRaw) {
    const prev = cleanMelody[cleanMelody.length - 1];
    if (!prev) {
      cleanMelody.push({ ...note, id: `mel-${note.id}` });
      continue;
    }

    // If a lower inner harmony note starts while a significantly higher melody note is still ringing,
    // skip it unless the higher note is nearly finished
    const prevRemaining = prev.endMs - note.startMs;
    if (note.midi < prev.midi - 2 && prevRemaining > 140 && note.endMs <= prev.endMs + 40) {
      continue;
    }

    // Trim previous note cleanly so consecutive melody bars never visually overlap
    if (prev.endMs > note.startMs - 24) {
      prev.endMs = Math.max(prev.startMs + 65, note.startMs - 24);
    }

    cleanMelody.push({ ...note, id: `mel-${note.id}` });
  }

  return cleanMelody;
}

/**
 * Generates a comfortable, beginner-friendly Left-Hand accompaniment (C2–B3)
 * derived directly from the song's harmonic chord progression.
 */
export function generateEasyLeftHand(
  harmonySourceNotes: NoteEvent[],
  melodyNotes: NoteEvent[],
  bpm: number,
  timeSignature: [number, number],
  style: EasyLeftStyle,
  writtenChords?: WrittenChordEvent[],
  durationMs?: number,
): NoteEvent[] {
  if (melodyNotes.length === 0) return [];

  // Prefer exact written MusicXML chord symbols when present, else analyze all active tracks
  const chordSpans =
    writtenChords && writtenChords.length > 0
      ? buildChordSpansFromWrittenChords(
          writtenChords,
          durationMs ?? melodyNotes[melodyNotes.length - 1].endMs + 1000,
          0,
        )
      : analyzeSongChords(
          harmonySourceNotes.length > 0 ? harmonySourceNotes : melodyNotes,
          bpm,
          timeSignature,
          0,
        );
  if (chordSpans.length === 0) return [];

  const msPerBeat = 60000 / Math.max(40, bpm);
  const beatsPerBar = Math.max(2, timeSignature[0] || 4);
  const barMs = msPerBeat * beatsPerBar;
  const leadInMs = 1200;

  const firstMelodyMs = melodyNotes[0].startMs;
  const lastMelodyEndMs = melodyNotes.reduce((max, n) => Math.max(max, n.endMs), 0);

  const generated: NoteEvent[] = [];
  let prevBassMidi = 48; // Anchor gently near C3
  let prevChordCenter = 53; // Anchor close-voiced triads near F3

  const findSpanAt = (t: number) =>
    chordSpans.find((sp) => t >= sp.startMs - 40 && t < sp.endMs) ?? null;

  const totalBars = Math.max(1, Math.ceil((lastMelodyEndMs - leadInMs + 50) / barMs));

  for (let bar = 0; bar < totalBars; bar++) {
    const startMs = Math.round(leadInMs + bar * barMs);
    const endMs = Math.round(startMs + barMs - Math.min(80, barMs * 0.06));
    if (endMs < firstMelodyMs || startMs > lastMelodyEndMs - 100) continue;

    // Only play accompaniment on bars that actually contain melody activity
    const barMelody = melodyNotes.filter((n) => n.endMs > startMs && n.startMs < startMs + barMs);
    if (barMelody.length === 0) continue;

    const span = findSpanAt(startMs + 20);
    if (!span) continue;

    const lowestMelodyInBar = barMelody.reduce((min, n) => Math.min(min, n.midi), 127);
    // Keep Left Hand strictly below the Right-Hand melody so hands never collide
    const ceilingMidi = Math.min(60, lowestMelodyInBar - 3);

    if (style === 'bass') {
      // Choose the chord root octave inside C2 (36) .. G3 (55) closest to previous bass note
      const candidates: number[] = [];
      for (let oct = 2; oct <= 4; oct++) {
        const m = (oct + 1) * 12 + span.rootPc;
        if (m >= 36 && m <= Math.min(55, ceilingMidi)) {
          candidates.push(m);
        }
      }
      if (candidates.length === 0) {
        candidates.push(Math.max(36, 36 + span.rootPc));
      }

      let bestBass = candidates[0];
      let bestDist = Infinity;
      for (const c of candidates) {
        const d = Math.abs(c - prevBassMidi);
        if (d < bestDist) {
          bestDist = d;
          bestBass = c;
        }
      }
      prevBassMidi = bestBass;

      generated.push({
        id: `easy-lh-bass-${bar}`,
        midi: bestBass,
        startMs,
        endMs: Math.max(startMs + 220, endMs),
        velocity: 0.64,
        hand: 'left',
      });
    } else {
      // 'chords' style: build a close-voiced 3-note triad (root/1st/2nd inversion)
      // inside C3..B3 (48..59) or slightly lower if melody dips low
      const thirdInterval = span.quality === 'min' ? 3 : 4;
      const fifthInterval = 7;

      const baseRoot = 48 + span.rootPc; // C3..B3
      const inversions: number[][] = [
        // Root position
        [baseRoot, baseRoot + thirdInterval, baseRoot + fifthInterval],
        // 1st inversion
        [baseRoot + thirdInterval - 12, baseRoot + fifthInterval - 12, baseRoot],
        // 2nd inversion
        [baseRoot + fifthInterval - 12, baseRoot, baseRoot + thirdInterval],
        // Lower root position (C2..B2 octave) if melody sits low around C4
        [baseRoot - 12, baseRoot - 12 + thirdInterval, baseRoot - 12 + fifthInterval],
      ];

      // Filter inversions that sit comfortably in 36..ceilingMidi
      const valid = inversions.filter(
        (triad) => triad[0] >= 36 && triad[triad.length - 1] <= ceilingMidi,
      );

      let chosen: number[];
      if (valid.length > 0) {
        // Pick inversion closest to previous chord center for smooth minimal hand movement
        chosen = valid[0];
        let bestDist = Infinity;
        for (const triad of valid) {
          const center = (triad[0] + triad[triad.length - 1]) / 2;
          const dist = Math.abs(center - prevChordCenter);
          if (dist < bestDist) {
            bestDist = dist;
            chosen = triad;
          }
        }
      } else {
        // Fallback: clean 2-note open fifth shell below the melody
        const rootLow = Math.max(36, Math.min(ceilingMidi - 7, 36 + span.rootPc));
        chosen = [rootLow, rootLow + fifthInterval];
      }

      prevChordCenter = (chosen[0] + chosen[chosen.length - 1]) / 2;

      chosen.forEach((midi, idx) => {
        generated.push({
          id: `easy-lh-chord-${bar}-${idx}`,
          midi,
          startMs,
          endMs: Math.max(startMs + 220, endMs),
          velocity: 0.6,
          hand: 'left',
        });
      });
    }
  }

  return generated;
}

export interface AdaptedSongResult {
  notes: NoteEvent[];
  hasLeftHand: boolean;
  harmonyReferenceNotes: NoteEvent[];
}

/**
 * Non-destructive live adapter turning any Song + Track assignments into playable notes
 * for Melody, Easy Two-Hand (Bass or Simple Chords), or Original mode.
 */
export function buildAdaptedNotes(
  song: Song,
  config: SongAdapterConfig,
  splitMidiNote: number,
): AdaptedSongResult {
  const activeTrackNotes = resolveActiveTrackNotes(song, config, splitMidiNote);

  if (config.mode === 'original') {
    const hasLeftHand = activeTrackNotes.some((n) => n.hand === 'left');
    return {
      notes: activeTrackNotes,
      hasLeftHand,
      harmonyReferenceNotes: activeTrackNotes,
    };
  }

  // Built-in starter songs are already clean single-line melodies; uploaded MIDIs run through Skyline
  const melodyNotes =
    song.source === 'built-in'
      ? activeTrackNotes.map((n) => ({ ...n, hand: 'right' as const }))
      : extractSkylineMelody(activeTrackNotes);

  if (config.mode === 'melody') {
    return {
      notes: melodyNotes,
      hasLeftHand: false,
      harmonyReferenceNotes: activeTrackNotes,
    };
  }

  // Easy Two-Hand Mode: clean Skyline RH melody + synthesized comfortable LH Bass/Chords
  const easyLeftNotes = generateEasyLeftHand(
    activeTrackNotes,
    melodyNotes,
    song.bpm,
    song.timeSignature,
    config.easyLeftStyle,
    song.writtenChords,
    song.durationMs,
  );

  const combined = [...melodyNotes, ...easyLeftNotes].sort(
    (a, b) => a.startMs - b.startMs || a.midi - b.midi,
  );

  return {
    notes: combined,
    hasLeftHand: easyLeftNotes.length > 0,
    harmonyReferenceNotes: activeTrackNotes,
  };
}
