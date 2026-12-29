import { unzipSync } from 'fflate';
import type {
  HandType,
  MidiTrackInfo,
  NoteEvent,
  Song,
  TrackRole,
  WrittenChordEvent,
} from '../types';

const STEP_TO_PC: Record<string, number> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
};

const DYNAMICS_TO_VELOCITY: Record<string, number> = {
  ppp: 0.25,
  pp: 0.36,
  p: 0.48,
  mp: 0.6,
  mf: 0.72,
  f: 0.84,
  ff: 0.94,
  fff: 1.0,
  sfz: 0.92,
  fp: 0.78,
};

const BEAT_UNIT_QUARTERS: Record<string, number> = {
  whole: 4,
  half: 2,
  quarter: 1,
  eighth: 0.5,
  '16th': 0.25,
  '32nd': 0.125,
};

function decodeXmlBytes(bytes: Uint8Array): string {
  if (bytes.length >= 2) {
    if (bytes[0] === 0xff && bytes[1] === 0xfe) {
      return new TextDecoder('utf-16le').decode(bytes);
    }
    if (bytes[0] === 0xfe && bytes[1] === 0xff) {
      return new TextDecoder('utf-16be').decode(bytes);
    }
  }
  return new TextDecoder('utf-8').decode(bytes);
}

function extractXmlTextFromBuffer(buffer: ArrayBuffer, fileName: string): string {
  const bytes = new Uint8Array(buffer);
  const isZipHeader = bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b;
  const isMxlExt = /\.mxl$/i.test(fileName);

  if (!isZipHeader && !isMxlExt) {
    return decodeXmlBytes(bytes);
  }

  let unzipped: Record<string, Uint8Array>;
  try {
    unzipped = unzipSync(bytes);
  } catch {
    throw new Error('Could not decompress this .mxl file. Make sure it is a valid compressed MusicXML archive.');
  }

  const keys = Object.keys(unzipped);
  const findEntry = (targetPath: string): Uint8Array | undefined => {
    const normalized = targetPath.replace(/^\.?\//, '').toLowerCase();
    const matchKey = keys.find((k) => k.replace(/^\.?\//, '').toLowerCase() === normalized);
    return matchKey ? unzipped[matchKey] : undefined;
  };

  // Standard MXL archives point to their main score via META-INF/container.xml
  const containerBytes = findEntry('META-INF/container.xml');
  if (containerBytes) {
    try {
      const containerXml = decodeXmlBytes(containerBytes);
      const containerDoc = new DOMParser().parseFromString(containerXml, 'application/xml');
      const rootfiles = Array.from(containerDoc.getElementsByTagName('rootfile'));
      for (const rf of rootfiles) {
        const fullPath = rf.getAttribute('full-path')?.trim();
        if (!fullPath) continue;
        const scoreBytes = findEntry(fullPath);
        if (scoreBytes && scoreBytes.length > 0) {
          return decodeXmlBytes(scoreBytes);
        }
      }
    } catch {
      // Fall through to heuristic score discovery
    }
  }

  // Fallback: pick first .musicxml or .xml outside META-INF/
  const fallbackKey =
    keys.find((k) => !/^meta-inf\//i.test(k) && /\.musicxml$/i.test(k)) ??
    keys.find((k) => !/^meta-inf\//i.test(k) && /\.xml$/i.test(k));

  if (!fallbackKey || !unzipped[fallbackKey]) {
    throw new Error('No MusicXML score was found inside this .mxl archive.');
  }

  return decodeXmlBytes(unzipped[fallbackKey]);
}

function getDirectChild(parent: Element, localName: string): Element | null {
  for (let i = 0; i < parent.children.length; i++) {
    const child = parent.children[i];
    if (child.localName === localName) return child;
  }
  return null;
}

function getDirectChildren(parent: Element, localName: string): Element[] {
  const out: Element[] = [];
  for (let i = 0; i < parent.children.length; i++) {
    const child = parent.children[i];
    if (child.localName === localName) out.push(child);
  }
  return out;
}

function getChildText(parent: Element | null, localName: string): string {
  if (!parent) return '';
  const el = getDirectChild(parent, localName);
  return el?.textContent?.trim() ?? '';
}

function parseFingerNumber(noteEl: Element): number | undefined {
  const notationsList = getDirectChildren(noteEl, 'notations');
  for (const notations of notationsList) {
    const techList = getDirectChildren(notations, 'technical');
    for (const tech of techList) {
      const fingerEl = getDirectChild(tech, 'fingering');
      if (fingerEl?.textContent) {
        const match = fingerEl.textContent.trim().match(/[1-5]/);
        if (match) return Number(match[0]);
      }
    }
  }
  return undefined;
}

function parseHarmonyKind(
  kindText: string,
  kindDisplayText: string | null,
): { quality: 'maj' | 'min'; suffix: string } {
  const k = kindText.trim().toLowerCase();
  const isMinor =
    k === 'minor' ||
    k.startsWith('minor-') ||
    k === 'diminished' ||
    k.startsWith('diminished-') ||
    k === 'half-diminished';

  const quality: 'maj' | 'min' = isMinor ? 'min' : 'maj';

  if (kindDisplayText && kindDisplayText.trim().length > 0 && kindDisplayText.trim().length <= 8) {
    return { quality, suffix: kindDisplayText.trim() };
  }

  switch (k) {
    case 'major':
    case '':
      return { quality: 'maj', suffix: '' };
    case 'minor':
      return { quality: 'min', suffix: 'm' };
    case 'dominant':
      return { quality: 'maj', suffix: '7' };
    case 'major-seventh':
      return { quality: 'maj', suffix: 'maj7' };
    case 'minor-seventh':
      return { quality: 'min', suffix: 'm7' };
    case 'diminished':
      return { quality: 'min', suffix: 'dim' };
    case 'diminished-seventh':
      return { quality: 'min', suffix: 'dim7' };
    case 'half-diminished':
      return { quality: 'min', suffix: 'm7b5' };
    case 'augmented':
      return { quality: 'maj', suffix: 'aug' };
    case 'augmented-seventh':
      return { quality: 'maj', suffix: 'aug7' };
    case 'suspended-fourth':
      return { quality: 'maj', suffix: 'sus4' };
    case 'suspended-second':
      return { quality: 'maj', suffix: 'sus2' };
    case 'major-sixth':
      return { quality: 'maj', suffix: '6' };
    case 'minor-sixth':
      return { quality: 'min', suffix: 'm6' };
    case 'dominant-ninth':
      return { quality: 'maj', suffix: '9' };
    case 'major-ninth':
      return { quality: 'maj', suffix: 'maj9' };
    case 'minor-ninth':
      return { quality: 'min', suffix: 'm9' };
    case 'power':
      return { quality: 'maj', suffix: '5' };
    default:
      return { quality, suffix: isMinor ? 'm' : '' };
  }
}

interface RawXmlNote {
  midi: number;
  startBeat: number;
  endBeat: number;
  velocity: number;
  partIndex: number;
  staff: number;
  finger?: number;
}

interface RawXmlChord {
  beat: number;
  rootPc: number;
  quality: 'maj' | 'min';
  suffix: string;
  bassPc?: number;
}

interface TempoBeatEvent {
  beat: number;
  bpm: number;
}

interface PartMeta {
  id: string;
  name: string;
  program: number | null;
}

/**
 * Pure client-side MusicXML (.musicxml / .xml) & compressed .mxl piano score parser.
 * Preserves exact Right/Left hand separation via <staff> & <part>, tied notes,
 * written chord symbols (<harmony>), and written finger numbers (<fingering>).
 */
export function parseMusicXmlFile(
  buffer: ArrayBuffer,
  fileName: string,
  splitMidiNote = 60,
): Song {
  const xmlText = extractXmlTextFromBuffer(buffer, fileName);
  const doc = new DOMParser().parseFromString(xmlText, 'application/xml');

  if (doc.getElementsByTagName('parsererror').length > 0) {
    throw new Error('This file is not valid MusicXML. Please check the file and try again.');
  }

  const root = doc.documentElement;
  if (!root || (root.localName !== 'score-partwise' && root.localName !== 'score-timewise')) {
    throw new Error('This XML file is not a MusicXML score (<score-partwise> or <score-timewise>).');
  }

  // Extract score title
  const workEl = getDirectChild(root, 'work');
  const workTitle = getChildText(workEl, 'work-title');
  const movementTitle = getChildText(root, 'movement-title');
  let creditTitle = '';
  if (!workTitle && !movementTitle) {
    const credits = getDirectChildren(root, 'credit');
    for (const c of credits) {
      const creditType = getChildText(c, 'credit-type').toLowerCase();
      const words = getChildText(c, 'credit-words');
      if (words && (!creditType || creditType === 'title')) {
        creditTitle = words;
        break;
      }
    }
  }

  // Parse part list metadata
  const partListEl = getDirectChild(root, 'part-list');
  const partMetaById = new Map<string, PartMeta>();
  if (partListEl) {
    const scoreParts = getDirectChildren(partListEl, 'score-part');
    for (const sp of scoreParts) {
      const id = sp.getAttribute('id') ?? '';
      if (!id) continue;
      const name = getChildText(sp, 'part-name') || getChildText(sp, 'part-abbreviation') || 'Piano';
      const midiInstr = getDirectChild(sp, 'midi-instrument');
      const progText = getChildText(midiInstr, 'midi-program');
      const progNum = progText ? Number(progText) : NaN;
      const program = Number.isFinite(progNum) && progNum >= 1 && progNum <= 128 ? progNum - 1 : 0;
      partMetaById.set(id, { id, name, program });
    }
  }

  // Normalize part -> measures list for both score-partwise and score-timewise
  const partMeasuresList: Array<{ partId: string; measures: Element[] }> = [];
  if (root.localName === 'score-partwise') {
    const parts = getDirectChildren(root, 'part');
    for (const p of parts) {
      partMeasuresList.push({
        partId: p.getAttribute('id') ?? `P${partMeasuresList.length + 1}`,
        measures: getDirectChildren(p, 'measure'),
      });
    }
  } else {
    // score-timewise: measures contain <part id="...">
    const timeMeasures = getDirectChildren(root, 'measure');
    const byPart = new Map<string, Element[]>();
    for (const m of timeMeasures) {
      const partsInMeasure = getDirectChildren(m, 'part');
      for (const pm of partsInMeasure) {
        const pid = pm.getAttribute('id') ?? 'P1';
        const list = byPart.get(pid) ?? [];
        list.push(pm);
        byPart.set(pid, list);
      }
    }
    for (const [partId, measures] of byPart.entries()) {
      partMeasuresList.push({ partId, measures });
    }
  }

  if (partMeasuresList.length === 0) {
    throw new Error('No instrument parts were found in this MusicXML score.');
  }

  const rawNotes: RawXmlNote[] = [];
  const rawChords: RawXmlChord[] = [];
  const tempoEvents: TempoBeatEvent[] = [];
  const partStavesMax = new Map<number, number>();
  let primaryTimeSignature: [number, number] = [4, 4];
  let hasSetPrimaryTimeSig = false;

  partMeasuresList.forEach(({ measures }, partIndex) => {
    let divisions = 1;
    let currentBeats = 4;
    let currentBeatType = 4;
    let currentVelocity = 0.76;
    let measureStartBeat = 0;

    // Open ties keyed by `${staff}:${midi}`
    const openTies = new Map<string, RawXmlNote>();

    for (const measure of measures) {
      let cursorTicks = 0;
      let prevNoteStartTicks = 0;
      let maxTicksInMeasure = 0;

      for (let i = 0; i < measure.children.length; i++) {
        const el = measure.children[i];
        const tag = el.localName;

        if (tag === 'attributes') {
          const divText = getChildText(el, 'divisions');
          if (divText) {
            const parsedDiv = Number(divText);
            if (Number.isFinite(parsedDiv) && parsedDiv > 0) divisions = parsedDiv;
          }

          const stavesText = getChildText(el, 'staves');
          if (stavesText) {
            const st = Number(stavesText);
            if (Number.isFinite(st) && st >= 1) {
              partStavesMax.set(partIndex, Math.max(partStavesMax.get(partIndex) ?? 1, st));
            }
          }

          const timeEl = getDirectChild(el, 'time');
          if (timeEl) {
            const beatsNum = Number(getChildText(timeEl, 'beats'));
            const beatTypeNum = Number(getChildText(timeEl, 'beat-type'));
            if (Number.isFinite(beatsNum) && beatsNum > 0 && Number.isFinite(beatTypeNum) && beatTypeNum > 0) {
              currentBeats = beatsNum;
              currentBeatType = beatTypeNum;
              if (!hasSetPrimaryTimeSig) {
                primaryTimeSignature = [beatsNum, beatTypeNum];
                hasSetPrimaryTimeSig = true;
              }
            }
          }
        } else if (tag === 'sound') {
          const tempoAttr = Number(el.getAttribute('tempo'));
          if (Number.isFinite(tempoAttr) && tempoAttr >= 20 && tempoAttr <= 320) {
            tempoEvents.push({
              beat: measureStartBeat + cursorTicks / divisions,
              bpm: tempoAttr,
            });
          }
          const dynAttr = Number(el.getAttribute('dynamics'));
          if (Number.isFinite(dynAttr) && dynAttr > 0) {
            currentVelocity = Math.max(0.25, Math.min(1, (dynAttr / 100) * 0.78));
          }
        } else if (tag === 'direction') {
          const beatHere = measureStartBeat + cursorTicks / divisions;
          const soundEl = getDirectChild(el, 'sound');
          let foundTempo = false;

          if (soundEl) {
            const tempoAttr = Number(soundEl.getAttribute('tempo'));
            if (Number.isFinite(tempoAttr) && tempoAttr >= 20 && tempoAttr <= 320) {
              tempoEvents.push({ beat: beatHere, bpm: tempoAttr });
              foundTempo = true;
            }
            const dynAttr = Number(soundEl.getAttribute('dynamics'));
            if (Number.isFinite(dynAttr) && dynAttr > 0) {
              currentVelocity = Math.max(0.25, Math.min(1, (dynAttr / 100) * 0.78));
            }
          }

          const dirTypes = getDirectChildren(el, 'direction-type');
          for (const dt of dirTypes) {
            if (!foundTempo) {
              const metroEl = getDirectChild(dt, 'metronome');
              if (metroEl) {
                const perMin = Number(getChildText(metroEl, 'per-minute'));
                const unitName = getChildText(metroEl, 'beat-unit').toLowerCase();
                const hasDot = Boolean(getDirectChild(metroEl, 'beat-unit-dot'));
                if (Number.isFinite(perMin) && perMin >= 20 && perMin <= 320) {
                  const unitQuarters = (BEAT_UNIT_QUARTERS[unitName] ?? 1) * (hasDot ? 1.5 : 1);
                  tempoEvents.push({
                    beat: beatHere,
                    bpm: Math.max(30, Math.min(280, perMin * unitQuarters)),
                  });
                  foundTempo = true;
                }
              }
            }

            const dynEl = getDirectChild(dt, 'dynamics');
            if (dynEl && dynEl.children.length > 0) {
              const dynName = dynEl.children[0].localName.toLowerCase();
              if (DYNAMICS_TO_VELOCITY[dynName] !== undefined) {
                currentVelocity = DYNAMICS_TO_VELOCITY[dynName];
              }
            }
          }
        } else if (tag === 'harmony') {
          const rootEl = getDirectChild(el, 'root');
          const rootStep = getChildText(rootEl, 'root-step').toUpperCase();
          if (rootStep && STEP_TO_PC[rootStep] !== undefined) {
            const rootAlter = Number(getChildText(rootEl, 'root-alter') || '0');
            const rootPc = (((STEP_TO_PC[rootStep] + (Number.isFinite(rootAlter) ? Math.round(rootAlter) : 0)) % 12) + 12) % 12;

            const kindEl = getDirectChild(el, 'kind');
            const kindText = kindEl?.textContent?.trim() ?? '';
            const kindDisplayText = kindEl?.getAttribute('text') ?? null;
            const { quality, suffix } = parseHarmonyKind(kindText, kindDisplayText);

            let bassPc: number | undefined;
            const bassEl = getDirectChild(el, 'bass');
            const bassStep = getChildText(bassEl, 'bass-step').toUpperCase();
            if (bassStep && STEP_TO_PC[bassStep] !== undefined) {
              const bassAlter = Number(getChildText(bassEl, 'bass-alter') || '0');
              bassPc =
                (((STEP_TO_PC[bassStep] + (Number.isFinite(bassAlter) ? Math.round(bassAlter) : 0)) % 12) + 12) %
                12;
            }

            const offsetText = getChildText(el, 'offset');
            const offsetTicks = offsetText ? Number(offsetText) || 0 : 0;
            const chordBeat = measureStartBeat + Math.max(0, cursorTicks + offsetTicks) / divisions;

            rawChords.push({
              beat: chordBeat,
              rootPc,
              quality,
              suffix,
              bassPc,
            });
          }
        } else if (tag === 'backup') {
          const dur = Number(getChildText(el, 'duration')) || 0;
          cursorTicks = Math.max(0, cursorTicks - dur);
        } else if (tag === 'forward') {
          const dur = Number(getChildText(el, 'duration')) || 0;
          cursorTicks += dur;
          if (cursorTicks > maxTicksInMeasure) maxTicksInMeasure = cursorTicks;
        } else if (tag === 'note') {
          // Grace notes have no duration and do not advance measure time
          if (getDirectChild(el, 'grace')) continue;

          const isChord = Boolean(getDirectChild(el, 'chord'));
          const isRest = Boolean(getDirectChild(el, 'rest'));
          const isUnpitched = Boolean(getDirectChild(el, 'unpitched'));
          const dur = Number(getChildText(el, 'duration')) || 0;

          if (isRest || isUnpitched) {
            if (!isChord) {
              cursorTicks += dur;
              if (cursorTicks > maxTicksInMeasure) maxTicksInMeasure = cursorTicks;
            }
            continue;
          }

          const noteStartTicks = isChord ? prevNoteStartTicks : cursorTicks;
          if (!isChord) {
            prevNoteStartTicks = cursorTicks;
            cursorTicks += dur;
            if (cursorTicks > maxTicksInMeasure) maxTicksInMeasure = cursorTicks;
          }

          const pitchEl = getDirectChild(el, 'pitch');
          if (!pitchEl) continue;

          const step = getChildText(pitchEl, 'step').toUpperCase();
          const octave = Number(getChildText(pitchEl, 'octave'));
          if (STEP_TO_PC[step] === undefined || !Number.isFinite(octave)) continue;

          const alterVal = Number(getChildText(pitchEl, 'alter') || '0');
          const alter = Number.isFinite(alterVal) ? Math.round(alterVal) : 0;
          const midi = Math.max(21, Math.min(108, (octave + 1) * 12 + STEP_TO_PC[step] + alter));

          const staffNum = Math.max(1, Number(getChildText(el, 'staff') || '1') || 1);
          partStavesMax.set(partIndex, Math.max(partStavesMax.get(partIndex) ?? 1, staffNum));

          const startBeat = measureStartBeat + noteStartTicks / divisions;
          const noteDurBeats = Math.max(0.08, dur / divisions);
          const endBeat = startBeat + noteDurBeats;

          // Detect ties on <tie> and <notations><tied>
          let hasTieStart = false;
          let hasTieStop = false;
          for (const tieEl of getDirectChildren(el, 'tie')) {
            const tType = tieEl.getAttribute('type');
            if (tType === 'start') hasTieStart = true;
            if (tType === 'stop') hasTieStop = true;
          }
          for (const notEl of getDirectChildren(el, 'notations')) {
            for (const tiedEl of getDirectChildren(notEl, 'tied')) {
              const tType = tiedEl.getAttribute('type');
              if (tType === 'start') hasTieStart = true;
              if (tType === 'stop') hasTieStop = true;
            }
          }

          const finger = parseFingerNumber(el);
          const tieKey = `${staffNum}:${midi}`;

          if (hasTieStop) {
            const existing = openTies.get(tieKey);
            if (existing && Math.abs(existing.endBeat - startBeat) <= 0.12) {
              existing.endBeat = Math.max(existing.endBeat, endBeat);
              if (existing.finger === undefined && finger !== undefined) {
                existing.finger = finger;
              }
              if (!hasTieStart) {
                openTies.delete(tieKey);
              }
              continue;
            }
          }

          const created: RawXmlNote = {
            midi,
            startBeat,
            endBeat,
            velocity: currentVelocity,
            partIndex,
            staff: staffNum,
            finger,
          };
          rawNotes.push(created);

          if (hasTieStart) {
            openTies.set(tieKey, created);
          } else {
            openTies.delete(tieKey);
          }
        }
      }

      const expectedMeasureBeats = (currentBeats * 4) / currentBeatType;
      const measureLenBeats =
        maxTicksInMeasure > 0 ? maxTicksInMeasure / divisions : expectedMeasureBeats;
      measureStartBeat += measureLenBeats;
    }
  });

  if (rawNotes.length === 0) {
    throw new Error('No playable piano notes were found in this MusicXML file.');
  }

  // Build piecewise tempo map (beats -> milliseconds)
  tempoEvents.sort((a, b) => a.beat - b.beat);
  const compactTempos: TempoBeatEvent[] = [];
  if (tempoEvents.length === 0 || tempoEvents[0].beat > 0.01) {
    compactTempos.push({ beat: 0, bpm: tempoEvents[0]?.bpm ?? 120 });
  }
  for (const te of tempoEvents) {
    if (
      compactTempos.length > 0 &&
      Math.abs(compactTempos[compactTempos.length - 1].beat - te.beat) <= 0.01
    ) {
      compactTempos[compactTempos.length - 1] = te;
    } else {
      compactTempos.push(te);
    }
  }

  const tempoSegments: Array<{ beat: number; ms: number; bpm: number }> = [];
  let accumMs = 0;
  let prevBeat = 0;
  let prevBpm = compactTempos[0].bpm;
  for (const te of compactTempos) {
    accumMs += ((te.beat - prevBeat) * 60000) / Math.max(20, prevBpm);
    tempoSegments.push({ beat: te.beat, ms: accumMs, bpm: te.bpm });
    prevBeat = te.beat;
    prevBpm = te.bpm;
  }

  const beatToMs = (beat: number): number => {
    let seg = tempoSegments[0];
    for (let i = 1; i < tempoSegments.length; i++) {
      if (tempoSegments[i].beat <= beat + 1e-4) seg = tempoSegments[i];
      else break;
    }
    return seg.ms + ((beat - seg.beat) * 60000) / Math.max(20, seg.bpm);
  };

  // Build logical tracks per (partIndex, staff)
  const groupKeys: string[] = [];
  const statsByKey = new Map<
    string,
    { partIndex: number; staff: number; sum: number; count: number; min: number; max: number }
  >();

  for (const rn of rawNotes) {
    const key = `${rn.partIndex}:${rn.staff}`;
    let st = statsByKey.get(key);
    if (!st) {
      st = { partIndex: rn.partIndex, staff: rn.staff, sum: 0, count: 0, min: 127, max: 0 };
      statsByKey.set(key, st);
      groupKeys.push(key);
    }
    st.sum += rn.midi;
    st.count++;
    if (rn.midi < st.min) st.min = rn.midi;
    if (rn.midi > st.max) st.max = rn.midi;
  }

  // Sort deterministically by partIndex, then staff (Staff 1 RH before Staff 2 LH)
  groupKeys.sort((a, b) => {
    const sa = statsByKey.get(a)!;
    const sb = statsByKey.get(b)!;
    return sa.partIndex - sb.partIndex || sa.staff - sb.staff;
  });

  const keyToTrackIndex = new Map<string, number>();
  const multipleParts = partMeasuresList.length >= 2;

  const provisionalTracks = groupKeys.map((key, idx) => {
    keyToTrackIndex.set(key, idx);
    const st = statsByKey.get(key)!;
    const partId = partMeasuresList[st.partIndex].partId;
    const meta = partMetaById.get(partId);
    const partName = meta?.name || `Part ${st.partIndex + 1}`;
    const isGrandStaffPart = (partStavesMax.get(st.partIndex) ?? 1) >= 2;
    const avgMidi = Math.round(st.sum / Math.max(1, st.count));

    let name = partName;
    if (isGrandStaffPart) {
      const handLabel =
        st.staff === 1 ? 'Right Hand (Staff 1)' : st.staff === 2 ? 'Left Hand (Staff 2)' : `Staff ${st.staff}`;
      name = multipleParts ? `${partName} · ${handLabel}` : handLabel;
    }

    return {
      trackIndex: idx,
      partIndex: st.partIndex,
      staff: st.staff,
      isGrandStaffPart,
      name,
      program: meta?.program ?? 0,
      instrumentName: isGrandStaffPart ? `${partName} · Staff ${st.staff}` : partName,
      noteCount: st.count,
      minMidi: st.min,
      maxMidi: st.max,
      avgMidi,
    };
  });

  // Assign crystal-clear default Right / Left roles
  const defaultRoleMap = new Map<number, TrackRole>();
  if (provisionalTracks.length === 1) {
    defaultRoleMap.set(provisionalTracks[0].trackIndex, 'right');
  } else {
    // First assign explicit grand-staff staves (Staff 1 -> right, Staff 2 -> left)
    for (const tr of provisionalTracks) {
      if (tr.isGrandStaffPart) {
        if (tr.staff === 1) defaultRoleMap.set(tr.trackIndex, 'right');
        else if (tr.staff === 2) defaultRoleMap.set(tr.trackIndex, 'left');
        else defaultRoleMap.set(tr.trackIndex, 'mute');
      }
    }

    // Handle any remaining non-grand-staff parts (e.g., 2 separate RH & LH parts, or Vocal + Piano)
    const unassigned = provisionalTracks.filter((tr) => !defaultRoleMap.has(tr.trackIndex));
    if (unassigned.length === 2 && defaultRoleMap.size === 0) {
      const [first, second] = unassigned;
      const firstLower = first.name.toLowerCase();
      const secondLower = second.name.toLowerCase();
      if (/(left|lh|bass)/i.test(firstLower) && !/(left|lh|bass)/i.test(secondLower)) {
        defaultRoleMap.set(first.trackIndex, 'left');
        defaultRoleMap.set(second.trackIndex, 'right');
      } else if (/(left|lh|bass)/i.test(secondLower) && !/(left|lh|bass)/i.test(firstLower)) {
        defaultRoleMap.set(first.trackIndex, 'right');
        defaultRoleMap.set(second.trackIndex, 'left');
      } else {
        const sorted = [...unassigned].sort((a, b) => b.avgMidi - a.avgMidi);
        defaultRoleMap.set(sorted[0].trackIndex, 'right');
        defaultRoleMap.set(sorted[1].trackIndex, 'left');
      }
    } else {
      for (const tr of unassigned) {
        const lower = tr.name.toLowerCase();
        if (/(left|lh|bass|cello|contrabass)/i.test(lower)) {
          defaultRoleMap.set(tr.trackIndex, 'left');
        } else if (/(right|rh|piano|melody|vocal|voice|treble)/i.test(lower)) {
          defaultRoleMap.set(tr.trackIndex, 'right');
        } else {
          // If a grand-staff piano is already assigned, mute extra non-piano instruments by default
          defaultRoleMap.set(
            tr.trackIndex,
            defaultRoleMap.size >= 2 ? 'mute' : tr.avgMidi >= splitMidiNote ? 'right' : 'left',
          );
        }
      }
    }
  }

  const tracks: MidiTrackInfo[] = provisionalTracks.map((tr) => ({
    trackIndex: tr.trackIndex,
    name: tr.name,
    program: tr.program,
    instrumentName: tr.instrumentName,
    noteCount: tr.noteCount,
    minMidi: tr.minMidi,
    maxMidi: tr.maxMidi,
    avgMidi: tr.avgMidi,
    defaultRole: defaultRoleMap.get(tr.trackIndex) ?? 'right',
  }));

  // Convert notes to ms with a clean 1.2s lead-in so bar lines & waterfall stay synchronized
  let earliestMs = Infinity;
  const convertedNotes = rawNotes.map((rn) => {
    const startMs = beatToMs(rn.startBeat);
    const endMs = Math.max(startMs + 85, beatToMs(rn.endBeat));
    if (startMs < earliestMs) earliestMs = startMs;
    const trackIndex = keyToTrackIndex.get(`${rn.partIndex}:${rn.staff}`) ?? 0;
    const role = defaultRoleMap.get(trackIndex) ?? 'right';
    const hand: HandType =
      tracks.length >= 2
        ? role === 'left'
          ? 'left'
          : 'right'
        : rn.midi >= splitMidiNote
          ? 'right'
          : 'left';
    return { rn, startMs, endMs, trackIndex, hand };
  });

  const leadInMs = 1200;
  const timeShiftMs = leadInMs - earliestMs;

  let maxEndMs = 0;
  let hasLeftHand = false;
  let fingerCount = 0;

  const notes: NoteEvent[] = convertedNotes
    .map((item, idx) => {
      const startMs = Math.max(0, Math.round(item.startMs + timeShiftMs));
      const endMs = Math.max(startMs + 85, Math.round(item.endMs + timeShiftMs));
      if (endMs > maxEndMs) maxEndMs = endMs;
      if (item.hand === 'left') hasLeftHand = true;
      if (item.rn.finger !== undefined) fingerCount++;
      const note: NoteEvent = {
        id: `mxl-${idx}`,
        midi: item.rn.midi,
        startMs,
        endMs,
        velocity: Number(item.rn.velocity.toFixed(2)),
        hand: item.hand,
        trackIndex: item.trackIndex,
      };
      if (item.rn.finger !== undefined) {
        note.finger = item.rn.finger;
      }
      return note;
    })
    .sort((a, b) => a.startMs - b.startMs || a.midi - b.midi);

  // Convert written <harmony> chord symbols into deduplicated WrittenChordEvent[]
  const writtenChords: WrittenChordEvent[] = [];
  if (rawChords.length > 0) {
    const sortedChords = [...rawChords].sort((a, b) => a.beat - b.beat);
    for (const ch of sortedChords) {
      const startMs = Math.max(0, Math.round(beatToMs(ch.beat) + timeShiftMs));
      const prev = writtenChords[writtenChords.length - 1];
      if (prev && Math.abs(prev.startMs - startMs) <= 25) {
        // Prefer latest chord symbol at the exact same beat
        writtenChords[writtenChords.length - 1] = {
          startMs,
          rootPc: ch.rootPc,
          quality: ch.quality,
          suffix: ch.suffix,
          ...(ch.bassPc !== undefined ? { bassPc: ch.bassPc } : {}),
        };
      } else {
        writtenChords.push({
          startMs,
          rootPc: ch.rootPc,
          quality: ch.quality,
          suffix: ch.suffix,
          ...(ch.bassPc !== undefined ? { bassPc: ch.bassPc } : {}),
        });
      }
    }
  }

  const primaryBpm = Math.max(40, Math.min(240, Math.round(compactTempos[0].bpm)));
  const cleanFileName = fileName
    .replace(/\.(musicxml|mxl|xml)$/i, '')
    .replace(/[_-]+/g, ' ')
    .trim();

  const subtitleParts: string[] = ['MusicXML'];
  if (hasLeftHand) subtitleParts.push('2 hands');
  else subtitleParts.push(`${tracks.length} staff`);
  if (fingerCount > 0) subtitleParts.push('Fingerings');
  if (writtenChords.length > 0) subtitleParts.push('Chords');

  return {
    id: `mxl-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title: workTitle || movementTitle || creditTitle || cleanFileName || 'Uploaded MusicXML Score',
    subtitle: subtitleParts.join(' · '),
    source: 'musicxml',
    bpm: primaryBpm,
    timeSignature: primaryTimeSignature,
    durationMs: maxEndMs + 1500,
    hasLeftHand,
    notes,
    tracks,
    ...(writtenChords.length > 0 ? { writtenChords } : {}),
    createdAt: Date.now(),
  };
}
