import React from 'react';
import { Keyboard, SlidersHorizontal, Usb, X } from 'lucide-react';
import type { HandFilter, KeyCount, PracticeSettings } from '../types';
import type { MidiConnectionState } from '../hooks/useWebMidi';
import { midiToNoteName } from '../lib/pianoGeometry';

interface SettingsDrawerProps {
  open: boolean;
  onClose: () => void;
  settings: PracticeSettings;
  onUpdateSettings: (patch: Partial<PracticeSettings>) => void;
  handFilter: HandFilter;
  onHandFilterChange: (filter: HandFilter) => void;
  midiStatus: MidiConnectionState;
  midiDevices: string[];
}

export const SettingsDrawer: React.FC<SettingsDrawerProps> = ({
  open,
  onClose,
  settings,
  onUpdateSettings,
  handFilter,
  onHandFilterChange,
  midiStatus,
  midiDevices,
}) => {
  if (!open) return null;

  const ToggleRow = ({
    label,
    description,
    checked,
    onChange,
  }: {
    label: string;
    description: string;
    checked: boolean;
    onChange: (val: boolean) => void;
  }) => (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className="flex w-full items-center justify-between gap-4 rounded-xl border border-white/[0.06] bg-[#182032]/70 px-4 py-3 text-left transition-colors hover:border-white/15"
    >
      <div className="min-w-0">
        <div className="text-sm font-medium text-slate-100">{label}</div>
        <div className="mt-0.5 text-xs text-slate-400">{description}</div>
      </div>
      <div
        className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
          checked ? 'bg-sky-500' : 'bg-slate-700'
        }`}
      >
        <div
          className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-transform ${
            checked ? 'translate-x-5.5' : 'translate-x-0.5'
          }`}
        />
      </div>
    </button>
  );

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        aria-label="Keyboard and Practice Settings"
        className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-white/10 bg-[#111827] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-4 pt-safe">
          <div className="flex items-center gap-2.5">
            <SlidersHorizontal className="h-4 w-4 text-sky-400" />
            <h2 className="text-base font-semibold text-slate-100">Keyboard & Practice</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-400 hover:bg-white/5 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6 pb-safe">
          {/* Physical Keyboard Size */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-400">
              <Keyboard className="h-3.5 w-3.5" />
              <span>Keyboard Layout</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-white/[0.08] bg-[#0b0f19] p-1">
              {([61, 76, 88] as KeyCount[]).map((count) => (
                <button
                  key={count}
                  type="button"
                  onClick={() => onUpdateSettings({ keyCount: count })}
                  className={`h-10 rounded-lg text-xs font-semibold transition-colors ${
                    settings.keyCount === count
                      ? 'bg-sky-500 text-slate-950'
                      : 'text-slate-300 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  {count} Keys
                </button>
              ))}
            </div>
            <p className="text-xs text-slate-400">
              Default 61-key layout matches portable Yamaha keyboards (C2 to C7).
            </p>
          </div>

          {/* Screen Zoom / Portrait Focus */}
          <div className="space-y-2.5">
            <div className="text-xs font-medium text-slate-400">Screen View Mode</div>
            <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-white/[0.08] bg-[#0b0f19] p-1">
              <button
                type="button"
                onClick={() => onUpdateSettings({ viewMode: 'fit' })}
                className={`h-10 rounded-lg text-xs font-semibold transition-colors ${
                  settings.viewMode === 'fit'
                    ? 'bg-[#1e293b] text-sky-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Fit All Keys
              </button>
              <button
                type="button"
                onClick={() => onUpdateSettings({ viewMode: 'smart-focus' })}
                className={`h-10 rounded-lg text-xs font-semibold transition-colors ${
                  settings.viewMode === 'smart-focus'
                    ? 'bg-[#1e293b] text-sky-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Smart Focus (3 Oct)
              </button>
            </div>
            <p className="text-xs text-slate-400">
              Smart Focus zooms into 3 octaves around the melody so keys stay large on narrow portrait screens.
            </p>
          </div>

          {/* Visual & Timing Helpers */}
          <div className="space-y-2.5">
            <div className="text-xs font-medium text-slate-400">Visual Guides</div>
            <ToggleRow
              label="Next-Key Preview on Keyboard"
              description="Softly pre-color the upcoming key(s) before they reach the hit line so your fingers can position early."
              checked={settings.upcomingKeyPreview}
              onChange={(val) => onUpdateSettings({ upcomingKeyPreview: val })}
            />
            <ToggleRow
              label="Color by Incoming Chord"
              description="Tint falling bars and show chord names by harmonic change. Turn off for classic single-color melody mode."
              checked={settings.chordColorsEnabled}
              onChange={(val) => onUpdateSettings({ chordColorsEnabled: val })}
            />
            <ToggleRow
              label="Note Names on Bars"
              description="Show pitch labels like C4 and F#4 on falling notes."
              checked={settings.showNoteNames}
              onChange={(val) => onUpdateSettings({ showNoteNames: val })}
            />
            <ToggleRow
              label="Finger Numbers on Bars"
              description="Show written or auto-suggested fingerings (1–5) inside falling bars."
              checked={settings.showFingerNumbers}
              onChange={(val) => onUpdateSettings({ showFingerNumbers: val })}
            />
            <ToggleRow
              label="Auto-Suggest Missing Fingerings"
              description="Automatically compute ergonomic 1–5 fingerings for MIDI files and MusicXML notes without written fingerings."
              checked={settings.autoFingerings}
              onChange={(val) => onUpdateSettings({ autoFingerings: val })}
            />
            <ToggleRow
              label="Silent Beat Pulse"
              description="Subtle hit-line pulse on beat 1 of each measure."
              checked={settings.beatPulseEnabled}
              onChange={(val) => onUpdateSettings({ beatPulseEnabled: val })}
            />

            <div className="rounded-xl border border-white/[0.06] bg-[#182032]/70 px-4 py-3 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-200">Note Look-Ahead Window</span>
                <span className="font-mono text-sky-300 tabular-nums">
                  {(settings.lookAheadMs / 1000).toFixed(1)}s
                </span>
              </div>
              <input
                type="range"
                min={2000}
                max={5000}
                step={250}
                value={settings.lookAheadMs}
                onChange={(e) => onUpdateSettings({ lookAheadMs: Number(e.target.value) })}
                className="pf-slider w-full"
              />
              <div className="flex justify-between text-[11px] text-slate-500">
                <span>Faster scroll (2.0s)</span>
                <span>More reading time (5.0s)</span>
              </div>
            </div>
          </div>

          {/* Real Piano Audio & Hand Selection */}
          <div className="space-y-2.5">
            <div className="text-xs font-medium text-slate-400">Practice Mode & Optional Audio</div>
            <ToggleRow
              label="Audio Preview"
              description="Muted by default for playing on a real piano. Enable to hear the melody."
              checked={settings.audioPreviewEnabled}
              onChange={(val) => onUpdateSettings({ audioPreviewEnabled: val })}
            />
            {settings.audioPreviewEnabled && (
              <ToggleRow
                label="Metronome Click"
                description="Soft tempo click during audio preview playback."
                checked={settings.metronomeEnabled}
                onChange={(val) => onUpdateSettings({ metronomeEnabled: val })}
              />
            )}

            <div className="rounded-xl border border-white/[0.06] bg-[#182032]/70 px-4 py-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-200">Hand Display</span>
                <span className="text-[11px] text-slate-400">
                  MIDI split at {midiToNoteName(settings.splitMidiNote)}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#0b0f19] p-1">
                {(
                  [
                    { id: 'right', label: 'Melody (RH)' },
                    { id: 'both', label: 'Both Hands' },
                    { id: 'left', label: 'Left Only' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onHandFilterChange(opt.id)}
                    className={`h-8 rounded-md text-xs font-medium transition-colors ${
                      handFilter === opt.id
                        ? 'bg-[#1e293b] text-sky-300'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* USB / Bluetooth Web MIDI */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-400">
              <Usb className="h-3.5 w-3.5" />
              <span>USB-MIDI Keyboard & Wait Mode</span>
            </div>
            <ToggleRow
              label="Wait Mode"
              description="Pauses the waterfall at the hit line until you play the expected note."
              checked={settings.waitModeEnabled}
              onChange={(val) => onUpdateSettings({ waitModeEnabled: val })}
            />
            <div className="rounded-xl border border-white/[0.06] bg-[#0b0f19]/80 px-4 py-3 text-xs text-slate-400 leading-relaxed">
              {midiStatus === 'unsupported' ? (
                <span>
                  Web MIDI is not supported in this browser (common on iOS Safari). You can still use Wait Mode by tapping keys on screen, or connect via Chrome on Android/Desktop.
                </span>
              ) : midiStatus === 'denied' ? (
                <span>MIDI access was blocked. Allow MIDI permission in your browser settings to connect a USB keyboard.</span>
              ) : midiDevices.length > 0 ? (
                <div className="space-y-1">
                  <div className="font-medium text-emerald-300">Connected MIDI Input</div>
                  {midiDevices.map((name) => (
                    <div key={name} className="text-slate-300">
                      {name}
                    </div>
                  ))}
                </div>
              ) : (
                <span>
                  Web MIDI ready — plug in a USB-MIDI keyboard (like a Yamaha PSR) and press any key to see it light up live.
                </span>
              )}
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
};
