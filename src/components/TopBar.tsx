import React, { useRef } from 'react';
import { Layers, Library, SlidersHorizontal, Upload, X } from 'lucide-react';

interface TopBarProps {
  activeSongTitle: string;
  activeSongSubtitle: string;
  trackCount: number;
  statusError: string | null;
  onDismissError: () => void;
  onImportMidiFiles: (files: FileList | File[]) => void;
  onOpenTracks: () => void;
  onOpenLibrary: () => void;
  onOpenSettings: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  activeSongTitle,
  activeSongSubtitle,
  trackCount,
  statusError,
  onDismissError,
  onImportMidiFiles,
  onOpenTracks,
  onOpenLibrary,
  onOpenSettings,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      onImportMidiFiles(e.target.files);
    }
    e.target.value = '';
  };

  return (
    <header className="relative z-30 shrink-0 border-b border-white/[0.08] bg-[#111827]/95 backdrop-blur-md pt-safe px-safe">
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".mid,.midi,.musicxml,.xml,.mxl,audio/midi,audio/x-midi,application/vnd.recordare.musicxml+xml,application/vnd.recordare.musicxml,application/xml,text/xml"
        onChange={handleFileChange}
        className="hidden"
        aria-label="Import one or more MIDI or MusicXML files"
      />

      <div className="flex h-13 items-center justify-between gap-3">
        {/* Zone 1: Brand + Active Song Context */}
        <div className="flex min-w-0 items-center gap-3">
          <span className="text-base font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0">
            PianoFlow
          </span>
          <span className="hidden sm:inline text-slate-700" aria-hidden="true">
            /
          </span>
          <button
            type="button"
            onClick={onOpenLibrary}
            title="Open song library"
            className="hidden sm:flex min-w-0 flex-col text-left transition-colors hover:text-sky-300"
          >
            <span className="truncate max-w-[220px] md:max-w-[320px] text-xs font-semibold text-slate-200">
              {activeSongTitle}
            </span>
            <span className="truncate max-w-[220px] md:max-w-[320px] text-[11px] text-slate-400">
              {activeSongSubtitle}
            </span>
          </button>
        </div>

        {/* Zone 2: Local Score/MIDI Import, Track Adapter, Library, Settings */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="Import .mid, .musicxml, .xml, or .mxl files (or drag and drop anywhere)"
            className="flex h-10 items-center gap-1.5 rounded-xl bg-sky-500 px-3.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-sky-400 active:scale-[0.98] whitespace-nowrap shrink-0"
          >
            <Upload className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Import Score</span>
            <span className="sm:hidden">Import</span>
          </button>

          <button
            type="button"
            onClick={onOpenTracks}
            title="Choose staves or MIDI tracks, melody cleanup, and Easy Left Hand options"
            className="flex h-10 items-center gap-1.5 rounded-xl border border-white/10 bg-[#182032] px-3 text-xs font-medium text-slate-200 transition-colors hover:border-sky-400/40 hover:text-white whitespace-nowrap shrink-0"
          >
            <Layers className="h-3.5 w-3.5 text-sky-400" />
            <span>{trackCount >= 2 ? `Tracks (${trackCount})` : 'Tracks'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenLibrary}
            aria-label="Open song library"
            className="flex h-10 items-center gap-1.5 rounded-xl border border-white/10 bg-[#182032] px-3 text-xs font-medium text-slate-200 transition-colors hover:border-white/20 hover:text-white whitespace-nowrap shrink-0"
          >
            <Library className="h-3.5 w-3.5 text-slate-300" />
            <span className="hidden md:inline">Library</span>
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Keyboard and practice settings"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-[#182032] text-slate-200 transition-colors hover:border-white/20 hover:text-white shrink-0"
          >
            <SlidersHorizontal className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Inline error feedback */}
      {statusError && (
        <div className="flex items-center justify-between gap-3 border-t border-rose-500/25 bg-rose-950/50 px-3 py-1.5 text-xs text-rose-200">
          <span className="truncate">{statusError}</span>
          <button
            type="button"
            onClick={onDismissError}
            aria-label="Dismiss error"
            className="shrink-0 p-1 text-rose-300 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </header>
  );
};
