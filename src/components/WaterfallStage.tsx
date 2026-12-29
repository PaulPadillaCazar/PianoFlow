import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { HandFilter, KeyboardLayout, NoteEvent, Song, SongLoop } from '../types';
import { buildKeyboardLayout, midiToNoteName } from '../lib/pianoGeometry';
import {
  CLASSIC_LEFT_PALETTE,
  CLASSIC_RIGHT_PALETTE,
  analyzeSongChords,
  buildChordSpansFromWrittenChords,
  findChordForTime,
  type ChordPaletteEntry,
  type ChordSpan,
} from '../lib/chordAnalyzer';

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

interface WaterfallStageProps {
  song: Song;
  notes: NoteEvent[];
  harmonyNotes?: NoteEvent[];
  currentTimeRef: React.MutableRefObject<number>;
  isPlaying: boolean;
  isWaitingForKey: boolean;
  waitingMidiNotes: number[];
  visibleRange: { startMidi: number; endMidi: number };
  transpose: number;
  handFilter: HandFilter;
  lookAheadMs: number;
  showNoteNames: boolean;
  showFingerNumbers: boolean;
  beatPulseEnabled: boolean;
  upcomingKeyPreview: boolean;
  chordColorsEnabled: boolean;
  loop: SongLoop;
  isSmartFocus: boolean;
  canPanLeft: boolean;
  canPanRight: boolean;
  onPanOctave: (deltaSemitones: number) => void;
  midiPressedRef: React.MutableRefObject<Set<number>>;
  onPointerKeyDown: (midi: number) => void;
  onPointerKeyUp: (midi: number) => void;
  onTogglePlay: () => void;
}

export const WaterfallStage: React.FC<WaterfallStageProps> = ({
  song,
  notes,
  harmonyNotes,
  currentTimeRef,
  isPlaying,
  isWaitingForKey,
  waitingMidiNotes,
  visibleRange,
  transpose,
  handFilter,
  lookAheadMs,
  showNoteNames,
  showFingerNumbers,
  beatPulseEnabled,
  upcomingKeyPreview,
  chordColorsEnabled,
  loop,
  isSmartFocus,
  canPanLeft,
  canPanRight,
  onPanOctave,
  midiPressedRef,
  onPointerKeyDown,
  onPointerKeyUp,
  onTogglePlay,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [size, setSize] = useState({ width: 900, height: 500 });

  // Active pointer-pressed keys (multi-touch ready)
  const pointerKeysRef = useRef<Map<number, number>>(new Map());
  const sparksRef = useRef<Spark[]>([]);
  const sparkedNotesRef = useRef<Set<string>>(new Set());
  const lastTimeForSparkResetRef = useRef<number>(0);

  // Measure container dynamically across orientation changes & resizes
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setSize({ width: Math.floor(rect.width), height: Math.floor(rect.height) });
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Compute shared pixel-exact keyboard layout
  const layout: KeyboardLayout = useMemo(
    () => buildKeyboardLayout(visibleRange.startMidi, visibleRange.endMidi, size.width),
    [visibleRange.startMidi, visibleRange.endMidi, size.width],
  );

  // Keyboard height tuned for portrait vs. landscape music-stand ergonomics
  const keyboardHeight = useMemo(() => {
    const isShortLandscape = size.height < 520;
    const ratio = isShortLandscape ? 0.25 : 0.23;
    const minH = isShortLandscape ? 74 : 112;
    const maxH = isShortLandscape ? 124 : 168;
    return Math.round(Math.max(minH, Math.min(maxH, size.height * ratio)));
  }, [size.height]);

  const hitLineY = Math.max(80, size.height - keyboardHeight);

  // Filter active adapted notes once per arrangement / handFilter change
  const filteredNotes: NoteEvent[] = useMemo(() => {
    if (handFilter === 'both') return notes;
    return notes.filter((n) => n.hand === handFilter);
  }, [notes, handFilter]);

  // Precompute harmonic chord spans: prefer written MusicXML <harmony> chords when present
  const chordSpans: ChordSpan[] = useMemo(() => {
    if (!chordColorsEnabled) return [];
    if (song.writtenChords && song.writtenChords.length > 0) {
      return buildChordSpansFromWrittenChords(song.writtenChords, song.durationMs, transpose);
    }
    const source = harmonyNotes && harmonyNotes.length > 0 ? harmonyNotes : notes;
    return analyzeSongChords(source, song.bpm, song.timeSignature, transpose);
  }, [
    chordColorsEnabled,
    song.writtenChords,
    song.durationMs,
    harmonyNotes,
    notes,
    song.bpm,
    song.timeSignature,
    transpose,
  ]);

  // Keep latest render parameters in a ref so the 60 FPS loop never tears down
  const renderStateRef = useRef({
    song,
    filteredNotes,
    chordSpans,
    layout,
    size,
    keyboardHeight,
    hitLineY,
    transpose,
    lookAheadMs,
    showNoteNames,
    showFingerNumbers,
    beatPulseEnabled,
    upcomingKeyPreview,
    chordColorsEnabled,
    loop,
    isPlaying,
    isWaitingForKey,
    waitingMidiNotes,
  });

  renderStateRef.current = {
    song,
    filteredNotes,
    chordSpans,
    layout,
    size,
    keyboardHeight,
    hitLineY,
    transpose,
    lookAheadMs,
    showNoteNames,
    showFingerNumbers,
    beatPulseEnabled,
    upcomingKeyPreview,
    chordColorsEnabled,
    loop,
    isPlaying,
    isWaitingForKey,
    waitingMidiNotes,
  };

  // Reset triggered spark cache when song or arrangement changes
  useEffect(() => {
    sparkedNotesRef.current.clear();
    sparksRef.current = [];
  }, [song.id, notes, transpose, handFilter]);

  // 60 FPS Canvas Animation Loop
  useEffect(() => {
    let rafId = 0;
    let lastFrameMs = performance.now();

    const drawRoundedRect = (
      ctx: CanvasRenderingContext2D,
      x: number,
      y: number,
      w: number,
      h: number,
      r: number,
    ) => {
      const radius = Math.max(0, Math.min(r, w / 2, h / 2));
      ctx.beginPath();
      ctx.moveTo(x + radius, y);
      ctx.lineTo(x + w - radius, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
      ctx.lineTo(x + w, y + h - radius);
      ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
      ctx.lineTo(x + radius, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
      ctx.lineTo(x, y + radius);
      ctx.quadraticCurveTo(x, y, x + radius, y);
      ctx.closePath();
    };

    const render = (nowMs: number) => {
      const dtSec = Math.min(0.05, Math.max(0.001, (nowMs - lastFrameMs) / 1000));
      lastFrameMs = nowMs;

      const canvas = canvasRef.current;
      if (!canvas) {
        rafId = requestAnimationFrame(render);
        return;
      }

      const st = renderStateRef.current;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const targetW = Math.floor(st.size.width * dpr);
      const targetH = Math.floor(st.size.height * dpr);

      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        rafId = requestAnimationFrame(render);
        return;
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      const W = st.size.width;
      const H = st.size.height;
      const wfH = st.hitLineY;
      const kbH = st.keyboardHeight;
      const nowSongMs = currentTimeRef.current;

      // Clear spark history if user scrubbed backwards or looped
      if (nowSongMs < lastTimeForSparkResetRef.current - 120) {
        sparkedNotesRef.current.clear();
      }
      lastTimeForSparkResetRef.current = nowSongMs;

      // 1. Deep charcoal waterfall background
      ctx.fillStyle = '#0b0f19';
      ctx.fillRect(0, 0, W, wfH);

      // Subtle vertical octave shading & C/F lane guides
      for (const k of st.layout.keys) {
        if (!k.isBlack) {
          if (k.octave % 2 === 0) {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.012)';
            ctx.fillRect(k.x, 0, k.width, wfH);
          }
          if (k.isC) {
            ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(Math.round(k.x) + 0.5, 0);
            ctx.lineTo(Math.round(k.x) + 0.5, wfH);
            ctx.stroke();
          } else if (k.isF) {
            ctx.strokeStyle = 'rgba(148, 163, 184, 0.075)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(Math.round(k.x) + 0.5, 0);
            ctx.lineTo(Math.round(k.x) + 0.5, wfH);
            ctx.stroke();
          }
        }
      }

      // Subtle darker lanes behind black keys for spatial anchoring
      ctx.fillStyle = 'rgba(2, 6, 23, 0.34)';
      for (const k of st.layout.keys) {
        if (k.isBlack) {
          ctx.fillRect(k.x, 0, k.width, wfH);
        }
      }

      // 2. Scrolling horizontal measure & beat lines
      const msPerBeat = 60000 / Math.max(40, st.song.bpm);
      const beatsPerBar = st.song.timeSignature[0] || 4;
      const leadInMs = 1200;
      const firstBeatIndex = Math.max(0, Math.floor((nowSongMs - leadInMs) / msPerBeat));
      const lastBeatIndex = Math.ceil((nowSongMs + st.lookAheadMs - leadInMs) / msPerBeat);

      let beat1PulseStrength = 0;
      if (st.beatPulseEnabled && st.isPlaying && !st.isWaitingForKey && nowSongMs >= leadInMs - 100) {
        const beatFloat = (nowSongMs - leadInMs) / msPerBeat;
        const barPhase = ((beatFloat % beatsPerBar) + beatsPerBar) % beatsPerBar;
        if (barPhase < 0.35) {
          beat1PulseStrength = 1 - barPhase / 0.35;
        }
      }

      for (let b = firstBeatIndex; b <= lastBeatIndex; b++) {
        const beatMs = leadInMs + b * msPerBeat;
        const y = wfH - ((beatMs - nowSongMs) / st.lookAheadMs) * wfH;
        if (y < 0 || y > wfH) continue;
        const isBarStart = b % beatsPerBar === 0;
        ctx.strokeStyle = isBarStart ? 'rgba(148, 163, 184, 0.16)' : 'rgba(148, 163, 184, 0.05)';
        ctx.lineWidth = isBarStart ? 1.2 : 1;
        ctx.beginPath();
        ctx.moveTo(0, Math.round(y) + 0.5);
        ctx.lineTo(W, Math.round(y) + 0.5);
        ctx.stroke();
      }

      // Optional A-B loop horizontal indicator lines in the waterfall
      const drawLoopLine = (timeMs: number | null, label: string) => {
        if (timeMs === null) return;
        const y = wfH - ((timeMs - nowSongMs) / st.lookAheadMs) * wfH;
        if (y < 0 || y > wfH) return;
        ctx.save();
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
        ctx.setLineDash([6, 5]);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#fbbf24';
        ctx.font = '600 11px "JetBrains Mono", monospace';
        ctx.fillText(`LOOP ${label}`, 10, Math.max(14, y - 5));
        ctx.restore();
      };
      drawLoopLine(st.loop.a, 'A');
      drawLoopLine(st.loop.b, 'B');

      // Optional scrolling harmonic chord labels on chord transitions
      if (st.chordColorsEnabled && st.chordSpans.length > 0) {
        for (const span of st.chordSpans) {
          const y = wfH - ((span.startMs - nowSongMs) / st.lookAheadMs) * wfH;
          if (y < 14 || y > wfH - 4) continue;

          ctx.save();
          // Subtle chord-tinted bar divider accent
          ctx.strokeStyle = `rgba(${span.palette.previewRgb}, 0.24)`;
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.moveTo(0, Math.round(y) + 0.5);
          ctx.lineTo(W, Math.round(y) + 0.5);
          ctx.stroke();

          // Clean floating chord name anchored on the left edge
          ctx.font = '700 11px "JetBrains Mono", monospace';
          const tw = ctx.measureText(span.label).width;
          drawRoundedRect(ctx, 8, y - 20, tw + 12, 18, 5);
          ctx.fillStyle = 'rgba(11, 15, 25, 0.85)';
          ctx.fill();
          ctx.strokeStyle = `rgba(${span.palette.previewRgb}, 0.45)`;
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.fillStyle = span.palette.labelText;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(span.label, 14, y - 11);
          ctx.restore();
        }
      }

      // Helper to resolve note palette (chord color vs classic RH Cyan / LH Amber)
      const getNotePalette = (note: NoteEvent): ChordPaletteEntry => {
        if (st.chordColorsEnabled && st.chordSpans.length > 0) {
          const span = findChordForTime(st.chordSpans, note.startMs);
          if (span) return span.palette;
        }
        return note.hand === 'right' ? CLASSIC_RIGHT_PALETTE : CLASSIC_LEFT_PALETTE;
      };

      // 3. Draw falling note bars + track currently active & upcoming preview keys
      const activeKeyPalette = new Map<number, ChordPaletteEntry>();
      const upcomingKeyPreviewMap = new Map<
        number,
        { palette: ChordPaletteEntry; readiness: number }
      >();
      let hasUpcomingLeftOffscreen = false;
      let hasUpcomingRightOffscreen = false;

      const visibleMin = st.layout.startMidi;
      const visibleMax = st.layout.endMidi;

      // Determine the next upcoming note group for Next-Key Preview on the keyboard
      if (st.upcomingKeyPreview) {
        const previewWindowMs = Math.max(480, Math.min(1150, msPerBeat * 1.15));
        let earliestUpcomingStart = Infinity;

        for (const note of st.filteredNotes) {
          if (note.startMs <= nowSongMs) continue;
          if (note.startMs > nowSongMs + previewWindowMs) break;
          earliestUpcomingStart = note.startMs;
          break;
        }

        if (earliestUpcomingStart < Infinity) {
          const timeUntil = earliestUpcomingStart - nowSongMs;
          const readiness = Math.max(0.25, Math.min(1, 1 - timeUntil / previewWindowMs));
          for (const note of st.filteredNotes) {
            if (note.startMs < earliestUpcomingStart) continue;
            // Group simultaneous notes (chords starting within 65ms of each other)
            if (note.startMs > earliestUpcomingStart + 65) break;
            const shiftedMidi = note.midi + st.transpose;
            upcomingKeyPreviewMap.set(shiftedMidi, {
              palette: getNotePalette(note),
              readiness,
            });
          }
        }
      }

      for (const note of st.filteredNotes) {
        // Early visibility check in time domain
        if (note.endMs < nowSongMs - 40) continue;
        if (note.startMs > nowSongMs + st.lookAheadMs + 120) break;

        const shiftedMidi = note.midi + st.transpose;

        if (shiftedMidi < visibleMin) {
          hasUpcomingLeftOffscreen = true;
          continue;
        }
        if (shiftedMidi > visibleMax) {
          hasUpcomingRightOffscreen = true;
          continue;
        }

        const keyRect = st.layout.byMidi.get(shiftedMidi);
        if (!keyRect) continue;

        const palette = getNotePalette(note);
        const isActiveNow = nowSongMs >= note.startMs && nowSongMs <= note.endMs;
        if (isActiveNow) {
          activeKeyPalette.set(shiftedMidi, palette);
          // Emit restrained studio sparks once when note hits the line
          if (st.isPlaying && !st.isWaitingForKey && !sparkedNotesRef.current.has(note.id)) {
            sparkedNotesRef.current.add(note.id);
            const cx = keyRect.x + keyRect.width / 2;
            const count = 6;
            for (let i = 0; i < count; i++) {
              const angle = -Math.PI * (0.18 + Math.random() * 0.64);
              const speed = 42 + Math.random() * 88;
              sparksRef.current.push({
                x: cx + (Math.random() - 0.5) * keyRect.width * 0.55,
                y: wfH - 2,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                life: 0,
                maxLife: 0.34 + Math.random() * 0.22,
                color: palette.spark,
                size: 1.8 + Math.random() * 1.8,
              });
            }
          }
        }

        const yBottom = wfH - ((note.startMs - nowSongMs) / st.lookAheadMs) * wfH;
        const yTop = wfH - ((note.endMs - nowSongMs) / st.lookAheadMs) * wfH;

        const clampedTop = Math.max(-8, yTop);
        const clampedBottom = Math.min(wfH, yBottom);
        const barHeight = clampedBottom - clampedTop;
        if (barHeight <= 1) continue;

        const padX = keyRect.isBlack ? 1 : Math.min(2.2, keyRect.width * 0.08);
        const bx = keyRect.x + padX;
        const bw = Math.max(4, keyRect.width - padX * 2);

        const grad = ctx.createLinearGradient(bx, clampedTop, bx, clampedBottom);
        if (keyRect.isBlack) {
          grad.addColorStop(0, palette.blackTop);
          grad.addColorStop(1, isActiveNow ? palette.blackActive : palette.blackBottom);
        } else {
          grad.addColorStop(0, palette.whiteTop);
          grad.addColorStop(1, isActiveNow ? palette.whiteActive : palette.whiteBottom);
        }

        ctx.save();
        if (isActiveNow) {
          ctx.shadowColor = palette.glow;
          ctx.shadowBlur = 14;
        }
        drawRoundedRect(ctx, bx, clampedTop, bw, barHeight, Math.min(6, bw * 0.35));
        ctx.fillStyle = grad;
        ctx.fill();

        // Crisp subtle rim highlight
        ctx.strokeStyle = isActiveNow ? 'rgba(255, 255, 255, 0.85)' : palette.rim;
        ctx.lineWidth = isActiveNow ? 1.4 : 1;
        ctx.stroke();
        ctx.restore();

        // Optional note name and written MusicXML finger number labels inside falling bar
        const hasFinger = st.showFingerNumbers && note.finger !== undefined;
        const canDrawNoteName = st.showNoteNames && barHeight >= 18 && bw >= 14;

        if (hasFinger && barHeight >= 18 && bw >= 13) {
          const fingerText = String(note.finger);
          const canStackBoth = canDrawNoteName && barHeight >= 36;
          const badgeR = Math.max(6.5, Math.min(8.5, bw * 0.34));
          const cx = bx + bw / 2;
          // Sit cleanly above the note name when both fit, or near the bottom edge when compact
          const cy = canStackBoth
            ? Math.max(clampedTop + badgeR + 3, clampedBottom - 22 - badgeR * 0.5)
            : clampedBottom - badgeR - 3;

          ctx.save();
          ctx.beginPath();
          ctx.arc(cx, cy, badgeR, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(11, 15, 25, 0.82)';
          ctx.fill();
          ctx.fillStyle = '#f8fafc';
          ctx.font = `700 ${Math.max(9, Math.min(11, Math.floor(badgeR * 1.35)))}px "JetBrains Mono", monospace`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(fingerText, cx, cy + 0.5);
          ctx.restore();

          if (canStackBoth) {
            const fullLabel = midiToNoteName(shiftedMidi, bw >= 26);
            const fontSize = Math.max(9, Math.min(12, Math.floor(bw * 0.42)));
            ctx.fillStyle = '#0b0f19';
            ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'bottom';
            ctx.fillText(fullLabel, cx, clampedBottom - 3);
          }
        } else if (canDrawNoteName) {
          const fullLabel = midiToNoteName(shiftedMidi, bw >= 26);
          const fontSize = Math.max(9, Math.min(12, Math.floor(bw * 0.42)));
          ctx.fillStyle = '#0b0f19';
          ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'bottom';
          ctx.fillText(fullLabel, bx + bw / 2, clampedBottom - 4);
        }
      }

      // Off-screen range cue arrows when notes sit outside 3-octave Smart Focus window
      if (hasUpcomingLeftOffscreen) {
        const edgeGrad = ctx.createLinearGradient(0, 0, 28, 0);
        edgeGrad.addColorStop(0, 'rgba(56, 189, 248, 0.28)');
        edgeGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = edgeGrad;
        ctx.fillRect(0, 0, 28, wfH);
      }
      if (hasUpcomingRightOffscreen) {
        const edgeGrad = ctx.createLinearGradient(W - 28, 0, W, 0);
        edgeGrad.addColorStop(0, 'rgba(56, 189, 248, 0)');
        edgeGrad.addColorStop(1, 'rgba(56, 189, 248, 0.28)');
        ctx.fillStyle = edgeGrad;
        ctx.fillRect(W - 28, 0, 28, wfH);
      }

      // 4. Update & render hit-line sparks
      const sparks = sparksRef.current;
      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        sp.life += dtSec;
        if (sp.life >= sp.maxLife) {
          sparks.splice(i, 1);
          continue;
        }
        sp.x += sp.vx * dtSec;
        sp.y += sp.vy * dtSec;
        sp.vy += 170 * dtSec; // gentle gravity arc
        const alpha = 1 - sp.life / sp.maxLife;
        ctx.globalAlpha = alpha;
        ctx.fillStyle = sp.color;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.size * (0.5 + 0.5 * alpha), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // 5. Glowing Hit Line + subtle Beat-1 pulse
      const pulseAlpha = 0.35 + beat1PulseStrength * 0.45;
      const hitGlow = ctx.createLinearGradient(0, wfH - 18, 0, wfH + 2);
      hitGlow.addColorStop(0, 'rgba(56, 189, 248, 0)');
      hitGlow.addColorStop(1, `rgba(56, 189, 248, ${0.14 + beat1PulseStrength * 0.16})`);
      ctx.fillStyle = hitGlow;
      ctx.fillRect(0, wfH - 18, W, 18);

      ctx.fillStyle = `rgba(125, 211, 252, ${pulseAlpha})`;
      ctx.fillRect(0, wfH - 2, W, 2.5);

      // 6. Synchronized 2D Piano Keyboard
      const userPressed = new Set<number>(midiPressedRef.current);
      pointerKeysRef.current.forEach((m) => userPressed.add(m));
      const waitingSet = new Set<number>(st.isWaitingForKey ? st.waitingMidiNotes : []);

      // Keybed dark base
      ctx.fillStyle = '#090d16';
      ctx.fillRect(0, wfH, W, kbH);

      // Pass A: White keys
      for (const k of st.layout.keys) {
        if (k.isBlack) continue;
        const activePal = activeKeyPalette.get(k.midi);
        const upcoming = !activePal ? upcomingKeyPreviewMap.get(k.midi) : undefined;
        const isUserDown = userPressed.has(k.midi);
        const isWaiting = waitingSet.has(k.midi);

        const kx = k.x + 0.5;
        const kw = Math.max(2, k.width - 1);
        const kh = kbH - 2;

        const keyGrad = ctx.createLinearGradient(kx, wfH, kx, wfH + kh);
        if (isUserDown) {
          keyGrad.addColorStop(0, '#34d399');
          keyGrad.addColorStop(1, '#10b981');
        } else if (activePal) {
          keyGrad.addColorStop(0, activePal.keyTop);
          keyGrad.addColorStop(0.55, activePal.keyMid);
          keyGrad.addColorStop(1, activePal.keyBottom);
        } else {
          keyGrad.addColorStop(0, '#e2e8f0');
          keyGrad.addColorStop(0.08, '#f8fafc');
          keyGrad.addColorStop(0.92, '#f1f5f9');
          keyGrad.addColorStop(1, '#cbd5e1');
        }

        drawRoundedRect(ctx, kx, wfH + 1, kw, kh, Math.min(4, kw * 0.2));
        ctx.fillStyle = keyGrad;
        ctx.fill();

        // Optional Next-Key Preview pre-coloring on white keys
        if (upcoming && !isUserDown) {
          const r = upcoming.readiness;
          const rgb = upcoming.palette.previewRgb;
          drawRoundedRect(ctx, kx, wfH + 1, kw, kh, Math.min(4, kw * 0.2));
          ctx.fillStyle = `rgba(${rgb}, ${(0.15 + r * 0.26).toFixed(3)})`;
          ctx.fill();

          // Anticipation lead strip right below the hit line
          ctx.fillStyle = `rgba(${rgb}, ${(0.55 + r * 0.45).toFixed(3)})`;
          ctx.fillRect(kx + 1, wfH + 1, Math.max(1, kw - 2), 4 + r * 2);

          // Crisp inner outline distinguishing "next up" from "press right now"
          ctx.strokeStyle = `rgba(${rgb}, ${(0.45 + r * 0.45).toFixed(3)})`;
          ctx.lineWidth = 1.6;
          drawRoundedRect(ctx, kx + 1, wfH + 2, Math.max(1, kw - 2), kh - 2.5, 3);
          ctx.stroke();
        } else if (!activePal && !isUserDown) {
          // Top keybed cast shadow
          ctx.fillStyle = 'rgba(15, 23, 42, 0.24)';
          ctx.fillRect(kx, wfH + 1, kw, 4);
        }

        // Subtle Wait-Mode target outline
        if (isWaiting) {
          const pulse = 0.55 + 0.45 * Math.sin(nowMs / 180);
          ctx.strokeStyle = `rgba(56, 189, 248, ${pulse})`;
          ctx.lineWidth = 2.5;
          drawRoundedRect(ctx, kx + 1.5, wfH + 2.5, kw - 3, kh - 3, 3);
          ctx.stroke();
        }

        // C-octave marker anchored cleanly near key bottom
        if (k.isC && kw >= 11) {
          const isMiddleC = k.midi === 60;
          ctx.fillStyle =
            activePal || isUserDown
              ? '#0b0f19'
              : isMiddleC
                ? '#0284c7'
                : '#64748b';
          ctx.font = `${isMiddleC ? 700 : 600} ${Math.max(9, Math.min(12, Math.floor(kw * 0.42)))}px "JetBrains Mono", monospace`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'bottom';
          ctx.fillText(k.name, kx + kw / 2, wfH + kh - 6);
        }
      }

      // Pass B: Black keys (61% height of white keys)
      const blackH = Math.round(kbH * 0.61);
      for (const k of st.layout.keys) {
        if (!k.isBlack) continue;
        const activePal = activeKeyPalette.get(k.midi);
        const upcoming = !activePal ? upcomingKeyPreviewMap.get(k.midi) : undefined;
        const isUserDown = userPressed.has(k.midi);
        const isWaiting = waitingSet.has(k.midi);

        const kx = k.x;
        const kw = Math.max(2, k.width);

        // Soft cast shadow behind black key
        ctx.fillStyle = 'rgba(2, 6, 23, 0.55)';
        drawRoundedRect(ctx, kx + 1, wfH + 2, kw + 1, blackH + 2, 3);
        ctx.fill();

        const bGrad = ctx.createLinearGradient(kx, wfH, kx, wfH + blackH);
        if (isUserDown) {
          bGrad.addColorStop(0, '#10b981');
          bGrad.addColorStop(1, '#34d399');
        } else if (activePal) {
          bGrad.addColorStop(0, activePal.blackTop);
          bGrad.addColorStop(1, activePal.blackBottom);
        } else {
          bGrad.addColorStop(0, '#1e293b');
          bGrad.addColorStop(0.84, '#0f172a');
          bGrad.addColorStop(1, '#334155');
        }

        drawRoundedRect(ctx, kx, wfH + 1, kw, blackH, Math.min(3.5, kw * 0.25));
        ctx.fillStyle = bGrad;
        ctx.fill();

        // Optional Next-Key Preview pre-coloring on black keys
        if (upcoming && !isUserDown) {
          const r = upcoming.readiness;
          const rgb = upcoming.palette.previewRgb;
          drawRoundedRect(ctx, kx, wfH + 1, kw, blackH, Math.min(3.5, kw * 0.25));
          ctx.fillStyle = `rgba(${rgb}, ${(0.18 + r * 0.3).toFixed(3)})`;
          ctx.fill();
          ctx.strokeStyle = `rgba(${rgb}, ${(0.55 + r * 0.45).toFixed(3)})`;
          ctx.lineWidth = 1.6;
          ctx.stroke();

          // Small glowing finger target cue near tip of black key
          if (kw >= 8) {
            ctx.fillStyle = `rgba(${rgb}, ${(0.7 + r * 0.3).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(kx + kw / 2, wfH + blackH - 8, Math.min(3.2, kw * 0.22), 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (!activePal && !isUserDown && kw >= 8) {
          // Subtle inner top facet on unpressed ebony keys
          ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
          ctx.fillRect(kx + 2, wfH + 3, kw - 4, blackH - 10);
        }

        if (isWaiting) {
          const pulse = 0.55 + 0.45 * Math.sin(nowMs / 180);
          ctx.strokeStyle = `rgba(125, 211, 252, ${pulse})`;
          ctx.lineWidth = 2;
          drawRoundedRect(ctx, kx + 1, wfH + 2, kw - 2, blackH - 2, 3);
          ctx.stroke();
        }
      }

      // 7. Clean Wait-Mode inline callout above expected key
      if (st.isWaitingForKey && st.waitingMidiNotes.length > 0) {
        const names = st.waitingMidiNotes.map((m) => midiToNoteName(m, true)).join(' + ');
        const firstKey = st.layout.byMidi.get(st.waitingMidiNotes[0]);
        const cx = firstKey
          ? Math.max(84, Math.min(W - 84, firstKey.x + firstKey.width / 2))
          : W / 2;
        const cy = wfH - 28;
        ctx.save();
        ctx.font = '600 12px "Plus Jakarta Sans", sans-serif';
        const label = `Play ${names}`;
        const tw = ctx.measureText(label).width;
        const boxW = tw + 22;
        const boxH = 26;
        drawRoundedRect(ctx, cx - boxW / 2, cy - boxH / 2, boxW, boxH, 8);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.7)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.fillStyle = '#e0f2fe';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, cx, cy);
        ctx.restore();
      }

      ctx.restore();
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [currentTimeRef, midiPressedRef]);

  // Accurate pointer -> MIDI key hit testing (black keys checked before white keys)
  const hitTestPianoKey = (clientX: number, clientY: number): number | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;

    if (y < hitLineY) return null;

    const blackH = Math.round(keyboardHeight * 0.61);
    if (y <= hitLineY + blackH) {
      for (const k of layout.keys) {
        if (k.isBlack && x >= k.x && x <= k.x + k.width) {
          return k.midi;
        }
      }
    }
    for (const k of layout.keys) {
      if (!k.isBlack && x >= k.x && x <= k.x + k.width) {
        return k.midi;
      }
    }
    return null;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const midi = hitTestPianoKey(e.clientX, e.clientY);
    if (midi !== null) {
      e.currentTarget.setPointerCapture(e.pointerId);
      pointerKeysRef.current.set(e.pointerId, midi);
      onPointerKeyDown(midi);
    } else {
      // Tapping the waterfall field itself conveniently toggles Play/Pause on a music stand!
      onTogglePlay();
    }
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const midi = pointerKeysRef.current.get(e.pointerId);
    if (midi !== undefined) {
      pointerKeysRef.current.delete(e.pointerId);
      onPointerKeyUp(midi);
    }
  };

  return (
    <div ref={containerRef} className="relative flex-1 min-h-0 w-full overflow-hidden select-none">
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUpOrCancel}
        onPointerCancel={handlePointerUpOrCancel}
        className="block h-full w-full cursor-pointer touch-none"
        aria-label="PianoFlow falling notes waterfall and interactive keyboard"
      />

      {/* Smart Focus (3-octave zoom) quick pan controls — subtle & out of the way */}
      {isSmartFocus && (
        <div className="pointer-events-none absolute top-2.5 inset-x-3 flex items-center justify-between">
          <button
            type="button"
            disabled={!canPanLeft}
            onClick={() => onPanOctave(-12)}
            aria-label="Pan keyboard left one octave"
            className="pointer-events-auto flex h-11 min-w-[44px] items-center justify-center gap-1 rounded-xl border border-white/10 bg-[#111827]/85 px-2.5 text-xs font-medium text-slate-200 backdrop-blur-md transition-colors hover:bg-[#182032] disabled:opacity-35"
          >
            <ChevronLeft className="h-4 w-4" />
            <span className="hidden sm:inline font-mono tabular-nums">
              {midiToNoteName(visibleRange.startMidi)}
            </span>
          </button>

          <span className="rounded-lg bg-[#0b0f19]/75 px-2.5 py-1 font-mono text-[11px] text-slate-400 backdrop-blur-sm tabular-nums">
            Focus · {midiToNoteName(visibleRange.startMidi)}–{midiToNoteName(visibleRange.endMidi)}
          </span>

          <button
            type="button"
            disabled={!canPanRight}
            onClick={() => onPanOctave(12)}
            aria-label="Pan keyboard right one octave"
            className="pointer-events-auto flex h-11 min-w-[44px] items-center justify-center gap-1 rounded-xl border border-white/10 bg-[#111827]/85 px-2.5 text-xs font-medium text-slate-200 backdrop-blur-md transition-colors hover:bg-[#182032] disabled:opacity-35"
          >
            <span className="hidden sm:inline font-mono tabular-nums">
              {midiToNoteName(visibleRange.endMidi)}
            </span>
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
};
