export type HandType = 'right' | 'left';
export type HandFilter = 'right' | 'both' | 'left';
export type KeyCount = 61 | 76 | 88;
export type ViewMode = 'fit' | 'smart-focus';
export type SongSource = 'built-in' | 'midi' | 'musicxml';

export type ArrangementMode = 'melody' | 'easy-two-hand' | 'original';
export type EasyLeftStyle = 'bass' | 'chords';
export type TrackRole = 'right' | 'left' | 'mute';

export interface MidiTrackInfo {
  trackIndex: number;
  name: string;
  program: number | null;
  instrumentName: string;
  noteCount: number;
  minMidi: number;
  maxMidi: number;
  avgMidi: number;
  defaultRole: TrackRole;
}

export interface WrittenChordEvent {
  startMs: number;
  rootPc: number;
  quality: 'maj' | 'min';
  suffix: string;
  bassPc?: number;
}

export interface NoteEvent {
  id: string;
  midi: number;
  startMs: number;
  endMs: number;
  velocity: number;
  hand: HandType;
  trackIndex?: number;
  finger?: number;
}

export interface Song {
  id: string;
  title: string;
  subtitle: string;
  source: SongSource;
  bpm: number;
  timeSignature: [number, number];
  durationMs: number;
  hasLeftHand: boolean;
  notes: NoteEvent[];
  tracks?: MidiTrackInfo[];
  writtenChords?: WrittenChordEvent[];
  createdAt: number;
}

export interface SongAdapterConfig {
  mode: ArrangementMode;
  easyLeftStyle: EasyLeftStyle;
  trackRoles: Record<number, TrackRole>;
}

export interface SongLoop {
  a: number | null;
  b: number | null;
}

export interface PracticeSettings {
  keyCount: KeyCount;
  viewMode: ViewMode;
  showNoteNames: boolean;
  showFingerNumbers: boolean;
  autoFingerings: boolean;
  lookAheadMs: number;
  splitMidiNote: number;
  audioPreviewEnabled: boolean;
  metronomeEnabled: boolean;
  waitModeEnabled: boolean;
  beatPulseEnabled: boolean;
  upcomingKeyPreview: boolean;
  chordColorsEnabled: boolean;
}

export interface KeyRect {
  midi: number;
  name: string;
  octave: number;
  isBlack: boolean;
  isC: boolean;
  isF: boolean;
  x: number;
  width: number;
}

export interface KeyboardLayout {
  startMidi: number;
  endMidi: number;
  totalWhiteKeys: number;
  whiteKeyWidth: number;
  keys: KeyRect[];
  byMidi: Map<number, KeyRect>;
}
