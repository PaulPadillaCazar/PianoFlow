import type { HandType, MidiTrackInfo, NoteEvent, Song, TrackRole } from '../types';

const GM_INSTRUMENTS: readonly string[] = [
  'Acoustic Grand Piano', 'Bright Acoustic Piano', 'Electric Grand Piano', 'Honky-tonk Piano',
  'Electric Piano 1', 'Electric Piano 2', 'Harpsichord', 'Clavinet',
  'Celesta', 'Glockenspiel', 'Music Box', 'Vibraphone',
  'Marimba', 'Xylophone', 'Tubular Bells', 'Dulcimer',
  'Drawbar Organ', 'Percussive Organ', 'Rock Organ', 'Church Organ',
  'Reed Organ', 'Accordion', 'Harmonica', 'Tango Accordion',
  'Acoustic Guitar (Nylon)', 'Acoustic Guitar (Steel)', 'Electric Guitar (Jazz)', 'Electric Guitar (Clean)',
  'Electric Guitar (Muted)', 'Overdriven Guitar', 'Distortion Guitar', 'Guitar Harmonics',
  'Acoustic Bass', 'Electric Bass (Finger)', 'Electric Bass (Pick)', 'Fretless Bass',
  'Slap Bass 1', 'Slap Bass 2', 'Synth Bass 1', 'Synth Bass 2',
  'Violin', 'Viola', 'Cello', 'Contrabass',
  'Tremolo Strings', 'Pizzicato Strings', 'Orchestral Harp', 'Timpani',
  'String Ensemble 1', 'String Ensemble 2', 'Synth Strings 1', 'Synth Strings 2',
  'Choir Aahs', 'Voice Oohs', 'Synth Voice', 'Orchestra Hit',
  'Trumpet', 'Trombone', 'Tuba', 'Muted Trumpet',
  'French Horn', 'Brass Section', 'Synth Brass 1', 'Synth Brass 2',
  'Soprano Sax', 'Alto Sax', 'Tenor Sax', 'Baritone Sax',
  'Oboe', 'English Horn', 'Bassoon', 'Clarinet',
  'Piccolo', 'Flute', 'Recorder', 'Pan Flute',
  'Blown Bottle', 'Shakuhachi', 'Whistle', 'Ocarina',
  'Lead 1 (Square)', 'Lead 2 (Sawtooth)', 'Lead 3 (Calliope)', 'Lead 4 (Chiff)',
  'Lead 5 (Charang)', 'Lead 6 (Voice)', 'Lead 7 (Fifths)', 'Lead 8 (Bass + Lead)',
  'Pad 1 (New Age)', 'Pad 2 (Warm)', 'Pad 3 (Polysynth)', 'Pad 4 (Choir)',
  'Pad 5 (Bowed)', 'Pad 6 (Metallic)', 'Pad 7 (Halo)', 'Pad 8 (Sweep)',
  'FX 1 (Rain)', 'FX 2 (Soundtrack)', 'FX 3 (Crystal)', 'FX 4 (Atmosphere)',
  'FX 5 (Brightness)', 'FX 6 (Goblins)', 'FX 7 (Echoes)', 'FX 8 (Sci-Fi)',
  'Sitar', 'Banjo', 'Shamisen', 'Koto',
  'Kalimba', 'Bagpipe', 'Fiddle', 'Shanai',
  'Tinkle Bell', 'Agogo', 'Steel Drums', 'Woodblock',
  'Taiko Drum', 'Melodic Tom', 'Synth Drum', 'Reverse Cymbal',
  'Guitar Fret Noise', 'Breath Noise', 'Seashore', 'Bird Tweet',
  'Telephone Ring', 'Helicopter', 'Applause', 'Gunshot',
];

function getGmInstrumentName(program: number | null): string {
  if (program === null || program < 0 || program >= GM_INSTRUMENTS.length) {
    return 'Piano / Unspecified';
  }
  return GM_INSTRUMENTS[program];
}

interface RawMidiNote {
  midi: number;
  startTick: number;
  endTick: number;
  velocity: number;
  trackIndex: number;
}

interface TempoEvent {
  tick: number;
  usPerQuarter: number;
}

class BinaryReader {
  private view: DataView;
  public pos = 0;

  constructor(buffer: ArrayBuffer) {
    this.view = new DataView(buffer);
  }

  get length(): number {
    return this.view.byteLength;
  }

  readUint8(): number {
    if (this.pos >= this.view.byteLength) throw new Error('Unexpected end of MIDI file');
    return this.view.getUint8(this.pos++);
  }

  readUint16(): number {
    if (this.pos + 2 > this.view.byteLength) throw new Error('Unexpected end of MIDI file');
    const val = this.view.getUint16(this.pos, false);
    this.pos += 2;
    return val;
  }

  readUint32(): number {
    if (this.pos + 4 > this.view.byteLength) throw new Error('Unexpected end of MIDI file');
    const val = this.view.getUint32(this.pos, false);
    this.pos += 4;
    return val;
  }

  readString(len: number): string {
    let out = '';
    for (let i = 0; i < len; i++) {
      out += String.fromCharCode(this.readUint8());
    }
    return out;
  }

  readVarLen(): number {
    let value = 0;
    let count = 0;
    while (count < 4) {
      const b = this.readUint8();
      value = (value << 7) | (b & 0x7f);
      count++;
      if ((b & 0x80) === 0) break;
    }
    return value;
  }

  skip(bytes: number): void {
    this.pos = Math.min(this.view.byteLength, this.pos + bytes);
  }
}

/**
 * Pure TypeScript Standard MIDI File (Format 0 & Format 1) parser.
 * Preserves per-track metadata (GM instrument, track name, pitch range) and smart hand defaults.
 */
export function parseMidiFile(
  buffer: ArrayBuffer,
  fileName: string,
  splitMidiNote = 60,
): Song {
  const reader = new BinaryReader(buffer);

  const headerChunk = reader.readString(4);
  if (headerChunk !== 'MThd') {
    throw new Error('This file is not a valid Standard MIDI (.mid) file.');
  }

  const headerLen = reader.readUint32();
  const format = reader.readUint16();
  const numTracks = reader.readUint16();
  const timeDivision = reader.readUint16();
  if (headerLen > 6) reader.skip(headerLen - 6);

  if (format > 2) {
    throw new Error(`Unsupported MIDI format (${format}).`);
  }

  const isSmpte = (timeDivision & 0x8000) !== 0;
  const ticksPerQuarter = isSmpte ? 480 : Math.max(1, timeDivision);

  const tempoEvents: TempoEvent[] = [{ tick: 0, usPerQuarter: 500000 }];
  let timeSignature: [number, number] = [4, 4];
  const rawNotes: RawMidiNote[] = [];
  const trackNames = new Map<number, string>();
  const trackPrograms = new Map<number, number>();
  let detectedSongTitle = '';

  for (let t = 0; t < numTracks && reader.pos + 8 <= reader.length; t++) {
    const chunkId = reader.readString(4);
    const chunkLen = reader.readUint32();
    const trackEnd = Math.min(reader.length, reader.pos + chunkLen);

    if (chunkId !== 'MTrk') {
      reader.pos = trackEnd;
      continue;
    }

    let absTick = 0;
    let runningStatus = 0;
    const activeNotes = new Map<string, Array<{ startTick: number; velocity: number }>>();

    while (reader.pos < trackEnd) {
      const delta = reader.readVarLen();
      absTick += delta;
      if (reader.pos >= trackEnd) break;

      let statusByte = reader.readUint8();
      if (statusByte < 0x80) {
        reader.pos -= 1;
        statusByte = runningStatus;
      } else if (statusByte < 0xf0) {
        runningStatus = statusByte;
      }

      if (statusByte === 0xff) {
        const metaType = reader.readUint8();
        const metaLen = reader.readVarLen();
        const metaEnd = Math.min(trackEnd, reader.pos + metaLen);

        if (metaType === 0x51 && metaLen === 3) {
          const b1 = reader.readUint8();
          const b2 = reader.readUint8();
          const b3 = reader.readUint8();
          const usPerQuarter = (b1 << 16) | (b2 << 8) | b3;
          if (usPerQuarter > 0) {
            tempoEvents.push({ tick: absTick, usPerQuarter });
          }
        } else if (metaType === 0x58 && metaLen >= 2) {
          const num = reader.readUint8();
          const denPow = reader.readUint8();
          if (num > 0 && denPow <= 5) {
            timeSignature = [num, Math.pow(2, denPow)];
          }
        } else if (metaType === 0x03 && metaLen > 0 && metaLen < 100) {
          const text = reader.readString(metaLen).replace(/[^\x20-\x7e]/g, '').trim();
          if (text) {
            if (!trackNames.has(t)) trackNames.set(t, text);
            if (
              !detectedSongTitle &&
              t === 0 &&
              !/^(track|piano|right|left|untitled|melody|bass|channel|tempo|meta)/i.test(text)
            ) {
              detectedSongTitle = text;
            }
          }
        }

        reader.pos = metaEnd;
        continue;
      }

      if (statusByte === 0xf0 || statusByte === 0xf7) {
        const syxLen = reader.readVarLen();
        reader.skip(syxLen);
        continue;
      }

      const eventType = statusByte & 0xf0;
      const channel = statusByte & 0x0f;

      if (eventType === 0x80 || eventType === 0x90) {
        const midi = reader.readUint8();
        const velocity = reader.readUint8();

        // Skip GM percussion channel 10 (index 9)
        if (channel === 9) continue;

        const key = `${channel}:${midi}`;
        const isNoteOn = eventType === 0x90 && velocity > 0;

        if (isNoteOn) {
          const stack = activeNotes.get(key) ?? [];
          stack.push({ startTick: absTick, velocity: velocity / 127 });
          activeNotes.set(key, stack);
        } else {
          const stack = activeNotes.get(key);
          const started = stack?.shift();
          if (started) {
            rawNotes.push({
              midi,
              startTick: started.startTick,
              endTick: Math.max(started.startTick + 1, absTick),
              velocity: started.velocity,
              trackIndex: t,
            });
          }
        }
      } else if (eventType === 0xc0) {
        const program = reader.readUint8();
        if (channel !== 9 && !trackPrograms.has(t)) {
          trackPrograms.set(t, program);
        }
      } else if (eventType === 0xa0 || eventType === 0xb0 || eventType === 0xe0) {
        reader.skip(2);
      } else if (eventType === 0xd0) {
        reader.skip(1);
      } else {
        reader.pos = trackEnd;
        break;
      }
    }

    for (const [key, stack] of activeNotes.entries()) {
      const midi = Number(key.split(':')[1]);
      for (const started of stack) {
        rawNotes.push({
          midi,
          startTick: started.startTick,
          endTick: Math.max(started.startTick + ticksPerQuarter / 2, absTick),
          velocity: started.velocity,
          trackIndex: t,
        });
      }
    }

    reader.pos = trackEnd;
  }

  if (rawNotes.length === 0) {
    throw new Error('No playable piano notes were found in this MIDI file.');
  }

  // Build tempo map
  tempoEvents.sort((a, b) => a.tick - b.tick);
  const compactTempos: TempoEvent[] = [];
  for (const te of tempoEvents) {
    if (compactTempos.length > 0 && compactTempos[compactTempos.length - 1].tick === te.tick) {
      compactTempos[compactTempos.length - 1] = te;
    } else {
      compactTempos.push(te);
    }
  }

  const tempoSegments: Array<{ tick: number; ms: number; usPerQuarter: number }> = [];
  let accumMs = 0;
  let prevTick = 0;
  let prevUs = compactTempos[0].usPerQuarter;
  for (const te of compactTempos) {
    accumMs += ((te.tick - prevTick) * prevUs) / (ticksPerQuarter * 1000);
    tempoSegments.push({ tick: te.tick, ms: accumMs, usPerQuarter: te.usPerQuarter });
    prevTick = te.tick;
    prevUs = te.usPerQuarter;
  }

  const tickToMs = (tick: number): number => {
    let seg = tempoSegments[0];
    for (let i = 1; i < tempoSegments.length; i++) {
      if (tempoSegments[i].tick <= tick) seg = tempoSegments[i];
      else break;
    }
    return seg.ms + ((tick - seg.tick) * seg.usPerQuarter) / (ticksPerQuarter * 1000);
  };

  // Compute per-track statistics and smart default hand roles
  const statsByTrack = new Map<
    number,
    { sum: number; count: number; min: number; max: number }
  >();
  for (const rn of rawNotes) {
    const entry = statsByTrack.get(rn.trackIndex) ?? {
      sum: 0,
      count: 0,
      min: 127,
      max: 0,
    };
    entry.sum += rn.midi;
    entry.count++;
    if (rn.midi < entry.min) entry.min = rn.midi;
    if (rn.midi > entry.max) entry.max = rn.midi;
    statsByTrack.set(rn.trackIndex, entry);
  }

  const trackEntries = Array.from(statsByTrack.entries()).map(([trackIndex, st]) => {
    const program = trackPrograms.get(trackIndex) ?? null;
    const instrumentName = getGmInstrumentName(program);
    const name = trackNames.get(trackIndex) || instrumentName || `Track ${trackIndex + 1}`;
    const avgMidi = Math.round(st.sum / Math.max(1, st.count));
    return {
      trackIndex,
      name,
      program,
      instrumentName,
      noteCount: st.count,
      minMidi: st.min,
      maxMidi: st.max,
      avgMidi,
    };
  });

  // Auto-assign intelligent default roles per track
  const defaultRoleMap = new Map<number, TrackRole>();
  if (trackEntries.length === 1) {
    defaultRoleMap.set(trackEntries[0].trackIndex, 'right');
  } else if (trackEntries.length === 2) {
    const [t0, t1] = trackEntries;
    const isRightName = (name: string) => /\b(right(\s*hand)?|rh)\b/i.test(name);
    const isLeftName = (name: string) => /\b(left(\s*hand)?|lh)\b/i.test(name);
    if (
      (isRightName(t0.name) && isLeftName(t1.name)) ||
      (isRightName(t0.name) && !isRightName(t1.name)) ||
      (!isLeftName(t0.name) && isLeftName(t1.name))
    ) {
      defaultRoleMap.set(t0.trackIndex, 'right');
      defaultRoleMap.set(t1.trackIndex, 'left');
    } else if (
      (isRightName(t1.name) && isLeftName(t0.name)) ||
      (isRightName(t1.name) && !isRightName(t0.name)) ||
      (!isLeftName(t1.name) && isLeftName(t0.name))
    ) {
      defaultRoleMap.set(t1.trackIndex, 'right');
      defaultRoleMap.set(t0.trackIndex, 'left');
    } else {
      const [a, b] = [...trackEntries].sort((x, y) => y.avgMidi - x.avgMidi);
      defaultRoleMap.set(a.trackIndex, 'right');
      defaultRoleMap.set(b.trackIndex, 'left');
    }
  } else {
    // 3+ tracks: pick the cleanest lead/melody track(s) for Right Hand, bass/accompaniment for Left Hand,
    // and mute pad/FX/filler tracks by default (user can toggle any track anytime in Track Picker)
    const scoredForMelody = trackEntries.map((tr) => {
      let score = 0;
      const lowerName = `${tr.name} ${tr.instrumentName}`.toLowerCase();
      if (/(melody|vocal|voice|lead|right|rh|soprano|flute|violin|piano)/i.test(lowerName)) {
        score += 35;
      }
      if (/(bass|left|lh|cello|tuba|drum|percussion|fx|pad|sweep|applause)/i.test(lowerName)) {
        score -= 40;
      }
      if (tr.program !== null) {
        if (tr.program <= 7) score += 20; // Piano family
        else if (tr.program >= 80 && tr.program <= 87) score += 18; // Lead synth
        else if (tr.program >= 72 && tr.program <= 79) score += 15; // Woodwind/flute
        else if (tr.program >= 32 && tr.program <= 39) score -= 45; // Bass family
        else if (tr.program >= 88 && tr.program <= 103) score -= 25; // Pads / FX
      }
      // Prefer melody register (MIDI 60..80)
      if (tr.avgMidi >= 58 && tr.avgMidi <= 82) score += 25;
      else if (tr.avgMidi < 50) score -= 30;
      // Prefer tracks with substantial note count
      score += Math.min(20, tr.noteCount / 15);
      return { tr, score };
    });

    scoredForMelody.sort((a, b) => b.score - a.score);
    const primaryMelodyId = scoredForMelody[0].tr.trackIndex;
    defaultRoleMap.set(primaryMelodyId, 'right');

    // Pick best lower/accompaniment track (piano LH or bass) for Left Hand
    const remaining = trackEntries.filter((tr) => tr.trackIndex !== primaryMelodyId);
    const scoredForLeft = remaining.map((tr) => {
      let score = 0;
      const lowerName = `${tr.name} ${tr.instrumentName}`.toLowerCase();
      if (/(left|lh|bass|piano|accomp|chord)/i.test(lowerName)) score += 30;
      if (/(fx|sweep|applause|soundtrack|drum)/i.test(lowerName)) score -= 45;
      if (tr.avgMidi >= 34 && tr.avgMidi <= 59) score += 28;
      if (tr.program !== null && tr.program <= 7) score += 20; // Piano LH
      if (tr.program !== null && tr.program >= 32 && tr.program <= 39) score += 16; // Bass
      score += Math.min(15, tr.noteCount / 20);
      return { tr, score };
    });
    scoredForLeft.sort((a, b) => b.score - a.score);
    if (scoredForLeft.length > 0 && scoredForLeft[0].score > 0) {
      defaultRoleMap.set(scoredForLeft[0].tr.trackIndex, 'left');
    }

    // Any additional tracks default to muted (unless they are also Piano tracks in melody register)
    for (const tr of trackEntries) {
      if (defaultRoleMap.has(tr.trackIndex)) continue;
      const isSecondPiano = tr.program !== null && tr.program <= 7 && tr.noteCount >= 16;
      if (isSecondPiano) {
        defaultRoleMap.set(tr.trackIndex, tr.avgMidi >= splitMidiNote ? 'right' : 'left');
      } else {
        defaultRoleMap.set(tr.trackIndex, 'mute');
      }
    }
  }

  const tracks: MidiTrackInfo[] = trackEntries.map((tr) => ({
    ...tr,
    defaultRole: defaultRoleMap.get(tr.trackIndex) ?? 'right',
  }));

  // Convert note times to ms with a clean 1.2s lead-in
  let earliestMs = Infinity;
  const converted = rawNotes.map((rn) => {
    const startMs = tickToMs(rn.startTick);
    const endMs = Math.max(startMs + 80, tickToMs(rn.endTick));
    if (startMs < earliestMs) earliestMs = startMs;
    const role = defaultRoleMap.get(rn.trackIndex) ?? 'right';
    const hand: HandType =
      tracks.length >= 2
        ? role === 'left'
          ? 'left'
          : 'right'
        : rn.midi >= splitMidiNote
          ? 'right'
          : 'left';
    return { rn, startMs, endMs, hand };
  });

  const leadInOffset = earliestMs > 1200 ? earliestMs - 1200 : 0;
  let maxEndMs = 0;
  let hasLeftHand = false;

  const notes: NoteEvent[] = converted
    .map((item, idx) => {
      const startMs = Math.round(item.startMs - leadInOffset);
      const endMs = Math.round(item.endMs - leadInOffset);
      if (endMs > maxEndMs) maxEndMs = endMs;
      if (item.hand === 'left') hasLeftHand = true;
      return {
        id: `midi-${idx}`,
        midi: Math.max(21, Math.min(108, item.rn.midi)),
        startMs,
        endMs,
        velocity: Number(item.rn.velocity.toFixed(2)),
        hand: item.hand,
        trackIndex: item.rn.trackIndex,
      };
    })
    .sort((a, b) => a.startMs - b.startMs || a.midi - b.midi);

  const primaryBpm = Math.round(60000000 / Math.max(100000, compactTempos[0].usPerQuarter));
  const cleanFileName = fileName
    .replace(/\.(mid|midi)$/i, '')
    .replace(/[_-]+(multitrack|both|rh|lh)$/i, '')
    .replace(/[_-]+/g, ' ')
    .trim();

  return {
    id: `midi-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title: detectedSongTitle || cleanFileName || 'Uploaded MIDI Song',
    subtitle: `${tracks.length} track${tracks.length === 1 ? '' : 's'} · ${notes.length} notes`,
    source: 'midi',
    bpm: Math.max(40, Math.min(240, primaryBpm)),
    timeSignature,
    durationMs: maxEndMs + 1500,
    hasLeftHand,
    notes,
    tracks,
    createdAt: Date.now(),
  };
}

/**
 * Encodes any PianoFlow Song (or adapted note subset) into a downloadable Standard MIDI File (.mid).
 */
export function exportSongToMidi(
  song: Song,
  transpose = 0,
  notesOverride?: NoteEvent[],
): Uint8Array {
  const ticksPerQuarter = 480;
  const usPerQuarter = Math.round(60000000 / Math.max(40, song.bpm));
  const sourceNotes = notesOverride ?? song.notes;

  const writeVarLen = (val: number): number[] => {
    let buffer = val & 0x7f;
    const out: number[] = [];
    while ((val >>= 7) > 0) {
      buffer <<= 8;
      buffer |= (val & 0x7f) | 0x80;
    }
    while (true) {
      out.push(buffer & 0xff);
      if (buffer & 0x80) buffer >>= 8;
      else break;
    }
    return out;
  };

  interface MidiEvt {
    tick: number;
    bytes: number[];
  }

  const events: MidiEvt[] = [
    {
      tick: 0,
      bytes: [
        0xff,
        0x51,
        0x03,
        (usPerQuarter >> 16) & 0xff,
        (usPerQuarter >> 8) & 0xff,
        usPerQuarter & 0xff,
      ],
    },
  ];

  const msToTick = (ms: number) =>
    Math.max(0, Math.round((ms * ticksPerQuarter * 1000) / usPerQuarter));

  for (const n of sourceNotes) {
    const midi = Math.max(21, Math.min(108, n.midi + transpose));
    const vel = Math.max(20, Math.min(127, Math.round(n.velocity * 110)));
    const startTick = msToTick(n.startMs);
    const endTick = Math.max(startTick + 30, msToTick(n.endMs));
    events.push({ tick: startTick, bytes: [0x90, midi, vel] });
    events.push({ tick: endTick, bytes: [0x80, midi, 0] });
  }

  events.sort((a, b) => a.tick - b.tick);

  const trackData: number[] = [];
  let lastTick = 0;
  for (const evt of events) {
    const delta = Math.max(0, evt.tick - lastTick);
    lastTick = evt.tick;
    trackData.push(...writeVarLen(delta), ...evt.bytes);
  }
  trackData.push(0x00, 0xff, 0x2f, 0x00);

  const header = [
    0x4d, 0x54, 0x68, 0x64,
    0x00, 0x00, 0x00, 0x06,
    0x00, 0x00,
    0x00, 0x01,
    (ticksPerQuarter >> 8) & 0xff,
    ticksPerQuarter & 0xff,
  ];

  const len = trackData.length;
  const trackHeader = [
    0x4d, 0x54, 0x72, 0x6b,
    (len >> 24) & 0xff,
    (len >> 16) & 0xff,
    (len >> 8) & 0xff,
    len & 0xff,
  ];

  return new Uint8Array([...header, ...trackHeader, ...trackData]);
}
