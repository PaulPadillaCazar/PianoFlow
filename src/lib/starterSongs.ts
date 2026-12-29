import type { NoteEvent, Song } from '../types';

interface BeatNote {
  midi: number;
  beat: number; // 0-indexed quarter-note beat
  dur: number; // duration in quarter-note beats
  vel?: number;
}

function buildMelodySong(params: {
  id: string;
  title: string;
  subtitle: string;
  bpm: number;
  timeSignature?: [number, number];
  sequence: BeatNote[];
}): Song {
  const msPerBeat = 60000 / params.bpm;
  const leadInMs = 1200; // 1.2s visual preparation before first note crosses hit line

  let maxEndMs = 0;
  const notes: NoteEvent[] = params.sequence.map((item, idx) => {
    const startMs = Math.round(leadInMs + item.beat * msPerBeat);
    // Trim 8% off end so repeated notes have clean visual separation on the waterfall
    const rawDurMs = item.dur * msPerBeat;
    const gapMs = Math.min(45, rawDurMs * 0.08);
    const endMs = Math.round(startMs + Math.max(90, rawDurMs - gapMs));
    if (endMs > maxEndMs) maxEndMs = endMs;
    return {
      id: `${params.id}-${idx}`,
      midi: item.midi,
      startMs,
      endMs,
      velocity: item.vel ?? 0.78,
      hand: 'right',
    };
  });

  return {
    id: params.id,
    title: params.title,
    subtitle: params.subtitle,
    source: 'built-in',
    bpm: params.bpm,
    timeSignature: params.timeSignature ?? [4, 4],
    durationMs: maxEndMs + 1600,
    hasLeftHand: false,
    notes,
    createdAt: 1,
  };
}

// MIDI helpers: C4=60, D4=62, E4=64, F4=65, F#4=66, G4=67, A4=69, Bb4=70, B4=71,
// C5=72, C#5=73, D5=74, D#5=75, E5=76, F5=77, F#5=78, G5=79, A5=81

const FOREST_PATH_MELODY: BeatNote[] = [
  // Whimsical, upbeat anime-inspired forest stroll melody in F major (F4–F5)
  // Phrase 1 (bars 1-4)
  { midi: 65, beat: 0, dur: 0.5 },
  { midi: 67, beat: 0.5, dur: 0.5 },
  { midi: 69, beat: 1, dur: 0.5 },
  { midi: 70, beat: 1.5, dur: 0.5 },
  { midi: 72, beat: 2, dur: 1 },
  { midi: 69, beat: 3, dur: 1 },

  { midi: 65, beat: 4, dur: 1 },
  { midi: 72, beat: 5, dur: 1 },
  { midi: 70, beat: 6, dur: 1.5 },
  { midi: 69, beat: 7.5, dur: 0.5 },

  { midi: 67, beat: 8, dur: 1 },
  { midi: 69, beat: 9, dur: 0.5 },
  { midi: 70, beat: 9.5, dur: 0.5 },
  { midi: 72, beat: 10, dur: 1 },
  { midi: 74, beat: 11, dur: 1 },

  { midi: 72, beat: 12, dur: 2 },
  { midi: 69, beat: 14, dur: 1.5 },

  // Phrase 2 (bars 5-8)
  { midi: 74, beat: 16, dur: 0.5 },
  { midi: 76, beat: 16.5, dur: 0.5 },
  { midi: 77, beat: 17, dur: 1 },
  { midi: 74, beat: 18, dur: 1 },
  { midi: 72, beat: 19, dur: 1 },

  { midi: 69, beat: 20, dur: 0.5 },
  { midi: 70, beat: 20.5, dur: 0.5 },
  { midi: 72, beat: 21, dur: 1 },
  { midi: 69, beat: 22, dur: 1 },
  { midi: 67, beat: 23, dur: 1 },

  { midi: 65, beat: 24, dur: 0.5 },
  { midi: 67, beat: 24.5, dur: 0.5 },
  { midi: 69, beat: 25, dur: 1 },
  { midi: 72, beat: 26, dur: 1 },
  { midi: 67, beat: 27, dur: 1 },

  { midi: 65, beat: 28, dur: 3 },

  // B Section — cheerful bounce (bars 9-12)
  { midi: 70, beat: 32, dur: 1 },
  { midi: 70, beat: 33, dur: 0.5 },
  { midi: 72, beat: 33.5, dur: 0.5 },
  { midi: 74, beat: 34, dur: 1 },
  { midi: 70, beat: 35, dur: 1 },

  { midi: 69, beat: 36, dur: 1 },
  { midi: 69, beat: 37, dur: 0.5 },
  { midi: 70, beat: 37.5, dur: 0.5 },
  { midi: 72, beat: 38, dur: 2 },

  { midi: 67, beat: 40, dur: 1 },
  { midi: 69, beat: 41, dur: 1 },
  { midi: 70, beat: 42, dur: 1 },
  { midi: 72, beat: 43, dur: 1 },

  { midi: 74, beat: 44, dur: 1.5 },
  { midi: 72, beat: 45.5, dur: 0.5 },
  { midi: 72, beat: 46, dur: 1.5 },

  // Finale cadence (bars 13-16)
  { midi: 77, beat: 48, dur: 1 },
  { midi: 76, beat: 49, dur: 0.5 },
  { midi: 74, beat: 49.5, dur: 0.5 },
  { midi: 72, beat: 50, dur: 1 },
  { midi: 69, beat: 51, dur: 1 },

  { midi: 70, beat: 52, dur: 1 },
  { midi: 69, beat: 53, dur: 0.5 },
  { midi: 67, beat: 53.5, dur: 0.5 },
  { midi: 65, beat: 54, dur: 1 },
  { midi: 67, beat: 55, dur: 1 },

  { midi: 69, beat: 56, dur: 1 },
  { midi: 72, beat: 57, dur: 1 },
  { midi: 74, beat: 58, dur: 1 },
  { midi: 76, beat: 59, dur: 1 },

  { midi: 77, beat: 60, dur: 3.5 },
];

const ODE_TO_JOY_MELODY: BeatNote[] = [
  // Bars 1-4
  { midi: 64, beat: 0, dur: 1 },
  { midi: 64, beat: 1, dur: 1 },
  { midi: 65, beat: 2, dur: 1 },
  { midi: 67, beat: 3, dur: 1 },

  { midi: 67, beat: 4, dur: 1 },
  { midi: 65, beat: 5, dur: 1 },
  { midi: 64, beat: 6, dur: 1 },
  { midi: 62, beat: 7, dur: 1 },

  { midi: 60, beat: 8, dur: 1 },
  { midi: 60, beat: 9, dur: 1 },
  { midi: 62, beat: 10, dur: 1 },
  { midi: 64, beat: 11, dur: 1 },

  { midi: 64, beat: 12, dur: 1.5 },
  { midi: 62, beat: 13.5, dur: 0.5 },
  { midi: 62, beat: 14, dur: 2 },

  // Bars 5-8
  { midi: 64, beat: 16, dur: 1 },
  { midi: 64, beat: 17, dur: 1 },
  { midi: 65, beat: 18, dur: 1 },
  { midi: 67, beat: 19, dur: 1 },

  { midi: 67, beat: 20, dur: 1 },
  { midi: 65, beat: 21, dur: 1 },
  { midi: 64, beat: 22, dur: 1 },
  { midi: 62, beat: 23, dur: 1 },

  { midi: 60, beat: 24, dur: 1 },
  { midi: 60, beat: 25, dur: 1 },
  { midi: 62, beat: 26, dur: 1 },
  { midi: 64, beat: 27, dur: 1 },

  { midi: 62, beat: 28, dur: 1.5 },
  { midi: 60, beat: 29.5, dur: 0.5 },
  { midi: 60, beat: 30, dur: 2 },

  // Bars 9-12 (Bridge)
  { midi: 62, beat: 32, dur: 1 },
  { midi: 62, beat: 33, dur: 1 },
  { midi: 64, beat: 34, dur: 1 },
  { midi: 60, beat: 35, dur: 1 },

  { midi: 62, beat: 36, dur: 1 },
  { midi: 64, beat: 37, dur: 0.5 },
  { midi: 65, beat: 37.5, dur: 0.5 },
  { midi: 64, beat: 38, dur: 1 },
  { midi: 60, beat: 39, dur: 1 },

  { midi: 62, beat: 40, dur: 1 },
  { midi: 64, beat: 41, dur: 0.5 },
  { midi: 65, beat: 41.5, dur: 0.5 },
  { midi: 64, beat: 42, dur: 1 },
  { midi: 62, beat: 43, dur: 1 },

  { midi: 60, beat: 44, dur: 1 },
  { midi: 62, beat: 45, dur: 1 },
  { midi: 55, beat: 46, dur: 2 },

  // Bars 13-16 (Return)
  { midi: 64, beat: 48, dur: 1 },
  { midi: 64, beat: 49, dur: 1 },
  { midi: 65, beat: 50, dur: 1 },
  { midi: 67, beat: 51, dur: 1 },

  { midi: 67, beat: 52, dur: 1 },
  { midi: 65, beat: 53, dur: 1 },
  { midi: 64, beat: 54, dur: 1 },
  { midi: 62, beat: 55, dur: 1 },

  { midi: 60, beat: 56, dur: 1 },
  { midi: 60, beat: 57, dur: 1 },
  { midi: 62, beat: 58, dur: 1 },
  { midi: 64, beat: 59, dur: 1 },

  { midi: 62, beat: 60, dur: 1.5 },
  { midi: 60, beat: 61.5, dur: 0.5 },
  { midi: 60, beat: 62, dur: 2 },
];

const TWINKLE_MELODY: BeatNote[] = [
  // A
  { midi: 60, beat: 0, dur: 1 },
  { midi: 60, beat: 1, dur: 1 },
  { midi: 67, beat: 2, dur: 1 },
  { midi: 67, beat: 3, dur: 1 },
  { midi: 69, beat: 4, dur: 1 },
  { midi: 69, beat: 5, dur: 1 },
  { midi: 67, beat: 6, dur: 2 },

  { midi: 65, beat: 8, dur: 1 },
  { midi: 65, beat: 9, dur: 1 },
  { midi: 64, beat: 10, dur: 1 },
  { midi: 64, beat: 11, dur: 1 },
  { midi: 62, beat: 12, dur: 1 },
  { midi: 62, beat: 13, dur: 1 },
  { midi: 60, beat: 14, dur: 2 },

  // B
  { midi: 67, beat: 16, dur: 1 },
  { midi: 67, beat: 17, dur: 1 },
  { midi: 65, beat: 18, dur: 1 },
  { midi: 65, beat: 19, dur: 1 },
  { midi: 64, beat: 20, dur: 1 },
  { midi: 64, beat: 21, dur: 1 },
  { midi: 62, beat: 22, dur: 2 },

  { midi: 67, beat: 24, dur: 1 },
  { midi: 67, beat: 25, dur: 1 },
  { midi: 65, beat: 26, dur: 1 },
  { midi: 65, beat: 27, dur: 1 },
  { midi: 64, beat: 28, dur: 1 },
  { midi: 64, beat: 29, dur: 1 },
  { midi: 62, beat: 30, dur: 2 },

  // A'
  { midi: 60, beat: 32, dur: 1 },
  { midi: 60, beat: 33, dur: 1 },
  { midi: 67, beat: 34, dur: 1 },
  { midi: 67, beat: 35, dur: 1 },
  { midi: 69, beat: 36, dur: 1 },
  { midi: 69, beat: 37, dur: 1 },
  { midi: 67, beat: 38, dur: 2 },

  { midi: 65, beat: 40, dur: 1 },
  { midi: 65, beat: 41, dur: 1 },
  { midi: 64, beat: 42, dur: 1 },
  { midi: 64, beat: 43, dur: 1 },
  { midi: 62, beat: 44, dur: 1 },
  { midi: 62, beat: 45, dur: 1 },
  { midi: 60, beat: 46, dur: 2 },
];

const FUR_ELISE_MELODY: BeatNote[] = [
  // Classic A-minor opening melody (3/8 feel represented cleanly in 8th-note beats)
  { midi: 76, beat: 0, dur: 0.5 },
  { midi: 75, beat: 0.5, dur: 0.5 },
  { midi: 76, beat: 1, dur: 0.5 },
  { midi: 75, beat: 1.5, dur: 0.5 },
  { midi: 76, beat: 2, dur: 0.5 },
  { midi: 71, beat: 2.5, dur: 0.5 },
  { midi: 74, beat: 3, dur: 0.5 },
  { midi: 72, beat: 3.5, dur: 0.5 },
  { midi: 69, beat: 4, dur: 1.5 },

  { midi: 60, beat: 5.5, dur: 0.5 },
  { midi: 64, beat: 6, dur: 0.5 },
  { midi: 69, beat: 6.5, dur: 0.5 },
  { midi: 71, beat: 7, dur: 1.5 },

  { midi: 64, beat: 8.5, dur: 0.5 },
  { midi: 68, beat: 9, dur: 0.5 },
  { midi: 71, beat: 9.5, dur: 0.5 },
  { midi: 72, beat: 10, dur: 1.5 },

  { midi: 64, beat: 11.5, dur: 0.5 },
  { midi: 76, beat: 12, dur: 0.5 },
  { midi: 75, beat: 12.5, dur: 0.5 },
  { midi: 76, beat: 13, dur: 0.5 },
  { midi: 75, beat: 13.5, dur: 0.5 },
  { midi: 76, beat: 14, dur: 0.5 },
  { midi: 71, beat: 14.5, dur: 0.5 },
  { midi: 74, beat: 15, dur: 0.5 },
  { midi: 72, beat: 15.5, dur: 0.5 },
  { midi: 69, beat: 16, dur: 1.5 },

  { midi: 60, beat: 17.5, dur: 0.5 },
  { midi: 64, beat: 18, dur: 0.5 },
  { midi: 69, beat: 18.5, dur: 0.5 },
  { midi: 71, beat: 19, dur: 1.5 },

  { midi: 64, beat: 20.5, dur: 0.5 },
  { midi: 72, beat: 21, dur: 0.5 },
  { midi: 71, beat: 21.5, dur: 0.5 },
  { midi: 69, beat: 22, dur: 2 },
];

const CANON_MELODY: BeatNote[] = [
  // Flowing Pachelbel Canon in D — melodic theme
  { midi: 78, beat: 0, dur: 2 }, // F#5
  { midi: 76, beat: 2, dur: 2 }, // E5
  { midi: 74, beat: 4, dur: 2 }, // D5
  { midi: 73, beat: 6, dur: 2 }, // C#5
  { midi: 71, beat: 8, dur: 2 }, // B4
  { midi: 69, beat: 10, dur: 2 }, // A4
  { midi: 71, beat: 12, dur: 2 }, // B4
  { midi: 73, beat: 14, dur: 2 }, // C#5

  // Quarter-note variation
  { midi: 74, beat: 16, dur: 1 },
  { midi: 78, beat: 17, dur: 1 },
  { midi: 81, beat: 18, dur: 1 },
  { midi: 79, beat: 19, dur: 1 },
  { midi: 78, beat: 20, dur: 1 },
  { midi: 74, beat: 21, dur: 1 },
  { midi: 78, beat: 22, dur: 1 },
  { midi: 76, beat: 23, dur: 1 },

  { midi: 74, beat: 24, dur: 1 },
  { midi: 71, beat: 25, dur: 1 },
  { midi: 74, beat: 26, dur: 1 },
  { midi: 69, beat: 27, dur: 1 },
  { midi: 71, beat: 28, dur: 1 },
  { midi: 74, beat: 29, dur: 1 },
  { midi: 76, beat: 30, dur: 1 },
  { midi: 73, beat: 31, dur: 1 },
  { midi: 74, beat: 32, dur: 3.5 },
];

export const STARTER_SONGS: Song[] = [
  buildMelodySong({
    id: 'demo-forest-path',
    title: 'Forest Path (Anime Theme)',
    subtitle: 'Whimsical melody · F Major',
    bpm: 118,
    sequence: FOREST_PATH_MELODY,
  }),
  buildMelodySong({
    id: 'demo-ode-to-joy',
    title: 'Ode to Joy',
    subtitle: 'Beethoven · C Major',
    bpm: 112,
    sequence: ODE_TO_JOY_MELODY,
  }),
  buildMelodySong({
    id: 'demo-twinkle',
    title: 'Twinkle Twinkle Little Star',
    subtitle: 'Beginner melody · C Major',
    bpm: 100,
    sequence: TWINKLE_MELODY,
  }),
  buildMelodySong({
    id: 'demo-fur-elise',
    title: 'Für Elise (Opening)',
    subtitle: 'Beethoven · A Minor',
    bpm: 108,
    timeSignature: [3, 4],
    sequence: FUR_ELISE_MELODY,
  }),
  buildMelodySong({
    id: 'demo-canon-in-d',
    title: 'Canon in D (Lead Melody)',
    subtitle: 'Pachelbel · D Major',
    bpm: 84,
    sequence: CANON_MELODY,
  }),
];
