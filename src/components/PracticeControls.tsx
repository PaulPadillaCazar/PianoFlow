import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  ArrangementMode,
  EasyLeftStyle,
  HandFilter,
  KeyCount,
  SongLoop,
} from '../types';

interface PracticeControlsProps {
  currentTimeMs: number;
  durationMs: number;
  isPlaying: boolean;
  playbackSpeed: number;
  transpose: number;
  loop: SongLoop;
  arrangementMode: ArrangementMode;
  easyLeftStyle: EasyLeftStyle;
  hasLeftHand: boolean;
  handFilter: HandFilter;
  audioPreviewEnabled: boolean;
  waitModeEnabled: boolean;
  upcomingKeyPreview: boolean;
  chordColorsEnabled: boolean;
  outOfRangeCount: number;
  suggestedTranspose: number;
  keyCount: KeyCount;
  onTogglePlay: () => void;
  onRestart: () => void;
  onSeek: (timeMs: number) => void;
  onSpeedChange: (speed: number) => void;
  onTransposeChange: (nextTranspose: number) => void;
  onSetLoopA: () => void;
  onSetLoopB: () => void;
  onClearLoop: () => void;
  onArrangementModeChange: (mode: ArrangementMode) => void;
  onEasyLeftStyleChange: (style: EasyLeftStyle) => void;
  onHandFilterChange: (filter: HandFilter) => void;
  onToggleAudioPreview: () => void;
  onToggleWaitMode: () => void;
  onToggleUpcomingKeyPreview: () => void;
  onToggleChordColors: () => void;
}

function formatTime(ms: number): string {
  const clamped = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export const PracticeControls: React.FC<PracticeControlsProps> = ({
  currentTimeMs,
  durationMs,
  isPlaying,
  playbackSpeed,
  transpose,
  loop,
  arrangementMode,
  easyLeftStyle,
  hasLeftHand,
  handFilter,
  audioPreviewEnabled,
  waitModeEnabled,
  upcomingKeyPreview,
  chordColorsEnabled,
  outOfRangeCount,
  suggestedTranspose,
  keyCount,
  onTogglePlay,
  onRestart,
  onSeek,
  onSpeedChange,
  onTransposeChange,
  onSetLoopA,
  onSetLoopB,
  onClearLoop,
  onArrangementModeChange,
  onEasyLeftStyleChange,
  onHandFilterChange,
  onToggleAudioPreview,
  onToggleWaitMode,
  onToggleUpcomingKeyPreview,
  onToggleChordColors,
}) => {
  const [compact, setCompact] = useState(false);

  const safeDuration = Math.max(1000, durationMs);
  const progressPct = Math.max(0, Math.min(100, (currentTimeMs / safeDuration) * 100));
  const loopAPct = loop.a !== null ? Math.max(0, Math.min(100, (loop.a / safeDuration) * 100)) : null;
  const loopBPct = loop.b !== null ? Math.max(0, Math.min(100, (loop.b / safeDuration) * 100)) : null;
  const hasLoop = loop.a !== null || loop.b !== null;

  return (
    <section
      aria-label="Practice controls"
      className="z-20 shrink-0 border-t border-white/[0.08] bg-[#111827]/95 backdrop-blur-md px-safe pb-safe"
    >
      {/* Out-of-range gentle fit helper for 61-key users */}
      {outOfRangeCount > 0 && suggestedTranspose !== transpose && (
        <div className="flex items-center justify-between gap-2 border-b border-amber-400/20 py-1.5 text-xs text-amber-200">
          <span className="truncate">
            {outOfRangeCount} note{outOfRangeCount === 1 ? '' : 's'} sit outside your {keyCount}-key range.
          </span>
          <button
            type="button"
            onClick={() => onTransposeChange(suggestedTranspose)}
            className="shrink-0 rounded-lg bg-amber-400/15 px-2.5 py-1 text-xs font-semibold text-amber-300 transition-colors hover:bg-amber-400/25 whitespace-nowrap"
          >
            Fit to {keyCount} Keys ({suggestedTranspose > 0 ? `+${suggestedTranspose}` : suggestedTranspose})
          </button>
        </div>
      )}

      {/* Row 1: Progress Scrubber + Compact Drawer Toggle */}
      <div className="flex items-center gap-3 pt-2 pb-1.5">
        <span className="w-10 font-mono text-[11px] text-slate-300 tabular-nums shrink-0">
          {formatTime(currentTimeMs)}
        </span>

        <div className="relative flex flex-1 items-center h-6">
          {/* Background track + A-B loop highlight */}
          <div className="pointer-events-none absolute inset-x-0 h-1.5 rounded-full bg-slate-800 overflow-hidden">
            {loopAPct !== null && loopBPct !== null && loopBPct > loopAPct && (
              <div
                className="absolute top-0 bottom-0 bg-amber-400/35"
                style={{ left: `${loopAPct}%`, width: `${loopBPct - loopAPct}%` }}
              />
            )}
            <div
              className="h-full bg-sky-400/80"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          {loopAPct !== null && (
            <div
              className="pointer-events-none absolute top-1 h-4 w-0.5 bg-amber-400"
              style={{ left: `${loopAPct}%` }}
            />
          )}
          {loopBPct !== null && (
            <div
              className="pointer-events-none absolute top-1 h-4 w-0.5 bg-amber-400"
              style={{ left: `${loopBPct}%` }}
            />
          )}

          <input
            type="range"
            min={0}
            max={safeDuration}
            step={50}
            value={Math.min(safeDuration, Math.max(0, currentTimeMs))}
            onChange={(e) => onSeek(Number(e.target.value))}
            aria-label="Song timeline"
            className="pf-slider relative z-10 w-full"
          />
        </div>

        <span className="w-10 text-right font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
          {formatTime(safeDuration)}
        </span>

        <button
          type="button"
          onClick={() => setCompact((v) => !v)}
          aria-label={compact ? 'Expand practice controls' : 'Minimize practice controls'}
          className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-white/5 hover:text-slate-200 shrink-0"
        >
          {compact ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </button>
      </div>

      {/* Row 2: Main Practice Deck */}
      {!compact && (
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 pb-1.5 pt-0.5">
          {/* Transport */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onTogglePlay}
              className="flex h-11 min-w-[92px] items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 text-xs font-semibold text-slate-950 transition-colors hover:bg-sky-400 active:scale-[0.98] whitespace-nowrap shrink-0"
            >
              {isPlaying ? (
                <>
                  <Pause className="h-4 w-4 fill-current" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="h-4 w-4 fill-current" />
                  <span>Play</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onRestart}
              aria-label="Restart song"
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-[#182032] text-slate-200 transition-colors hover:border-white/20 hover:text-white shrink-0"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>

          {/* Speed Slider (0.25x - 1.50x) */}
          <div className="flex items-center gap-2 rounded-xl border border-white/[0.08] bg-[#0b0f19]/70 px-3 h-11">
            <button
              type="button"
              onClick={() => onSpeedChange(1)}
              title="Tap to reset speed to 1.00x"
              className="text-[11px] font-medium text-slate-400 hover:text-sky-300 whitespace-nowrap"
            >
              Speed
            </button>
            <input
              type="range"
              min={0.25}
              max={1.5}
              step={0.05}
              value={playbackSpeed}
              onChange={(e) => onSpeedChange(Number(e.target.value))}
              aria-label="Playback speed"
              className="pf-slider w-20 sm:w-28"
            />
            <span className="w-10 text-right font-mono text-xs font-medium text-sky-300 tabular-nums">
              {playbackSpeed.toFixed(2)}x
            </span>
          </div>

          {/* A-B Repeat Loop */}
          <div className="flex items-center gap-1 rounded-xl border border-white/[0.08] bg-[#0b0f19]/70 p-1 h-11">
            <span className="hidden sm:flex items-center px-1.5 text-slate-400">
              <Repeat className="h-3.5 w-3.5" />
            </span>
            <button
              type="button"
              onClick={onSetLoopA}
              className={`h-9 min-w-[36px] rounded-lg px-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                loop.a !== null
                  ? 'bg-amber-400/20 text-amber-300'
                  : 'text-slate-300 hover:bg-white/5 hover:text-white'
              }`}
              title="Set loop start point A"
            >
              A
            </button>
            <button
              type="button"
              onClick={onSetLoopB}
              className={`h-9 min-w-[36px] rounded-lg px-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                loop.b !== null
                  ? 'bg-amber-400/20 text-amber-300'
                  : 'text-slate-300 hover:bg-white/5 hover:text-white'
              }`}
              title="Set loop end point B"
            >
              B
            </button>
            {hasLoop && (
              <button
                type="button"
                onClick={onClearLoop}
                aria-label="Clear A-B loop"
                className="flex h-9 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-white/5 hover:text-rose-300"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Transpose (-12, -1, 0, +1, +12) */}
          <div className="flex items-center gap-0.5 rounded-xl border border-white/[0.08] bg-[#0b0f19]/70 p-1 h-11">
            {[-12, -1, 0, 1, 12].map((step) => {
              const isReset = step === 0;
              const label = isReset
                ? transpose === 0
                  ? '0 st'
                  : `${transpose > 0 ? `+${transpose}` : transpose}`
                : step > 0
                  ? `+${step}`
                  : `${step}`;
              return (
                <button
                  key={step}
                  type="button"
                  onClick={() =>
                    onTransposeChange(isReset ? 0 : Math.max(-24, Math.min(24, transpose + step)))
                  }
                  title={isReset ? 'Reset transpose to 0' : `Shift ${label} semitones`}
                  className={`h-9 rounded-lg px-2 font-mono text-[11px] font-medium tabular-nums transition-colors whitespace-nowrap ${
                    isReset
                      ? transpose !== 0
                        ? 'bg-sky-500/20 text-sky-300 min-w-[40px]'
                        : 'text-slate-400 hover:text-slate-200 min-w-[40px]'
                      : 'text-slate-300 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {/* Instant 3-Mode Piano Adapter Switcher (Melody / Easy 2H / Original) */}
          <div className="flex items-center gap-1.5">
            <div
              role="group"
              aria-label="Arrangement mode"
              className="flex items-center gap-0.5 rounded-xl border border-white/[0.08] bg-[#0b0f19]/70 p-1 h-11"
            >
              {(
                [
                  { id: 'melody', label: 'Melody', tip: 'Clean Skyline top melody line' },
                  {
                    id: 'easy-two-hand',
                    label: 'Easy 2H',
                    tip: 'Clean melody + comfortable Left-Hand accompaniment',
                  },
                  { id: 'original', label: 'Original', tip: 'Unmodified unmuted MIDI tracks' },
                ] as const
              ).map((modeTab) => (
                <button
                  key={modeTab.id}
                  type="button"
                  title={modeTab.tip}
                  onClick={() => onArrangementModeChange(modeTab.id)}
                  className={`h-9 rounded-lg px-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    arrangementMode === modeTab.id
                      ? 'bg-[#1e293b] text-sky-300'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {modeTab.label}
                </button>
              ))}
            </div>

            {arrangementMode === 'easy-two-hand' && (
              <div
                role="group"
                aria-label="Easy Left Hand style"
                className="flex items-center gap-0.5 rounded-xl border border-amber-400/25 bg-[#0b0f19]/70 p-1 h-11"
              >
                {(
                  [
                    { id: 'bass', label: 'Bass', tip: 'Single root bass note per bar' },
                    { id: 'chords', label: 'Chords', tip: 'Simple voice-led Left-Hand triads' },
                  ] as const
                ).map((styleOpt) => (
                  <button
                    key={styleOpt.id}
                    type="button"
                    title={styleOpt.tip}
                    onClick={() => onEasyLeftStyleChange(styleOpt.id)}
                    className={`h-9 rounded-lg px-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      easyLeftStyle === styleOpt.id
                        ? 'bg-amber-500/20 text-amber-300'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {styleOpt.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Optional Hand Filter — surfaced when Left Hand notes are active */}
          {hasLeftHand && (
            <div
              role="group"
              aria-label="Hand filter"
              className="flex items-center gap-0.5 rounded-xl border border-white/[0.08] bg-[#0b0f19]/70 p-1 h-11"
            >
              {(
                [
                  { id: 'both', label: 'Both' },
                  { id: 'right', label: 'Right' },
                  { id: 'left', label: 'Left' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onHandFilterChange(tab.id)}
                  className={`h-9 rounded-lg px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    handFilter === tab.id
                      ? 'bg-[#1e293b] text-sky-300'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}

          {/* Optional Visual Helpers, Wait Mode & Silent-First Preview Sound */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleUpcomingKeyPreview}
              title="Pre-highlight the next key(s) on the keyboard before they arrive (off = classic mode)"
              className={`flex h-11 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                upcomingKeyPreview
                  ? 'border-sky-400/50 bg-sky-500/15 text-sky-200'
                  : 'border-white/10 bg-[#182032] text-slate-400 hover:text-slate-200'
              }`}
            >
              <span>Key Preview</span>
            </button>

            <button
              type="button"
              onClick={onToggleChordColors}
              title="Color falling notes and chord labels by incoming chord (off = classic single-hand colors)"
              className={`flex h-11 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                chordColorsEnabled
                  ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200'
                  : 'border-white/10 bg-[#182032] text-slate-400 hover:text-slate-200'
              }`}
            >
              <span>Chord Colors</span>
            </button>

            <button
              type="button"
              onClick={onToggleWaitMode}
              title="Pause waterfall until you press the highlighted key"
              className={`flex h-11 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                waitModeEnabled
                  ? 'border-sky-400/50 bg-sky-500/15 text-sky-200'
                  : 'border-white/10 bg-[#182032] text-slate-300 hover:text-white'
              }`}
            >
              <span>Wait Mode</span>
            </button>

            <button
              type="button"
              onClick={onToggleAudioPreview}
              title={
                audioPreviewEnabled
                  ? 'Mute preview sound (for playing on a real piano)'
                  : 'Turn on optional preview sound to hear the melody'
              }
              className={`flex h-11 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                audioPreviewEnabled
                  ? 'border-sky-400/50 bg-sky-500/15 text-sky-200'
                  : 'border-white/10 bg-[#182032] text-slate-400 hover:text-slate-200'
              }`}
            >
              {audioPreviewEnabled ? (
                <>
                  <Volume2 className="h-4 w-4 text-sky-400" />
                  <span className="hidden sm:inline">Preview On</span>
                </>
              ) : (
                <>
                  <VolumeX className="h-4 w-4" />
                  <span className="hidden sm:inline">Silent</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
