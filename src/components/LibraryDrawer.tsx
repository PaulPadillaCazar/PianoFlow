import React, { useMemo, useRef, useState } from 'react';
import { Download, Music, Search, Trash2, Upload, X } from 'lucide-react';
import type { Song } from '../types';

interface LibraryDrawerProps {
  open: boolean;
  onClose: () => void;
  starterSongs: Song[];
  customSongs: Song[];
  activeSongId: string;
  onSelectSong: (song: Song) => void;
  onDeleteSong: (songId: string) => void;
  onExportMidi: (song: Song) => void;
  onImportMidiFiles: (files: FileList | File[]) => void;
}

function formatDuration(ms: number): string {
  const s = Math.max(1, Math.round(ms / 1000));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem.toString().padStart(2, '0')}`;
}

export const LibraryDrawer: React.FC<LibraryDrawerProps> = ({
  open,
  onClose,
  starterSongs,
  customSongs,
  activeSongId,
  onSelectSong,
  onDeleteSong,
  onExportMidi,
  onImportMidiFiles,
}) => {
  const [filter, setFilter] = useState('');
  const fileRef = useRef<HTMLInputElement | null>(null);

  const q = filter.trim().toLowerCase();

  const filteredCustom = useMemo(
    () =>
      q
        ? customSongs.filter(
            (s) => s.title.toLowerCase().includes(q) || s.subtitle.toLowerCase().includes(q),
          )
        : customSongs,
    [customSongs, q],
  );

  const filteredStarter = useMemo(
    () =>
      q
        ? starterSongs.filter(
            (s) => s.title.toLowerCase().includes(q) || s.subtitle.toLowerCase().includes(q),
          )
        : starterSongs,
    [starterSongs, q],
  );

  if (!open) return null;

  const renderSongRow = (song: Song, deletable: boolean) => {
    const isActive = song.id === activeSongId;
    const trackCount = song.tracks?.length ?? 0;

    return (
      <div
        key={song.id}
        className={`group flex items-center justify-between gap-2 rounded-xl border px-3.5 py-3 transition-colors ${
          isActive
            ? 'border-sky-400/50 bg-sky-500/10'
            : 'border-white/[0.06] bg-[#182032]/70 hover:border-white/15 hover:bg-[#182032]'
        }`}
      >
        <button
          type="button"
          onClick={() => {
            onSelectSong(song);
            onClose();
          }}
          className="min-w-0 flex-1 text-left"
        >
          <div className="truncate text-sm font-semibold text-slate-100">{song.title}</div>
          <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-400">
            <span className="truncate">{song.subtitle}</span>
            {trackCount >= 2 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="shrink-0">{trackCount} tracks</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums shrink-0">{song.bpm} BPM</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums shrink-0">{formatDuration(song.durationMs)}</span>
          </div>
        </button>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onExportMidi(song)}
            aria-label={`Download ${song.title} as MIDI`}
            title="Save .mid copy"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/5 hover:text-sky-300"
          >
            <Download className="h-4 w-4" />
          </button>
          {deletable && (
            <button
              type="button"
              onClick={() => onDeleteSong(song.id)}
              aria-label={`Delete ${song.title}`}
              title="Remove from device"
              className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-rose-500/15 hover:text-rose-300"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        aria-label="MIDI Song Library"
        className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-white/10 bg-[#111827] shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-4 pt-safe">
          <div className="flex items-center gap-2.5">
            <Music className="h-4 w-4 text-sky-400" />
            <h2 className="text-base font-semibold text-slate-100">Song Library</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close library"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-400 hover:bg-white/5 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Search & Local Upload Bar */}
        <div className="border-b border-white/[0.06] px-5 py-3">
          <div className="flex items-center gap-2">
            <div className="flex flex-1 items-center gap-2 rounded-xl border border-white/10 bg-[#0b0f19] px-3 py-2">
              <Search className="h-4 w-4 text-slate-500 shrink-0" />
              <input
                type="text"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder="Filter uploaded & starter songs..."
                className="w-full min-w-0 bg-transparent text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none"
              />
            </div>

            <input
              ref={fileRef}
              type="file"
              multiple
              accept=".mid,.midi,.musicxml,.xml,.mxl,audio/midi,audio/x-midi,application/vnd.recordare.musicxml+xml,application/vnd.recordare.musicxml,application/xml,text/xml"
              className="hidden"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  onImportMidiFiles(e.target.files);
                  onClose();
                }
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              title="Import .mid, .musicxml, .xml, or .mxl files"
              className="flex h-9 items-center gap-1.5 rounded-xl bg-sky-500/15 px-3 text-xs font-semibold text-sky-300 transition-colors hover:bg-sky-500/25 whitespace-nowrap shrink-0"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Load File</span>
            </button>
          </div>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-6 pb-safe">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-400">
              <span>Uploaded Scores & MIDIs</span>
              <span className="font-mono tabular-nums">{filteredCustom.length}</span>
            </div>
            {filteredCustom.length === 0 ? (
              <p className="rounded-xl border border-dashed border-white/10 bg-[#0b0f19]/50 px-4 py-4 text-xs text-slate-400 leading-relaxed">
                Import or drag-and-drop any MusicXML (.musicxml, .xml, .mxl) or MIDI (.mid) file
                onto PianoFlow. Two-hand piano MusicXML scores open ready to play with separated
                Right and Left hands, written chords, and finger numbers.
              </p>
            ) : (
              <div className="space-y-2">
                {filteredCustom.map((song) => renderSongRow(song, true))}
              </div>
            )}
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-400">
              <span>Starter Melodies</span>
              <span className="font-mono tabular-nums">{filteredStarter.length}</span>
            </div>
            <div className="space-y-2">
              {filteredStarter.map((song) => renderSongRow(song, false))}
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
};
