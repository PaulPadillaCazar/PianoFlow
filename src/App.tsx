import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import { TopBar } from './components/TopBar';
import { WaterfallStage } from './components/WaterfallStage';
import { PracticeControls } from './components/PracticeControls';
import { LibraryDrawer } from './components/LibraryDrawer';
import { SettingsDrawer } from './components/SettingsDrawer';
import { TrackPickerDrawer } from './components/TrackPickerDrawer';
import { STARTER_SONGS } from './lib/starterSongs';
import { exportSongToMidi, parseMidiFile } from './lib/midiParser';
import { parseMusicXmlFile } from './lib/musicXmlParser';
import { buildAdaptedNotes, getDefaultAdapterConfig } from './lib/pianoAdapter';
import { applyAutoFingerings } from './lib/fingeringEngine';
import {
  KEYBOARD_RANGES,
  analyzeRangeFit,
  computeSmartFocusStartMidi,
} from './lib/pianoGeometry';
import { audioEngine } from './lib/audioEngine';
import {
  loadActiveSongId,
  loadCustomSongs,
  loadSettings,
  loadSongAdapters,
  loadSongLoops,
  loadSongTransposes,
  saveActiveSongId,
  saveCustomSongs,
  saveSettings,
  saveSongAdapters,
  saveSongLoops,
  saveSongTransposes,
} from './lib/storage';
import { useWebMidi } from './hooks/useWebMidi';
import { useWakeLock } from './hooks/useWakeLock';
import type {
  ArrangementMode,
  EasyLeftStyle,
  HandFilter,
  PracticeSettings,
  Song,
  SongAdapterConfig,
  SongLoop,
  TrackRole,
} from './types';

function resolveAdapterConfig(
  song: Song,
  savedMap: Record<string, SongAdapterConfig>,
): SongAdapterConfig {
  const defaults = getDefaultAdapterConfig(song);
  const saved = savedMap[song.id];
  if (!saved) return defaults;
  return {
    mode: saved.mode ?? defaults.mode,
    easyLeftStyle: saved.easyLeftStyle ?? defaults.easyLeftStyle,
    trackRoles: { ...defaults.trackRoles, ...(saved.trackRoles ?? {}) },
  };
}

export default function App() {
  const [customSongs, setCustomSongs] = useState<Song[]>(() => loadCustomSongs());
  const allSongs = useMemo(() => [...customSongs, ...STARTER_SONGS], [customSongs]);

  const [activeSongId, setActiveSongId] = useState<string>(() => {
    const saved = loadActiveSongId();
    if (saved) return saved;
    return STARTER_SONGS[0].id;
  });

  const activeSong = useMemo(
    () => allSongs.find((s) => s.id === activeSongId) ?? STARTER_SONGS[0],
    [allSongs, activeSongId],
  );

  const [settings, setSettings] = useState<PracticeSettings>(() => {
    const loaded = loadSettings();
    if (
      typeof window !== 'undefined' &&
      !localStorage.getItem('pianoflow.settings.v1') &&
      window.innerWidth < 640 &&
      window.innerHeight > window.innerWidth
    ) {
      return { ...loaded, viewMode: 'smart-focus' };
    }
    return loaded;
  });

  const [loopsBySong, setLoopsBySong] = useState<Record<string, SongLoop>>(() => loadSongLoops());
  const [transposesBySong, setTransposesBySong] = useState<Record<string, number>>(() =>
    loadSongTransposes(),
  );
  const [adaptersBySong, setAdaptersBySong] = useState<Record<string, SongAdapterConfig>>(() =>
    loadSongAdapters(),
  );

  const activeAdapterConfig = useMemo(
    () => resolveAdapterConfig(activeSong, adaptersBySong),
    [activeSong, adaptersBySong],
  );

  const [handFilter, setHandFilter] = useState<HandFilter>(() =>
    activeAdapterConfig.mode === 'melody' ? 'right' : 'both',
  );
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(1.0);
  const [uiTimeMs, setUiTimeMs] = useState(0);

  // Authoritative high-precision song clock (in ms)
  const currentTimeRef = useRef<number>(0);
  const triggeredAudioNotesRef = useRef<Set<string>>(new Set());
  const satisfiedWaitNotesRef = useRef<Set<string>>(new Set());
  const lastBeatPlayedRef = useRef<number>(-1);
  const activePointerMidiRef = useRef<Set<number>>(new Set());

  const [isWaitingForKey, setIsWaitingForKey] = useState(false);
  const [waitingMidiNotes, setWaitingMidiNotes] = useState<number[]>([]);

  // Drawers, drag-and-drop state, errors, and toasts
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [tracksOpen, setTracksOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const dragDepthRef = useRef(0);

  // Portrait Smart Focus octave pan offset (semitones in steps of 12)
  const [focusShiftSemitones, setFocusShiftSemitones] = useState(0);

  const activeLoop: SongLoop = useMemo(
    () => loopsBySong[activeSong.id] ?? { a: null, b: null },
    [loopsBySong, activeSong.id],
  );
  const transpose = transposesBySong[activeSong.id] ?? 0;

  // Non-destructive piano adapter output (Melody / Easy Two-Hand / Original)
  const adapted = useMemo(
    () => buildAdaptedNotes(activeSong, activeAdapterConfig, settings.splitMidiNote),
    [activeSong, activeAdapterConfig, settings.splitMidiNote],
  );

  // Live biomechanical auto-fingering for MIDI songs and MusicXML notes without written fingerings
  const playableNotes = useMemo(
    () =>
      settings.autoFingerings
        ? applyAutoFingerings(adapted.notes, transpose)
        : adapted.notes,
    [adapted.notes, transpose, settings.autoFingerings],
  );

  const showToast = useCallback((message: string) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3000);
    return () => window.clearTimeout(id);
  }, [toast]);

  // Keep local persistence synced
  useEffect(() => saveCustomSongs(customSongs), [customSongs]);
  useEffect(() => saveSettings(settings), [settings]);
  useEffect(() => saveSongLoops(loopsBySong), [loopsBySong]);
  useEffect(() => saveSongTransposes(transposesBySong), [transposesBySong]);
  useEffect(() => saveSongAdapters(adaptersBySong), [adaptersBySong]);
  useEffect(() => saveActiveSongId(activeSong.id), [activeSong.id]);

  // Keep screen awake on the music stand while playing
  useWakeLock(isPlaying);

  const selectSong = useCallback(
    (song: Song) => {
      const nextConfig = resolveAdapterConfig(song, adaptersBySong);
      setActiveSongId(song.id);
      setIsPlaying(false);
      currentTimeRef.current = 0;
      setUiTimeMs(0);
      triggeredAudioNotesRef.current.clear();
      satisfiedWaitNotesRef.current.clear();
      lastBeatPlayedRef.current = -1;
      setIsWaitingForKey(false);
      setWaitingMidiNotes([]);
      setFocusShiftSemitones(0);
      setHandFilter(nextConfig.mode === 'melody' ? 'right' : 'both');
    },
    [adaptersBySong],
  );

  const updateSettings = useCallback((patch: Partial<PracticeSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      if (patch.audioPreviewEnabled) {
        audioEngine.unlock();
      }
      return next;
    });
  }, []);

  const handleArrangementModeChange = useCallback(
    (mode: ArrangementMode) => {
      setAdaptersBySong((prev) => {
        const current = resolveAdapterConfig(activeSong, prev);
        return {
          ...prev,
          [activeSong.id]: { ...current, mode },
        };
      });
      setHandFilter(mode === 'melody' ? 'right' : 'both');
      triggeredAudioNotesRef.current.clear();
      satisfiedWaitNotesRef.current.clear();
      setIsWaitingForKey(false);
      setWaitingMidiNotes([]);
    },
    [activeSong],
  );

  const handleEasyLeftStyleChange = useCallback(
    (easyLeftStyle: EasyLeftStyle) => {
      setAdaptersBySong((prev) => {
        const current = resolveAdapterConfig(activeSong, prev);
        return {
          ...prev,
          [activeSong.id]: { ...current, easyLeftStyle },
        };
      });
      triggeredAudioNotesRef.current.clear();
      satisfiedWaitNotesRef.current.clear();
      setIsWaitingForKey(false);
      setWaitingMidiNotes([]);
    },
    [activeSong],
  );

  const handleTrackRoleChange = useCallback(
    (trackIndex: number, role: TrackRole) => {
      setAdaptersBySong((prev) => {
        const current = resolveAdapterConfig(activeSong, prev);
        return {
          ...prev,
          [activeSong.id]: {
            ...current,
            trackRoles: { ...current.trackRoles, [trackIndex]: role },
          },
        };
      });
      triggeredAudioNotesRef.current.clear();
      satisfiedWaitNotesRef.current.clear();
      setIsWaitingForKey(false);
      setWaitingMidiNotes([]);
    },
    [activeSong],
  );

  const handleResetAutoDetect = useCallback(() => {
    const defaults = getDefaultAdapterConfig(activeSong);
    setAdaptersBySong((prev) => {
      const current = resolveAdapterConfig(activeSong, prev);
      return {
        ...prev,
        [activeSong.id]: {
          ...current,
          trackRoles: defaults.trackRoles,
        },
      };
    });
    triggeredAudioNotesRef.current.clear();
    satisfiedWaitNotesRef.current.clear();
    showToast('Track assignments reset to auto-detect');
  }, [activeSong, showToast]);

  const activeNotes = useMemo(() => {
    if (handFilter === 'both') return adapted.notes;
    return adapted.notes.filter((n) => n.hand === handFilter);
  }, [adapted.notes, handFilter]);

  const rangeAnalysis = useMemo(
    () => analyzeRangeFit(activeNotes, transpose, settings.keyCount),
    [activeNotes, transpose, settings.keyCount],
  );

  const hardwareRange = KEYBOARD_RANGES[settings.keyCount];
  const baseSmartStart = useMemo(
    () => computeSmartFocusStartMidi(activeNotes, transpose, hardwareRange),
    [activeNotes, transpose, hardwareRange],
  );

  const visibleRange = useMemo(() => {
    if (settings.viewMode !== 'smart-focus') {
      return { startMidi: hardwareRange.startMidi, endMidi: hardwareRange.endMidi };
    }
    const maxStart = Math.max(hardwareRange.startMidi, hardwareRange.endMidi - 36);
    const startMidi = Math.max(
      hardwareRange.startMidi,
      Math.min(maxStart, baseSmartStart + focusShiftSemitones),
    );
    const endMidi = Math.min(hardwareRange.endMidi, startMidi + 36);
    return { startMidi, endMidi };
  }, [settings.viewMode, hardwareRange, baseSmartStart, focusShiftSemitones]);

  const canPanLeft = visibleRange.startMidi > hardwareRange.startMidi;
  const canPanRight = visibleRange.endMidi < hardwareRange.endMidi;

  const handleManualKeyPress = useCallback(
    (midi: number, velocity = 0.78) => {
      if (settings.audioPreviewEnabled) {
        audioEngine.playNote(midi, 0.55, velocity);
      }
    },
    [settings.audioPreviewEnabled],
  );

  const { status: midiStatus, devices: midiDevices, pressedKeysRef: midiPressedRef } = useWebMidi({
    onNoteOn: handleManualKeyPress,
  });

  const handlePointerKeyDown = useCallback(
    (midi: number) => {
      activePointerMidiRef.current.add(midi);
      handleManualKeyPress(midi, 0.8);
    },
    [handleManualKeyPress],
  );

  const handlePointerKeyUp = useCallback((midi: number) => {
    activePointerMidiRef.current.delete(midi);
  }, []);

  const simRef = useRef({
    isPlaying,
    playbackSpeed,
    activeSong,
    activeNotes,
    activeLoop,
    transpose,
    settings,
  });
  simRef.current = {
    isPlaying,
    playbackSpeed,
    activeSong,
    activeNotes,
    activeLoop,
    transpose,
    settings,
  };

  // Authoritative 60 FPS Song Clock + Wait Mode + Optional Audio Preview Scheduler
  useEffect(() => {
    let rafId = 0;
    let lastNow = performance.now();
    let lastUiSync = 0;

    const step = (now: number) => {
      const dt = Math.min(50, Math.max(0, now - lastNow));
      lastNow = now;

      const s = simRef.current;

      if (s.isPlaying) {
        const heldKeys = new Set<number>(midiPressedRef.current);
        activePointerMidiRef.current.forEach((m) => heldKeys.add(m));

        let waiting = false;
        let pendingMidis: number[] = [];

        if (s.settings.waitModeEnabled) {
          const cur = currentTimeRef.current;
          const dueNotes = s.activeNotes.filter(
            (n) =>
              n.startMs <= cur + 18 &&
              n.startMs >= cur - 180 &&
              !satisfiedWaitNotesRef.current.has(n.id),
          );

          if (dueNotes.length > 0) {
            const allPressed = dueNotes.every((n) => heldKeys.has(n.midi + s.transpose));
            if (allPressed) {
              dueNotes.forEach((n) => satisfiedWaitNotesRef.current.add(n.id));
            } else {
              waiting = true;
              pendingMidis = Array.from(new Set(dueNotes.map((n) => n.midi + s.transpose)));
              currentTimeRef.current = Math.min(cur, dueNotes[0].startMs);
            }
          }
        }

        setIsWaitingForKey((prev) => (prev !== waiting ? waiting : prev));
        setWaitingMidiNotes((prev) => {
          if (
            prev.length === pendingMidis.length &&
            prev.every((v, idx) => v === pendingMidis[idx])
          ) {
            return prev;
          }
          return pendingMidis;
        });

        if (!waiting) {
          const prevMs = currentTimeRef.current;
          let nextMs = prevMs + dt * s.playbackSpeed;

          const loopA = s.activeLoop.a;
          const loopB = s.activeLoop.b;
          if (loopA !== null && loopB !== null && loopB > loopA + 250 && nextMs >= loopB) {
            nextMs = loopA;
            triggeredAudioNotesRef.current.clear();
            satisfiedWaitNotesRef.current.clear();
            lastBeatPlayedRef.current = -1;
          }

          if (nextMs >= s.activeSong.durationMs) {
            nextMs = s.activeSong.durationMs;
            currentTimeRef.current = nextMs;
            setUiTimeMs(nextMs);
            setIsPlaying(false);
          } else {
            currentTimeRef.current = nextMs;

            if (s.settings.audioPreviewEnabled) {
              for (const n of s.activeNotes) {
                if (n.startMs > nextMs) break;
                if (
                  n.startMs >= prevMs - 25 &&
                  n.startMs <= nextMs &&
                  !triggeredAudioNotesRef.current.has(n.id)
                ) {
                  triggeredAudioNotesRef.current.add(n.id);
                  const durSec = Math.max(0.14, (n.endMs - n.startMs) / 1000 / s.playbackSpeed);
                  audioEngine.playNote(n.midi + s.transpose, durSec, n.velocity);
                }
              }

              if (s.settings.metronomeEnabled && nextMs >= 1180) {
                const msPerBeat = 60000 / Math.max(40, s.activeSong.bpm);
                const beatIndex = Math.floor((nextMs - 1200) / msPerBeat);
                if (beatIndex >= 0 && beatIndex !== lastBeatPlayedRef.current) {
                  lastBeatPlayedRef.current = beatIndex;
                  const beatsPerBar = s.activeSong.timeSignature[0] || 4;
                  audioEngine.playMetronomeClick(beatIndex % beatsPerBar === 0);
                }
              }
            }
          }
        }

        if (now - lastUiSync > 65) {
          lastUiSync = now;
          setUiTimeMs(currentTimeRef.current);
        }
      } else {
        setIsWaitingForKey((prev) => (prev ? false : prev));
      }

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [midiPressedRef]);

  // Transport actions
  const handleTogglePlay = useCallback(() => {
    if (settings.audioPreviewEnabled) {
      audioEngine.unlock();
    }
    setIsPlaying((prev) => {
      if (!prev && currentTimeRef.current >= activeSong.durationMs - 100) {
        currentTimeRef.current = activeLoop.a ?? 0;
        setUiTimeMs(currentTimeRef.current);
        triggeredAudioNotesRef.current.clear();
        satisfiedWaitNotesRef.current.clear();
        lastBeatPlayedRef.current = -1;
      }
      return !prev;
    });
  }, [activeSong.durationMs, activeLoop.a, settings.audioPreviewEnabled]);

  const handleRestart = useCallback(() => {
    const startAt = activeLoop.a !== null && activeLoop.b !== null ? activeLoop.a : 0;
    currentTimeRef.current = startAt;
    setUiTimeMs(startAt);
    triggeredAudioNotesRef.current.clear();
    satisfiedWaitNotesRef.current.clear();
    lastBeatPlayedRef.current = -1;
    setIsWaitingForKey(false);
    setWaitingMidiNotes([]);
  }, [activeLoop.a, activeLoop.b]);

  const handleSeek = useCallback(
    (timeMs: number) => {
      const clamped = Math.max(0, Math.min(activeSong.durationMs, timeMs));
      currentTimeRef.current = clamped;
      setUiTimeMs(clamped);
      triggeredAudioNotesRef.current.clear();
      satisfiedWaitNotesRef.current.clear();
      lastBeatPlayedRef.current = -1;
      setIsWaitingForKey(false);
    },
    [activeSong.durationMs],
  );

  const handleSetLoopA = useCallback(() => {
    const a = Math.round(currentTimeRef.current);
    setLoopsBySong((prev) => {
      const existing = prev[activeSong.id] ?? { a: null, b: null };
      const b = existing.b !== null && existing.b <= a + 300 ? null : existing.b;
      return { ...prev, [activeSong.id]: { a, b } };
    });
    showToast('Loop start (A) set');
  }, [activeSong.id, showToast]);

  const handleSetLoopB = useCallback(() => {
    const b = Math.round(currentTimeRef.current);
    setLoopsBySong((prev) => {
      const existing = prev[activeSong.id] ?? { a: null, b: null };
      const a = existing.a !== null && existing.a < b - 300 ? existing.a : Math.max(0, b - 4000);
      return { ...prev, [activeSong.id]: { a, b } };
    });
    showToast('Loop end (B) active');
  }, [activeSong.id, showToast]);

  const handleClearLoop = useCallback(() => {
    setLoopsBySong((prev) => ({ ...prev, [activeSong.id]: { a: null, b: null } }));
    showToast('Loop cleared');
  }, [activeSong.id, showToast]);

  const handleTransposeChange = useCallback(
    (nextTranspose: number) => {
      setTransposesBySong((prev) => ({ ...prev, [activeSong.id]: nextTranspose }));
      setFocusShiftSemitones(0);
    },
    [activeSong.id],
  );

  // Import one or multiple local MIDI (.mid) or MusicXML (.musicxml, .xml, .mxl) files
  const handleImportMidiFiles = useCallback(
    async (fileInput: FileList | File[]) => {
      setStatusError(null);
      const isMusicXmlFile = (f: File) =>
        /\.(musicxml|xml|mxl)$/i.test(f.name) ||
        f.type.includes('musicxml') ||
        f.type.includes('xml');
      const isMidiFile = (f: File) =>
        /\.(mid|midi)$/i.test(f.name) || f.type.includes('midi');

      const files = Array.from(fileInput).filter((f) => isMidiFile(f) || isMusicXmlFile(f));
      if (files.length === 0) {
        setStatusError('Please select or drop valid .mid, .musicxml, .xml, or .mxl files.');
        return;
      }

      const imported: Song[] = [];
      let failedCount = 0;
      let lastErrorMessage: string | null = null;

      for (const file of files) {
        try {
          const buffer = await file.arrayBuffer();
          const parsedSong = isMusicXmlFile(file)
            ? parseMusicXmlFile(buffer, file.name, settings.splitMidiNote)
            : parseMidiFile(buffer, file.name, settings.splitMidiNote);
          imported.push(parsedSong);
        } catch (err: unknown) {
          failedCount++;
          if (err instanceof Error && err.message) {
            lastErrorMessage = err.message;
          }
        }
      }

      if (imported.length === 0) {
        setStatusError(
          lastErrorMessage ||
            'Could not parse the selected file(s). Make sure they are valid MIDI (.mid) or MusicXML (.musicxml / .mxl) scores.',
        );
        return;
      }

      setCustomSongs((prev) => [...imported, ...prev]);
      selectSong(imported[0]);

      if (imported.length === 1) {
        const song = imported[0];
        if (song.source === 'musicxml') {
          const extras: string[] = [];
          if (song.hasLeftHand) extras.push('2 hands');
          if (song.notes.some((n) => n.finger !== undefined)) extras.push('Fingerings');
          if (song.writtenChords && song.writtenChords.length > 0) extras.push('Chords');
          const detail = extras.length > 0 ? ` · ${extras.join(' · ')}` : '';
          showToast(`Loaded "${song.title}"${detail}`);
        } else {
          const trackLen = song.tracks?.length ?? 1;
          const trackMsg = trackLen >= 2 ? ` · ${trackLen} tracks` : '';
          showToast(`Loaded "${song.title}"${trackMsg} · Melody mode ready`);
        }
      } else {
        showToast(
          `Imported ${imported.length} score files${failedCount > 0 ? ` (${failedCount} skipped)` : ''}`,
        );
      }
    },
    [settings.splitMidiNote, selectSong, showToast],
  );

  const handleDeleteSong = useCallback(
    (songId: string) => {
      setCustomSongs((prev) => prev.filter((s) => s.id !== songId));
      if (activeSongId === songId) {
        selectSong(STARTER_SONGS[0]);
      }
      showToast('Removed song from device');
    },
    [activeSongId, selectSong, showToast],
  );

  const handleExportMidi = useCallback(
    (song: Song) => {
      const songTranspose = transposesBySong[song.id] ?? 0;
      const songConfig = resolveAdapterConfig(song, adaptersBySong);
      const result = buildAdaptedNotes(song, songConfig, settings.splitMidiNote);
      const notesToExport = result.notes.length > 0 ? result.notes : song.notes;

      const bytes = exportSongToMidi(song, songTranspose, notesToExport);
      const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'audio/midi' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      const modeSuffix =
        songConfig.mode === 'melody'
          ? '_melody'
          : songConfig.mode === 'easy-two-hand'
            ? `_easy2h_${songConfig.easyLeftStyle}`
            : '';
      link.download = `${song.title.replace(/[^a-z0-9]+/gi, '_').toLowerCase()}${modeSuffix}.mid`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      showToast(`Exported "${song.title}" as .mid`);
    },
    [transposesBySong, adaptersBySong, settings.splitMidiNote, showToast],
  );

  // Global drag-and-drop handlers for local .MID files
  const handleDragEnter = (e: React.DragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    dragDepthRef.current += 1;
    setIsDraggingFiles(true);
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDraggingFiles(false);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    dragDepthRef.current = 0;
    setIsDraggingFiles(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void handleImportMidiFiles(e.dataTransfer.files);
    }
  };

  // Desktop keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        handleRestart();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleSeek(currentTimeRef.current - 3000);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleSeek(currentTimeRef.current + 3000);
      } else if (e.key === 'Escape') {
        setLibraryOpen(false);
        setTracksOpen(false);
        setSettingsOpen(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleTogglePlay, handleRestart, handleSeek]);

  const modeSubtitle =
    activeAdapterConfig.mode === 'melody'
      ? 'Melody'
      : activeAdapterConfig.mode === 'easy-two-hand'
        ? `Easy 2H (${activeAdapterConfig.easyLeftStyle === 'bass' ? 'Bass' : 'Chords'})`
        : 'Original';

  return (
    <div
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className="relative flex h-full w-full flex-col bg-[#0b0f19] text-slate-100 overflow-hidden"
    >
      <TopBar
        activeSongTitle={activeSong.title}
        activeSongSubtitle={`${activeSong.bpm} BPM · ${modeSubtitle} · ${settings.keyCount} Keys`}
        trackCount={activeSong.tracks?.length ?? 0}
        statusError={statusError}
        onDismissError={() => setStatusError(null)}
        onImportMidiFiles={handleImportMidiFiles}
        onOpenTracks={() => setTracksOpen(true)}
        onOpenLibrary={() => setLibraryOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <WaterfallStage
        song={activeSong}
        notes={playableNotes}
        harmonyNotes={adapted.harmonyReferenceNotes}
        currentTimeRef={currentTimeRef}
        isPlaying={isPlaying}
        isWaitingForKey={isWaitingForKey}
        waitingMidiNotes={waitingMidiNotes}
        visibleRange={visibleRange}
        transpose={transpose}
        handFilter={handFilter}
        lookAheadMs={settings.lookAheadMs}
        showNoteNames={settings.showNoteNames}
        showFingerNumbers={settings.showFingerNumbers}
        beatPulseEnabled={settings.beatPulseEnabled}
        upcomingKeyPreview={settings.upcomingKeyPreview}
        chordColorsEnabled={settings.chordColorsEnabled}
        loop={activeLoop}
        isSmartFocus={settings.viewMode === 'smart-focus'}
        canPanLeft={canPanLeft}
        canPanRight={canPanRight}
        onPanOctave={(delta) => setFocusShiftSemitones((v) => v + delta)}
        midiPressedRef={midiPressedRef}
        onPointerKeyDown={handlePointerKeyDown}
        onPointerKeyUp={handlePointerKeyUp}
        onTogglePlay={handleTogglePlay}
      />

      <PracticeControls
        currentTimeMs={uiTimeMs}
        durationMs={activeSong.durationMs}
        isPlaying={isPlaying}
        playbackSpeed={playbackSpeed}
        transpose={transpose}
        loop={activeLoop}
        arrangementMode={activeAdapterConfig.mode}
        easyLeftStyle={activeAdapterConfig.easyLeftStyle}
        hasLeftHand={adapted.hasLeftHand}
        handFilter={handFilter}
        audioPreviewEnabled={settings.audioPreviewEnabled}
        waitModeEnabled={settings.waitModeEnabled}
        upcomingKeyPreview={settings.upcomingKeyPreview}
        chordColorsEnabled={settings.chordColorsEnabled}
        outOfRangeCount={rangeAnalysis.outOfRangeCount}
        suggestedTranspose={rangeAnalysis.suggestedTranspose}
        keyCount={settings.keyCount}
        onTogglePlay={handleTogglePlay}
        onRestart={handleRestart}
        onSeek={handleSeek}
        onSpeedChange={setPlaybackSpeed}
        onTransposeChange={handleTransposeChange}
        onSetLoopA={handleSetLoopA}
        onSetLoopB={handleSetLoopB}
        onClearLoop={handleClearLoop}
        onArrangementModeChange={handleArrangementModeChange}
        onEasyLeftStyleChange={handleEasyLeftStyleChange}
        onHandFilterChange={setHandFilter}
        onToggleAudioPreview={() =>
          updateSettings({ audioPreviewEnabled: !settings.audioPreviewEnabled })
        }
        onToggleWaitMode={() => updateSettings({ waitModeEnabled: !settings.waitModeEnabled })}
        onToggleUpcomingKeyPreview={() =>
          updateSettings({ upcomingKeyPreview: !settings.upcomingKeyPreview })
        }
        onToggleChordColors={() =>
          updateSettings({ chordColorsEnabled: !settings.chordColorsEnabled })
        }
      />

      <TrackPickerDrawer
        open={tracksOpen}
        onClose={() => setTracksOpen(false)}
        song={activeSong}
        config={activeAdapterConfig}
        splitMidiNote={settings.splitMidiNote}
        adaptedNoteCount={adapted.notes.length}
        onModeChange={handleArrangementModeChange}
        onEasyLeftStyleChange={handleEasyLeftStyleChange}
        onTrackRoleChange={handleTrackRoleChange}
        onResetAutoDetect={handleResetAutoDetect}
        onExportAdaptedMidi={() => handleExportMidi(activeSong)}
      />

      <LibraryDrawer
        open={libraryOpen}
        onClose={() => setLibraryOpen(false)}
        starterSongs={STARTER_SONGS}
        customSongs={customSongs}
        activeSongId={activeSong.id}
        onSelectSong={selectSong}
        onDeleteSong={handleDeleteSong}
        onExportMidi={handleExportMidi}
        onImportMidiFiles={handleImportMidiFiles}
      />

      <SettingsDrawer
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        onUpdateSettings={updateSettings}
        handFilter={handFilter}
        onHandFilterChange={setHandFilter}
        midiStatus={midiStatus}
        midiDevices={midiDevices}
      />

      {/* Full-window drag-and-drop overlay for local MIDI & MusicXML scores */}
      {isDraggingFiles && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-[#0b0f19]/85 p-6 backdrop-blur-sm">
          <div className="flex flex-col items-center gap-3 rounded-3xl border-2 border-dashed border-sky-400/70 bg-[#111827]/95 px-10 py-10 text-center shadow-2xl">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-500/15 text-sky-400">
              <Upload className="h-7 w-7" />
            </div>
            <div className="text-lg font-semibold text-slate-100">
              Drop MIDI or MusicXML files to load into PianoFlow
            </div>
            <div className="text-xs text-slate-400">
              Supports .mid, .musicxml, .xml, and compressed .mxl piano scores
            </div>
          </div>
        </div>
      )}

      {/* Non-blocking status toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed top-16 left-1/2 z-50 -translate-x-1/2 rounded-xl border border-sky-400/30 bg-[#111827]/95 px-4 py-2 text-xs font-medium text-sky-100 shadow-xl backdrop-blur-md"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
