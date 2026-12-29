import type { PracticeSettings, Song, SongAdapterConfig, SongLoop } from '../types';

const KEYS = {
  SONGS: 'pianoflow.customSongs.v1',
  SETTINGS: 'pianoflow.settings.v1',
  LOOPS: 'pianoflow.loops.v1',
  TRANSPOSES: 'pianoflow.transposes.v1',
  ADAPTERS: 'pianoflow.adapters.v1',
  ACTIVE_SONG: 'pianoflow.activeSongId.v1',
} as const;

export const DEFAULT_SETTINGS: PracticeSettings = {
  keyCount: 61,
  viewMode: 'fit',
  showNoteNames: true,
  showFingerNumbers: true,
  autoFingerings: true,
  lookAheadMs: 3000,
  splitMidiNote: 60,
  audioPreviewEnabled: false, // Silent-first for real piano practice
  metronomeEnabled: false,
  waitModeEnabled: false,
  beatPulseEnabled: true,
  upcomingKeyPreview: true,
  chordColorsEnabled: true,
};

export function loadCustomSongs(): Song[] {
  try {
    const raw = localStorage.getItem(KEYS.SONGS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    // Keep valid local MIDI & MusicXML songs (normalize legacy remote cache entries to 'midi')
    return parsed
      .filter((s) => s && s.source !== 'ai' && Array.isArray(s.notes) && s.notes.length > 0)
      .map((s) => ({
        ...s,
        source:
          s.source === 'built-in'
            ? 'built-in'
            : s.source === 'musicxml'
              ? 'musicxml'
              : 'midi',
      }));
  } catch {
    return [];
  }
}

export function saveCustomSongs(songs: Song[]): void {
  try {
    const trimmed = songs.slice(0, 40);
    localStorage.setItem(KEYS.SONGS, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadSettings(): PracticeSettings {
  try {
    const raw = localStorage.getItem(KEYS.SETTINGS);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: PracticeSettings): void {
  try {
    localStorage.setItem(KEYS.SETTINGS, JSON.stringify(settings));
  } catch {
    // Ignore
  }
}

export function loadSongLoops(): Record<string, SongLoop> {
  try {
    const raw = localStorage.getItem(KEYS.LOOPS);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveSongLoops(loops: Record<string, SongLoop>): void {
  try {
    localStorage.setItem(KEYS.LOOPS, JSON.stringify(loops));
  } catch {
    // Ignore
  }
}

export function loadSongTransposes(): Record<string, number> {
  try {
    const raw = localStorage.getItem(KEYS.TRANSPOSES);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveSongTransposes(transposes: Record<string, number>): void {
  try {
    localStorage.setItem(KEYS.TRANSPOSES, JSON.stringify(transposes));
  } catch {
    // Ignore
  }
}

export function loadSongAdapters(): Record<string, SongAdapterConfig> {
  try {
    const raw = localStorage.getItem(KEYS.ADAPTERS);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveSongAdapters(adapters: Record<string, SongAdapterConfig>): void {
  try {
    localStorage.setItem(KEYS.ADAPTERS, JSON.stringify(adapters));
  } catch {
    // Ignore
  }
}

export function loadActiveSongId(): string | null {
  try {
    return localStorage.getItem(KEYS.ACTIVE_SONG);
  } catch {
    return null;
  }
}

export function saveActiveSongId(songId: string): void {
  try {
    localStorage.setItem(KEYS.ACTIVE_SONG, songId);
  } catch {
    // Ignore
  }
}
