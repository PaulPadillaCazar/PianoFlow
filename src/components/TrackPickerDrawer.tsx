import React from 'react';
import { Download, Layers, RotateCcw, X } from 'lucide-react';
import type {
  ArrangementMode,
  EasyLeftStyle,
  Song,
  SongAdapterConfig,
  TrackRole,
} from '../types';
import { midiToNoteName } from '../lib/pianoGeometry';

interface TrackPickerDrawerProps {
  open: boolean;
  onClose: () => void;
  song: Song;
  config: SongAdapterConfig;
  splitMidiNote: number;
  adaptedNoteCount: number;
  onModeChange: (mode: ArrangementMode) => void;
  onEasyLeftStyleChange: (style: EasyLeftStyle) => void;
  onTrackRoleChange: (trackIndex: number, role: TrackRole) => void;
  onResetAutoDetect: () => void;
  onExportAdaptedMidi: () => void;
}

const MODE_DESCRIPTIONS: Record<ArrangementMode, string> = {
  melody:
    'Isolates the top singing melody line with our Skyline filter so busy chords and filler never crowd the waterfall.',
  'easy-two-hand':
    'Pairs the clean Right-Hand melody with an auto-generated Left-Hand part in C2–B3 so two-hand coordination feels approachable.',
  original:
    'Plays every unmuted staff or track directly from your score using your Right/Left assignments below.',
};

export const TrackPickerDrawer: React.FC<TrackPickerDrawerProps> = ({
  open,
  onClose,
  song,
  config,
  splitMidiNote,
  adaptedNoteCount,
  onModeChange,
  onEasyLeftStyleChange,
  onTrackRoleChange,
  onResetAutoDetect,
  onExportAdaptedMidi,
}) => {
  if (!open) return null;

  const tracks = song.tracks ?? [];
  const hasMultipleTracks = tracks.length >= 2;
  const activeTrackCount = tracks.filter(
    (tr) => (config.trackRoles[tr.trackIndex] ?? tr.defaultRole) !== 'mute',
  ).length;
  const isMusicXml = song.source === 'musicxml';

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        aria-label="Track Picker and Piano Adapter"
        className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-white/10 bg-[#111827] shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-4 pt-safe">
          <div className="min-w-0 flex items-center gap-2.5">
            <Layers className="h-4 w-4 shrink-0 text-sky-400" />
            <div className="min-w-0">
              <h2 className="truncate text-base font-semibold text-slate-100">
                {isMusicXml ? 'Piano Adapter & Staves' : 'Piano Adapter & Tracks'}
              </h2>
              <p className="truncate text-xs text-slate-400">
                {song.title} · {adaptedNoteCount} active notes
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close tracks panel"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-400 hover:bg-white/5 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-6 pb-safe">
          {/* 3-Mode Arrangement Switcher */}
          <section className="space-y-2.5">
            <div className="text-xs font-medium text-slate-400">Arrangement Mode</div>
            <div className="grid grid-cols-3 gap-1 rounded-xl border border-white/[0.08] bg-[#0b0f19] p-1">
              {(
                [
                  { id: 'melody', label: 'Melody' },
                  { id: 'easy-two-hand', label: 'Easy 2H' },
                  { id: 'original', label: 'Original' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onModeChange(item.id)}
                  className={`h-10 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    config.mode === item.id
                      ? 'bg-[#1e293b] text-sky-300'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <p className="text-xs leading-relaxed text-slate-400">
              {MODE_DESCRIPTIONS[config.mode]}
            </p>
          </section>

          {/* Easy Left Hand Style (only when Easy Two-Hand is active) */}
          {config.mode === 'easy-two-hand' && (
            <section className="space-y-2.5">
              <div className="text-xs font-medium text-slate-400">Easy Left Hand Style</div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onEasyLeftStyleChange('bass')}
                  className={`flex flex-col items-start rounded-xl border px-3.5 py-3 text-left transition-colors ${
                    config.easyLeftStyle === 'bass'
                      ? 'border-amber-400/50 bg-amber-500/12 text-amber-200'
                      : 'border-white/[0.08] bg-[#182032]/70 text-slate-300 hover:border-white/15'
                  }`}
                >
                  <span className="text-xs font-semibold">Single Bass Note</span>
                  <span className="mt-0.5 text-[11px] text-slate-400">
                    One steady root note per bar
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onEasyLeftStyleChange('chords')}
                  className={`flex flex-col items-start rounded-xl border px-3.5 py-3 text-left transition-colors ${
                    config.easyLeftStyle === 'chords'
                      ? 'border-amber-400/50 bg-amber-500/12 text-amber-200'
                      : 'border-white/[0.08] bg-[#182032]/70 text-slate-300 hover:border-white/15'
                  }`}
                >
                  <span className="text-xs font-semibold">Simple Chords</span>
                  <span className="mt-0.5 text-[11px] text-slate-400">
                    Smooth voice-led triads in C3–B3
                  </span>
                </button>
              </div>
            </section>
          )}

          {/* Track / Staff Picker */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-xs font-medium text-slate-400">
                {tracks.length > 0
                  ? `${isMusicXml ? 'Score Staves' : 'MIDI Tracks'} · ${activeTrackCount} of ${tracks.length} active`
                  : 'Track Breakdown'}
              </div>
              {tracks.length > 0 && (
                <button
                  type="button"
                  onClick={onResetAutoDetect}
                  className="flex items-center gap-1 text-xs font-medium text-sky-400 hover:text-sky-300 whitespace-nowrap"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Reset Auto</span>
                </button>
              )}
            </div>

            {tracks.length === 0 ? (
              <div className="rounded-xl border border-white/[0.08] bg-[#0b0f19]/60 px-4 py-3.5 text-xs leading-relaxed text-slate-400">
                {song.source === 'built-in'
                  ? 'This starter melody is already arranged as a clean single-hand line. Switch to Easy 2H above to practice it with Single Bass Note or Simple Chords.'
                  : `This MIDI contains a single combined track. Melody mode extracts the top singing voice automatically; Original mode splits hands at ${midiToNoteName(splitMidiNote, true)}.`}
              </div>
            ) : (
              <>
                {!hasMultipleTracks && (
                  <p className="text-xs leading-relaxed text-slate-400">
                    Single-track MIDI detected. Melody mode runs our Skyline filter to isolate the
                    top line; Original mode splits Right and Left hands at{' '}
                    <span className="font-mono text-slate-200">
                      {midiToNoteName(splitMidiNote, true)}
                    </span>
                    .
                  </p>
                )}

                <div className="space-y-2">
                  {tracks.map((tr) => {
                    const role = config.trackRoles[tr.trackIndex] ?? tr.defaultRole;
                    const isMuted = role === 'mute';
                    const rangeLabel = `${midiToNoteName(tr.minMidi, true)}–${midiToNoteName(tr.maxMidi, true)}`;
                    const displayTitle =
                      tr.name && tr.name.toLowerCase() !== tr.instrumentName.toLowerCase()
                        ? tr.name
                        : tr.instrumentName;
                    const showInstrumentSub =
                      tr.name && tr.name.toLowerCase() !== tr.instrumentName.toLowerCase();

                    return (
                      <div
                        key={tr.trackIndex}
                        className={`rounded-xl border px-3.5 py-3 transition-colors ${
                          isMuted
                            ? 'border-white/[0.05] bg-[#0b0f19]/45 opacity-65'
                            : 'border-white/[0.08] bg-[#182032]/75'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-sm font-semibold text-slate-100">
                              {displayTitle}
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11px] text-slate-400">
                              {showInstrumentSub && (
                                <>
                                  <span className="truncate">{tr.instrumentName}</span>
                                  <span aria-hidden="true">·</span>
                                </>
                              )}
                              <span className="font-mono tabular-nums">{rangeLabel}</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">{tr.noteCount} notes</span>
                            </div>
                          </div>
                        </div>

                        <div className="mt-2.5 grid grid-cols-3 gap-1 rounded-lg border border-white/[0.06] bg-[#0b0f19]/80 p-1">
                          {(
                            [
                              { id: 'right', label: 'Right', activeClass: 'bg-sky-500/20 text-sky-300' },
                              { id: 'left', label: 'Left', activeClass: 'bg-amber-500/20 text-amber-300' },
                              { id: 'mute', label: 'Mute', activeClass: 'bg-slate-700/70 text-slate-200' },
                            ] as const
                          ).map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => onTrackRoleChange(tr.trackIndex, opt.id)}
                              className={`h-8 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                                role === opt.id
                                  ? opt.activeClass
                                  : 'text-slate-400 hover:text-slate-200'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </section>
        </div>

        {/* Footer Export */}
        <div className="border-t border-white/[0.08] px-5 py-3.5 pb-safe">
          <button
            type="button"
            onClick={onExportAdaptedMidi}
            disabled={adaptedNoteCount === 0}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-sky-400/35 bg-sky-500/15 px-4 text-xs font-semibold text-sky-200 transition-colors hover:bg-sky-500/25 disabled:opacity-45"
          >
            <Download className="h-4 w-4" />
            <span>
              Export{' '}
              {config.mode === 'melody'
                ? 'Melody'
                : config.mode === 'easy-two-hand'
                  ? `Easy 2H (${config.easyLeftStyle === 'bass' ? 'Bass' : 'Chords'})`
                  : 'Original'}{' '}
              .MID
            </span>
          </button>
        </div>
      </aside>
    </div>
  );
};
