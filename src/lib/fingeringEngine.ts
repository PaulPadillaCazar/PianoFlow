import type { HandType, NoteEvent } from '../types';

const BLACK_PCS = new Set([1, 3, 6, 8, 10]);

// Comfortable inter-finger span (semitones) for ordered finger pairs (f_a < f_b).
const IDEAL_SPAN: Record<string, number> = {
  '1,2': 2.5,
  '2,3': 2.0,
  '3,4': 1.5,
  '4,5': 2.0,
  '1,3': 4.0,
  '2,4': 3.5,
  '3,5': 3.0,
  '1,4': 6.0,
  '2,5': 5.5,
  '1,5': 8.0,
};

const MAX_SPAN: Record<string, number> = {
  '1,2': 7.0,
  '2,3': 5.0,
  '3,4': 4.0,
  '4,5': 5.0,
  '1,3': 9.0,
  '2,4': 7.0,
  '3,5': 7.0,
  '1,4': 11.0,
  '2,5': 9.0,
  '1,5': 13.0,
};

const START_PRIOR_RH: Record<number, number> = { 1: 0.0, 2: 0.15, 3: 0.15, 4: 0.55, 5: 0.7 };
const START_PRIOR_LH: Record<number, number> = { 5: 0.0, 4: 0.25, 3: 0.15, 2: 0.25, 1: 0.45 };

function combinationsOfFive(k: number): number[][] {
  const out: number[][] = [];
  const path: number[] = [];
  const dfs = (start: number) => {
    if (path.length === k) {
      out.push([...path]);
      return;
    }
    for (let f = start; f <= 5; f++) {
      path.push(f);
      dfs(f + 1);
      path.pop();
    }
  };
  dfs(1);
  return out;
}

const ALL_STATES_BY_K: Record<number, number[][]> = {
  1: combinationsOfFive(1),
  2: combinationsOfFive(2),
  3: combinationsOfFive(3),
  4: combinationsOfFive(4),
  5: combinationsOfFive(5),
};

function isBlackKey(midi: number): boolean {
  return BLACK_PCS.has(((midi % 12) + 12) % 12);
}

function pairKey(fLow: number, fHigh: number): string {
  return `${fLow},${fHigh}`;
}

function spanCost(fLow: number, fHigh: number, interval: number, isChord: boolean): number {
  if (fLow >= fHigh) return 12.0;
  const key = pairKey(fLow, fHigh);
  const ideal = IDEAL_SPAN[key] ?? 4.0;
  const maxS = MAX_SPAN[key] ?? 9.0;
  const absIv = Math.abs(interval);
  if (absIv === 0) return isChord ? 6.0 : 2.5;

  let cost = 0.45 * Math.abs(absIv - ideal);
  if (absIv > maxS) {
    cost += 6.0 + 3.0 * (absIv - maxS);
  }
  if (isChord && ((fLow === 3 && fHigh === 4) || (fLow === 4 && fHigh === 5)) && absIv >= 3) {
    cost += 1.2;
  }
  if (isChord && ((fLow === 1 && fHigh === 2) || (fLow === 2 && fHigh === 3)) && absIv >= 4) {
    cost += 0.9;
  }
  return cost;
}

function unaryCost(pitches: number[], fingers: number[]): number {
  const k = pitches.length;
  const isChord = k >= 2;
  let cost = 0.0;

  for (let i = 0; i < k; i++) {
    const p = pitches[i];
    const f = fingers[i];
    if (isBlackKey(p)) {
      if (f === 1) cost += isChord ? 1.5 : 3.5;
      else if (f === 5) cost += isChord ? 0.9 : 1.3;
    }
    if (!isChord) {
      if (f === 1) cost += 0.12;
      else if (f === 5) cost += 0.25;
      else if (f === 4) cost += 0.1;
    }
  }

  if (isChord) {
    for (let i = 0; i < k - 1; i++) {
      cost += spanCost(fingers[i], fingers[i + 1], Math.abs(pitches[i + 1] - pitches[i]), true);
    }
    if (k >= 3) {
      const outerIv = Math.abs(pitches[k - 1] - pitches[0]);
      const outerKey = pairKey(fingers[0], fingers[k - 1]);
      const outerIdeal = IDEAL_SPAN[outerKey] ?? 7.0;
      const outerMax = MAX_SPAN[outerKey] ?? 12.0;
      cost += 0.35 * Math.abs(outerIv - outerIdeal);
      if (outerIv > outerMax) {
        cost += 6.0 + 3.0 * (outerIv - outerMax);
      }
      if (outerIv >= 6 && fingers[k - 1] - fingers[0] < 3) {
        cost += 1.5;
      }
      if (k === 3 && fingers[0] === 1 && fingers[1] === 3 && fingers[2] === 5) {
        const iv1 = Math.abs(pitches[1] - pitches[0]);
        const iv2 = Math.abs(pitches[2] - pitches[1]);
        if (iv1 >= 2 && iv1 <= 5 && iv2 >= 2 && iv2 <= 5 && outerIv >= 5 && outerIv <= 9) {
          cost -= 0.8;
        }
      }
    }
  }

  return cost;
}

function pairTransitionCost(
  prevP: number,
  prevF: number,
  currP: number,
  currF: number,
  hand: HandType,
): number {
  const signedDp = hand === 'right' ? currP - prevP : prevP - currP;
  const df = currF - prevF;
  const absDp = Math.abs(signedDp);

  if (signedDp === 0) {
    return df === 0 ? 0.4 : 1.5 + 0.5 * Math.abs(df);
  }

  if (absDp >= 8) {
    const base = 4.5 + 0.2 * (absDp - 8);
    if ((signedDp > 0 && df > 0) || (signedDp < 0 && df < 0)) {
      return base - 0.5;
    }
    return base + 0.6;
  }

  if ((signedDp > 0 && df > 0) || (signedDp < 0 && df < 0)) {
    const fLow = Math.min(prevF, currF);
    const fHigh = Math.max(prevF, currF);
    let span = spanCost(fLow, fHigh, absDp, false);
    if (absDp <= 2 && Math.abs(df) === 1) {
      span = Math.max(0.0, span - 0.55);
    } else if (absDp <= 2 && Math.abs(df) >= 2) {
      span += 0.9 * (Math.abs(df) - 1);
    }
    return span;
  }

  if (df === 0) {
    let slide = 4.2 + 0.5 * absDp;
    if (isBlackKey(prevP) && !isBlackKey(currP) && absDp === 1) {
      slide -= 1.0;
    }
    return slide;
  }

  // Thumb-under crossing
  if (signedDp > 0 && currF === 1) {
    const blackPenalty = isBlackKey(currP) ? 2.5 : 0.0;
    if (prevF === 3 && signedDp >= 1 && signedDp <= 4) return 1.35 + blackPenalty;
    if (prevF === 4 && signedDp >= 1 && signedDp <= 4) return 1.75 + blackPenalty;
    if (prevF === 2 && signedDp >= 1 && signedDp <= 3) return 3.1 + blackPenalty;
    if (prevF === 5) return 9.5 + absDp;
    return 6.0 + absDp;
  }

  // Finger-over crossing
  if (signedDp < 0 && prevF === 1) {
    const blackPenalty = isBlackKey(prevP) ? 1.0 : 0.0;
    if (currF === 3 && absDp >= 1 && absDp <= 4) return 1.35 + blackPenalty;
    if (currF === 4 && absDp >= 1 && absDp <= 4) return 1.75 + blackPenalty;
    if (currF === 2 && absDp >= 1 && absDp <= 3) return 3.1 + blackPenalty;
    if (currF === 5) return 9.5 + absDp;
    return 6.0 + absDp;
  }

  return 10.0 + 1.2 * absDp + Math.abs(df);
}

function transitionCost(
  prevPitches: number[],
  prevFingers: number[],
  currPitches: number[],
  currFingers: number[],
  gapMs: number,
  hand: HandType,
): number {
  const scale = gapMs > 1200 ? 0.15 : 1.0;
  if (prevPitches.length === 1 && currPitches.length === 1) {
    return scale * pairTransitionCost(prevPitches[0], prevFingers[0], currPitches[0], currFingers[0], hand);
  }
  const cThumb = pairTransitionCost(prevPitches[0], prevFingers[0], currPitches[0], currFingers[0], hand);
  const cPinky = pairTransitionCost(
    prevPitches[prevPitches.length - 1],
    prevFingers[prevFingers.length - 1],
    currPitches[currPitches.length - 1],
    currFingers[currFingers.length - 1],
    hand,
  );
  return scale * 0.5 * (cThumb + cPinky);
}

function boundaryPrior(pitches: number[], fingers: number[], hand: HandType): number {
  if (pitches.length !== 1) return 0.0;
  const f = fingers[0];
  return hand === 'right' ? (START_PRIOR_RH[f] ?? 0.3) : (START_PRIOR_LH[f] ?? 0.3);
}

function candidateStatesForCluster(locked: Array<number | undefined>): number[][] {
  const k = locked.length;
  if (k > 5) {
    const mapped = locked.map((ef, i) =>
      ef !== undefined ? ef : Math.min(5, Math.max(1, 1 + Math.round((i * 4) / Math.max(1, k - 1)))),
    );
    return [mapped];
  }

  const base = ALL_STATES_BY_K[k] ?? [[1]];
  if (locked.every((ef) => ef === undefined)) return base;

  const filtered = base.filter((st) => locked.every((ef, i) => ef === undefined || st[i] === ef));
  if (filtered.length > 0) return filtered;

  return [locked.map((ef) => (ef !== undefined ? ef : 3))];
}

function solveHandFingerings(
  entries: Array<{ origIndex: number; midi: number; startMs: number; endMs: number; finger?: number }>,
  hand: HandType,
  outFingers: Array<number | undefined>,
): void {
  if (entries.length === 0) return;
  entries.sort((a, b) => a.startMs - b.startMs || a.midi - b.midi);

  const onsetToleranceMs = 30;
  const clusters: Array<typeof entries> = [];
  for (const item of entries) {
    const lastCluster = clusters[clusters.length - 1];
    if (lastCluster && Math.abs(item.startMs - lastCluster[0].startMs) <= onsetToleranceMs) {
      lastCluster.push(item);
    } else {
      clusters.push([item]);
    }
  }

  const clusterPitches: number[][] = [];
  const clusterLocked: Array<Array<number | undefined>> = [];
  const clusterGroups: number[][][] = [];
  const clusterTimes: Array<[number, number]> = [];

  for (const raw of clusters) {
    raw.sort((a, b) => (hand === 'left' ? b.midi - a.midi : a.midi - b.midi));
    const byPitch = new Map<number, { origIndices: number[]; locked?: number }>();
    const startMs = raw[0].startMs;
    let endMs = raw[0].endMs;

    for (const item of raw) {
      if (item.endMs > endMs) endMs = item.endMs;
      const existing = byPitch.get(item.midi);
      if (!existing) {
        byPitch.set(item.midi, { origIndices: [item.origIndex], locked: item.finger });
      } else {
        existing.origIndices.push(item.origIndex);
        if (existing.locked === undefined && item.finger !== undefined) {
          existing.locked = item.finger;
        }
      }
    }

    const orderedPitches = Array.from(byPitch.keys()).sort((a, b) => (hand === 'left' ? b - a : a - b));
    clusterPitches.push(orderedPitches);
    clusterGroups.push(orderedPitches.map((p) => byPitch.get(p)!.origIndices));
    clusterLocked.push(orderedPitches.map((p) => byPitch.get(p)!.locked));
    clusterTimes.push([startMs, endMs]);
  }

  const numClusters = clusterPitches.length;
  const statesList = clusterLocked.map((lk) => candidateStatesForCluster(lk));

  const dp: number[][] = [];
  const backptr: number[][] = [];

  const firstStates = statesList[0];
  dp.push(
    firstStates.map(
      (st) => unaryCost(clusterPitches[0], st) + boundaryPrior(clusterPitches[0], st, hand),
    ),
  );
  backptr.push(firstStates.map(() => -1));

  for (let t = 1; t < numClusters; t++) {
    const prevStates = statesList[t - 1];
    const prevCosts = dp[t - 1];
    const prevP = clusterPitches[t - 1];
    const currStates = statesList[t];
    const currP = clusterPitches[t];
    const gapMs = Math.max(0, clusterTimes[t][0] - clusterTimes[t - 1][1]);

    const currCosts: number[] = [];
    const currBack: number[] = [];
    for (const cs of currStates) {
      const u = unaryCost(currP, cs);
      let bestVal = Infinity;
      let bestPi = 0;
      for (let pi = 0; pi < prevStates.length; pi++) {
        const val = prevCosts[pi] + transitionCost(prevP, prevStates[pi], currP, cs, gapMs, hand) + u;
        if (val < bestVal) {
          bestVal = val;
          bestPi = pi;
        }
      }
      currCosts.push(bestVal);
      currBack.push(bestPi);
    }
    dp.push(currCosts);
    backptr.push(currBack);
  }

  const lastCosts = dp[numClusters - 1];
  let bestLast = 0;
  for (let i = 1; i < lastCosts.length; i++) {
    if (lastCosts[i] < lastCosts[bestLast]) bestLast = i;
  }

  const chosenIndices = new Array<number>(numClusters);
  chosenIndices[numClusters - 1] = bestLast;
  for (let t = numClusters - 1; t > 0; t--) {
    chosenIndices[t - 1] = backptr[t][chosenIndices[t]];
  }

  for (let t = 0; t < numClusters; t++) {
    const chosenState = statesList[t][chosenIndices[t]];
    const groups = clusterGroups[t];
    for (let pIdx = 0; pIdx < groups.length; pIdx++) {
      const finger = chosenState[pIdx];
      for (const origIdx of groups[pIdx]) {
        if (outFingers[origIdx] === undefined) {
          outFingers[origIdx] = finger;
        }
      }
    }
  }
}

/**
 * Computes ergonomic 1–5 piano fingerings live for any note list.
 * Existing written fingerings (note.finger) are preserved and used as DP anchors.
 */
export function applyAutoFingerings(notes: NoteEvent[], transpose = 0): NoteEvent[] {
  if (notes.length === 0) return notes;

  const outFingers: Array<number | undefined> = notes.map((n) => n.finger);
  const rhEntries: Array<{ origIndex: number; midi: number; startMs: number; endMs: number; finger?: number }> = [];
  const lhEntries: Array<{ origIndex: number; midi: number; startMs: number; endMs: number; finger?: number }> = [];

  for (let i = 0; i < notes.length; i++) {
    const n = notes[i];
    const transposedMidi = Math.max(21, Math.min(108, n.midi + transpose));
    const entry = {
      origIndex: i,
      midi: transposedMidi,
      startMs: n.startMs,
      endMs: n.endMs,
      finger: n.finger,
    };
    if (n.hand === 'left') lhEntries.push(entry);
    else rhEntries.push(entry);
  }

  solveHandFingerings(rhEntries, 'right', outFingers);
  solveHandFingerings(lhEntries, 'left', outFingers);

  return notes.map((n, i) =>
    n.finger !== undefined ? n : { ...n, finger: outFingers[i] },
  );
}
