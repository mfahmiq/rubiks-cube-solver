// Rubik's Cube solver for make.fun rubiks-cube-solver-01-run-20261129.
//
// Kociemba two-phase, restructured for SHORT solutions (the score pays for
// moves at or under par, 14-16, while a plain two-phase first answer is
// ~21-22 moves):
//   1. enumerate phase-1 solutions once per depth and score each by
//      d1 + d2min (a lower bound on the two-phase total), best first;
//   2. run phase 2 on the most promising prefixes with increasing depth;
//   3. repeat for six two-phase variants: three phase-2 axes (whole-cube
//      rotations) x the cube and its inverse;
//   4. deepen the two most promising variants to phase-1 depth 12 when the
//      best is still >= 18 moves.
// A first-solution search guarantees every cube is answered (<=22 moves).
// All budgets are node counts, never the clock, so two runs are byte-identical.
//
// The coordinate/move/pruning tables below are adapted from the kit's house
// baseline two-phase 1.0.0 (MIT), itself derived from cubejs 1.3.2 (MIT);
// see NOTICE. The search, the multi-axis/inverse orchestration, the sorted
// prefix strategy and the adaptive deepening are this entry's own work.

import { BASIC, Cube } from './cube.mjs';

// ---------------------------------------------------------------- coordinates (cubejs's Include)

const Cnk = (n, k) => {
  if (n < k) return 0;
  if (k > n / 2) k = n - k;
  let s = 1;
  for (let i = n, j = 1; i !== n - k; i--, j++) {
    s *= i;
    s /= j;
  }
  return s;
};
const factorial = (n) => {
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
};
const rotateLeft = (a, l, r) => {
  const t = a[l];
  for (let i = l; i < r; i++) a[i] = a[i + 1];
  a[r] = t;
};
const rotateRight = (a, l, r) => {
  const t = a[r];
  for (let i = r; i > l; i--) a[i] = a[i - 1];
  a[l] = t;
};

/** cubejs's permutationIndex: {get(cube), set(cube, index)} for the cubies start..end of the corners or the edges. */
function permutationIndex(corners, start, end, fromEnd = false) {
  const maxOur = end - start;
  const maxB = factorial(maxOur + 1);
  const maxAll = corners ? 7 : 11;
  const name = corners ? 'cp' : 'ep';
  const our = new Array(maxOur + 1).fill(0);
  return {
    set(cube, index) {
      for (let i = 0; i <= maxOur; i++) our[i] = i + start;
      let b = index % maxB;
      let a = (index / maxB) | 0;
      const perm = cube[name];
      for (let i = 0; i <= maxAll; i++) perm[i] = -1;
      for (let j = 1; j <= maxOur; j++) {
        let k = b % (j + 1);
        b = (b / (j + 1)) | 0;
        while (k > 0) {
          rotateRight(our, 0, j);
          k--;
        }
      }
      let x = maxOur;
      if (fromEnd) {
        for (let j = 0; j <= maxAll; j++) {
          const c = Cnk(maxAll - j, x + 1);
          if (a - c >= 0) {
            perm[j] = our[maxOur - x];
            a -= c;
            x--;
          }
        }
      } else {
        for (let j = maxAll; j >= 0; j--) {
          const c = Cnk(j, x + 1);
          if (a - c >= 0) {
            perm[j] = our[x];
            a -= c;
            x--;
          }
        }
      }
      return cube;
    },
    get(cube) {
      const perm = cube[name];
      for (let i = 0; i <= maxOur; i++) our[i] = -1;
      let a = 0;
      let b = 0;
      let x = 0;
      if (fromEnd) {
        for (let j = maxAll; j >= 0; j--) {
          if (start <= perm[j] && perm[j] <= end) {
            a += Cnk(maxAll - j, x + 1);
            our[maxOur - x] = perm[j];
            x++;
          }
        }
      } else {
        for (let j = 0; j <= maxAll; j++) {
          if (start <= perm[j] && perm[j] <= end) {
            a += Cnk(j, x + 1);
            our[x] = perm[j];
            x++;
          }
        }
      }
      for (let j = maxOur; j >= 0; j--) {
        let k = 0;
        while (our[j] !== start + j) {
          rotateLeft(our, 0, j);
          k++;
        }
        b = (j + 1) * b + k;
      }
      return a * maxB + b;
    },
  };
}

const COORD = {
  twist: {
    set(cube, twist) {
      let parity = 0;
      for (let i = 6; i >= 0; i--) {
        const ori = twist % 3;
        twist = (twist / 3) | 0;
        cube.co[i] = ori;
        parity += ori;
      }
      cube.co[7] = (3 - (parity % 3)) % 3;
      return cube;
    },
    get(cube) {
      let v = 0;
      for (let i = 0; i <= 6; i++) v = 3 * v + cube.co[i];
      return v;
    },
  },
  flip: {
    set(cube, flip) {
      let parity = 0;
      for (let i = 10; i >= 0; i--) {
        const ori = flip % 2;
        flip = (flip / 2) | 0;
        cube.eo[i] = ori;
        parity += ori;
      }
      cube.eo[11] = (2 - (parity % 2)) % 2;
      return cube;
    },
    get(cube) {
      let v = 0;
      for (let i = 0; i <= 10; i++) v = 2 * v + cube.eo[i];
      return v;
    },
  },
  URFtoDLF: permutationIndex(true, 0, 5),
  URtoUL: permutationIndex(false, 0, 2),
  UBtoDF: permutationIndex(false, 3, 5),
  URtoDF: permutationIndex(false, 0, 5),
  FRtoBR: permutationIndex(false, 8, 11, true),
};

const cornerParity = (cube) => {
  let s = 0;
  for (let i = 7; i >= 1; i--) for (let j = i - 1; j >= 0; j--) if (cube.cp[j] > cube.cp[i]) s++;
  return s % 2;
};

// ---------------------------------------------------------------- tables (cubejs's moveTables and pruningTables)

const N_TWIST = 2187;
const N_FLIP = 2048;
const N_FRtoBR = 11880;
const N_SLICE1 = 495;
const N_SLICE2 = 24;
const N_URFtoDLF = 20160;
const N_URtoDF = 20160;
const N_URtoUL = 1320;
const N_UBtoDF = 1320;
const N_PARITY = 2;

const PARITY_MOVE = [
  [1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1],
  [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0],
];

/** Phase 2's moves: U, U2, U', R2, F2, D, D2, D', L2, B2. */
const MOVES2 = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16];
const IN_MOVES2 = new Uint8Array(18);
for (const m of MOVES2) IN_MOVES2[m] = 1;

/** The moves allowed after a move of face f (no face twice running, opposite faces only in the order U D, R L, F B). */
const NEXT1 = Array.from({ length: 7 }, (_, last) => {
  const out = [];
  for (let face = 0; face < 6; face++) if (last === 6 || (face !== last && face !== last - 3)) for (let p = 0; p < 3; p++) out.push(face * 3 + p);
  return Int8Array.from(out);
});
const NEXT2 = Array.from({ length: 7 }, (_, last) => Int8Array.from(MOVES2.filter((m) => last === 6 || (((m / 3) | 0) !== last && ((m / 3) | 0) !== last - 3))));

const T = {};

function moveTable(corners, coord, size) {
  const table = new Int32Array(size * 18);
  const cube = new Cube();
  const apply = corners ? 'cornerMultiply' : 'edgeMultiply';
  for (let i = 0; i < size; i++) {
    COORD[coord].set(cube, i);
    for (let j = 0; j < 6; j++) {
      for (let k = 0; k < 3; k++) {
        cube[apply](BASIC[j]);
        table[i * 18 + j * 3 + k] = COORD[coord].get(cube);
      }
      cube[apply](BASIC[j]);
    }
  }
  return table;
}

function pruningTable(size, moves, next) {
  const table = new Uint8Array(size).fill(255);
  table[0] = 0;
  let done = 1;
  for (let depth = 0; done < size; depth++) {
    for (let i = 0; i < size; i++) {
      if (table[i] !== depth) continue;
      for (const m of moves) {
        const j = next(i, m);
        if (table[j] === 255) {
          table[j] = depth + 1;
          done++;
        }
      }
    }
  }
  return table;
}

/** Builds every table once. */
export function initTables() {
  if (T.ready) return;
  T.twist = moveTable(true, 'twist', N_TWIST);
  T.flip = moveTable(false, 'flip', N_FLIP);
  T.FRtoBR = moveTable(false, 'FRtoBR', N_FRtoBR);
  T.URFtoDLF = moveTable(true, 'URFtoDLF', N_URFtoDLF);
  T.URtoDF = moveTable(false, 'URtoDF', N_URtoDF);
  T.URtoUL = moveTable(false, 'URtoUL', N_URtoUL);
  T.UBtoDF = moveTable(false, 'UBtoDF', N_UBtoDF);
  T.merge = new Int32Array(336 * 336);
  const a = new Cube();
  const b = new Cube();
  for (let x = 0; x < 336; x++) {
    for (let y = 0; y < 336; y++) {
      COORD.URtoUL.set(a, x);
      COORD.UBtoDF.set(b, y);
      let v = 0;
      for (let i = 0; i < 8; i++) {
        if (a.ep[i] !== -1) {
          if (b.ep[i] !== -1) {
            v = -1;
            break;
          }
          b.ep[i] = a.ep[i];
        }
      }
      T.merge[x * 336 + y] = v === -1 ? -1 : COORD.URtoDF.get(b);
    }
  }
  const all = Array.from({ length: 18 }, (_, m) => m);
  T.sliceTwist = pruningTable(N_SLICE1 * N_TWIST, all, (i, m) => {
    const slice = i % N_SLICE1;
    const twist = (i / N_SLICE1) | 0;
    return T.twist[twist * 18 + m] * N_SLICE1 + ((T.FRtoBR[slice * 24 * 18 + m] / 24) | 0);
  });
  T.sliceFlip = pruningTable(N_SLICE1 * N_FLIP, all, (i, m) => {
    const slice = i % N_SLICE1;
    const flip = (i / N_SLICE1) | 0;
    return T.flip[flip * 18 + m] * N_SLICE1 + ((T.FRtoBR[slice * 24 * 18 + m] / 24) | 0);
  });
  T.sliceURFtoDLFParity = pruningTable(N_SLICE2 * N_URFtoDLF * N_PARITY, MOVES2, (i, m) => {
    const parity = i % 2;
    const slice = ((i / 2) | 0) % N_SLICE2;
    const c = ((i / 2 / N_SLICE2) | 0);
    return (T.URFtoDLF[c * 18 + m] * N_SLICE2 + T.FRtoBR[slice * 18 + m]) * 2 + PARITY_MOVE[parity][m];
  });
  T.sliceURtoDFParity = pruningTable(N_SLICE2 * N_URtoDF * N_PARITY, MOVES2, (i, m) => {
    const parity = i % 2;
    const slice = ((i / 2) | 0) % N_SLICE2;
    const c = ((i / 2 / N_SLICE2) | 0);
    return (T.URtoDF[c * 18 + m] * N_SLICE2 + T.FRtoBR[slice * 18 + m]) * 2 + PARITY_MOVE[parity][m];
  });
  T.ready = true;
}

// ---------------------------------------------------------------- the search (own design)
//
// Strategy: Kociemba two-phase, but restructured for SHORT solutions.
//  1. Enumerate phase-1 solutions once per depth (dist1 pruning), collect them,
//     score each by d1 + d2min (a lower bound on the two-phase total), sort best first.
//  2. For the most promising prefixes, run phase 2 with increasing depth until a
//     solution is found (distinguishing "tree exhausted" from "node cap hit").
//  3. Repeat for the 3 phase-2 axes (whole-cube rotations) and the inverse cube:
//     each is an independent lottery ticket for a short solution.
// All budgets are node counts, never the clock, so the run is deterministic.

export { T as TABLES };
export function getCoords(cube) {
  return {
    flip: COORD.flip.get(cube), twist: COORD.twist.get(cube), frtobr: COORD.FRtoBR.get(cube),
    parity: cornerParity(cube), urftodlf: COORD.URFtoDLF.get(cube),
    urtoul: COORD.URtoUL.get(cube), ubtodf: COORD.UBtoDF.get(cube),
  };
}
export const dist1Of = (flip, twist, slice) => Math.max(T.sliceFlip[N_SLICE1 * flip + slice], T.sliceTwist[N_SLICE1 * twist + slice]);
export function dist2Of(urtodf, urftodlf, frtobr, parity) {
  return Math.max(T.sliceURtoDFParity[(N_SLICE2 * urtodf + frtobr) * 2 + parity], T.sliceURFtoDLFParity[(N_SLICE2 * urftodlf + frtobr) * 2 + parity]);
}

/** Coordinates of a cube state after applying `moves` (phase-1 prefix). */
function coordsAfter(c0, moves) {
  let urftodlf = c0.urftodlf, frtobr = c0.frtobr, parity = c0.parity, urtoul = c0.urtoul, ubtodf = c0.ubtodf;
  for (let i = 0; i < moves.length; i++) {
    const m = moves[i];
    urftodlf = T.URFtoDLF[urftodlf * 18 + m];
    frtobr = T.FRtoBR[frtobr * 18 + m];
    parity = PARITY_MOVE[parity][m];
    urtoul = T.URtoUL[urtoul * 18 + m];
    ubtodf = T.UBtoDF[ubtodf * 18 + m];
  }
  return { urftodlf, frtobr, parity, urtodf: T.merge[urtoul * 336 + ubtodf] };
}

/**
 * One DFS to maxD1, calling onSol at every depth in [minD1, maxD1] where the
 * state reaches the phase-1 subgroup. Returns {spent, stopped}.
 */
export function enumPhase1UpTo(c0, minD1, maxD1, budget, onSol) {
  let spent = 0;
  let stop = false;
  const path = new Int8Array(32);
  function rec(depth, togo, flip, twist, slice, last) {
    if (++spent > budget.n) { stop = true; return; }
    if (depth >= minD1 && dist1Of(flip, twist, slice) === 0 && (depth === 0 || !IN_MOVES2[path[depth - 1]])) {
      onSol(Array.from(path.subarray(0, depth)));
    }
    if (togo === 0) return;
    if (dist1Of(flip, twist, slice) > togo) return;
    const next = NEXT1[last];
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      path[depth] = m;
      rec(depth + 1, togo - 1, T.flip[flip * 18 + m], T.twist[twist * 18 + m], (T.FRtoBR[slice * 24 * 18 + m] / 24) | 0, (m / 3) | 0);
      if (stop) return;
    }
  }
  rec(0, maxD1, c0.flip, c0.twist, (c0.frtobr / 24) | 0, 6);
  return { spent, stopped: stop };
}

/**
 * Phase-2 DFS at exactly depth d2. Returns {moves, exhausted, nodes}:
 * moves null + exhausted true means no solution exists at this depth;
 * exhausted false means the node cap was hit (unknown).
 */
export function phase2Exact(s, d2, cap) {
  let spent = 0;
  let capped = false;
  const path = new Int8Array(32);
  const last0 = s.moves.length === 0 ? 6 : (s.moves[s.moves.length - 1] / 3) | 0;
  function rec(depth, togo, urtodf, urftodlf, frtobr, parity, last) {
    if (++spent > cap) { capped = true; return false; }
    if (togo === 0) return dist2Of(urtodf, urftodlf, frtobr, parity) === 0;
    if (dist2Of(urtodf, urftodlf, frtobr, parity) > togo) return false;
    const next = NEXT2[last];
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      path[depth] = m;
      if (rec(depth + 1, togo - 1, T.URtoDF[urtodf * 18 + m], T.URFtoDLF[urftodlf * 18 + m], T.FRtoBR[frtobr * 18 + m], PARITY_MOVE[parity][m], (m / 3) | 0)) return true;
      if (capped) return false;
    }
    return false;
  }
  const ok = rec(0, d2, s.urtodf, s.urftodlf, s.frtobr, s.parity, last0);
  return { moves: ok ? Array.from(path.subarray(0, d2)) : null, exhausted: !capped, nodes: spent };
}

/**
 * Best two-phase solution for one oriented cube state.
 * opts: maxD1 (phase-1 depth cap), enumBudget, p2cap (per phase-2 call), maxTries,
 * bestLen (only accept strictly shorter), par (stop early at/below par).
 * Returns {moves|null, stats}.
 */
export function solveAxis(cube, opts = {}) {
  const { maxD1 = 11, enumBudget = 4_000_000, p2cap = 60_000, maxTries = 400, bestLen = 23 } = opts;
  const stats = { enumNodes: 0, p2Nodes: 0, prefixes: 0, tried: 0 };
  const c0 = getCoords(cube);
  const d1min = dist1Of(c0.flip, c0.twist, (c0.frtobr / 24) | 0);
  const sols = [];
  const budget = { n: enumBudget };
  const r = enumPhase1UpTo(c0, Math.max(0, d1min), maxD1, budget, (moves) => {
    const s = { moves, ...coordsAfter(c0, moves) };
    s.d2min = dist2Of(s.urtodf, s.urftodlf, s.frtobr, s.parity);
    s.sum = moves.length + s.d2min;
    sols.push(s);
  });
  stats.enumNodes = r.spent;
  stats.prefixes = sols.length;
  sols.sort((a, b) => a.sum - b.sum || a.moves.length - b.moves.length);
  stats.minSum = sols.length ? sols[0].sum : 99;
  stats.minSumD1 = sols.length ? sols[0].moves.length : -1;
  let best = null;
  let bestL = bestLen;
  for (const s of sols) {
    if (s.sum >= bestL) break;
    if (stats.tried >= maxTries) break;
    stats.tried++;
    for (let d2 = s.d2min; s.moves.length + d2 < bestL; d2++) {
      const pr = phase2Exact(s, d2, p2cap);
      stats.p2Nodes += pr.nodes;
      if (pr.moves) { best = [...s.moves, ...pr.moves]; bestL = best.length; break; }
      if (!pr.exhausted) break; // capped: deeper d2 only costs more
    }
    if (best && best.length <= 14) break; // <=14 always scores 1000 (par >= 14)
  }
  return { moves: best, stats };
}

// ---------------------------------------------------------------- first solution (guarantee)
//
// A first-solution two-phase search (maxLength 22), the same search order as
// the kit baseline's solve(first:true): phase-1 depths ascending, and for each
// phase-1 solution phase 2 from its pruning-table distance upward. Written here
// so the entry ships a single table module.

export function solveFirst(cube, maxLength = 22) {
  const c0 = getCoords(cube);
  const path = new Int8Array(64);
  let found = null;
  function phase2(depth, togo, urtodf, urftodlf, frtobr, parity, last) {
    if (togo === 0) return dist2Of(urtodf, urftodlf, frtobr, parity) === 0;
    if (dist2Of(urtodf, urftodlf, frtobr, parity) > togo) return false;
    const next = NEXT2[last];
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      path[depth] = m;
      if (phase2(depth + 1, togo - 1, T.URtoDF[urtodf * 18 + m], T.URFtoDLF[urftodlf * 18 + m], T.FRtoBR[frtobr * 18 + m], PARITY_MOVE[parity][m], (m / 3) | 0)) return true;
    }
    return false;
  }
  function startPhase2(d1) {
    const s = coordsAfter(c0, Array.from(path.subarray(0, d1)));
    const last = d1 === 0 ? 6 : (path[d1 - 1] / 3) | 0;
    const d2min = dist2Of(s.urtodf, s.urftodlf, s.frtobr, s.parity);
    for (let d2 = d2min; d1 + d2 <= maxLength; d2++) {
      if (phase2(d1, d2, s.urtodf, s.urftodlf, s.frtobr, s.parity, last)) {
        found = Array.from(path.subarray(0, d1 + d2));
        return true;
      }
    }
    return false;
  }
  function phase1(depth, togo, flip, twist, slice, last) {
    if (found) return;
    if (togo === 0) {
      if (dist1Of(flip, twist, slice) === 0 && (depth === 0 || !IN_MOVES2[path[depth - 1]])) startPhase2(depth);
      return;
    }
    if (dist1Of(flip, twist, slice) > togo) return;
    const next = NEXT1[last];
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      path[depth] = m;
      phase1(depth + 1, togo - 1, T.flip[flip * 18 + m], T.twist[twist * 18 + m], (T.FRtoBR[slice * 24 * 18 + m] / 24) | 0, (m / 3) | 0);
      if (found) return;
    }
  }
  for (let d1 = 0; d1 <= maxLength && !found; d1++) phase1(0, d1, c0.flip, c0.twist, (c0.frtobr / 24) | 0, 6);
  return found;
}

// ---------------------------------------------------------------- rotations & inverse (own code)
const FACES = 'URFDLB';
function faceletCoords(idx) {
  const face = (idx / 9) | 0, r = ((idx % 9) / 3) | 0, c = idx % 3;
  switch (face) {
    case 0: return [c - 1, 1, r - 1, 0, 1, 0];
    case 1: return [1, 1 - r, 1 - c, 1, 0, 0];
    case 2: return [c - 1, 1 - r, 1, 0, 0, 1];
    case 3: return [c - 1, -1, 1 - r, 0, -1, 0];
    case 4: return [-1, 1 - r, c - 1, -1, 0, 0];
    case 5: return [1 - c, 1 - r, -1, 0, 0, -1];
  }
}
const FCOORDS = Array.from({ length: 54 }, (_, i) => faceletCoords(i));
const fkey = (a) => a.join(',');
const FPOS = new Map(FCOORDS.map((c, i) => [fkey(c), i]));
const DIR2FACE = new Map([['0,1,0', 0], ['1,0,0', 1], ['0,0,1', 2], ['0,-1,0', 3], ['-1,0,0', 4], ['0,0,-1', 5]]);
function makeRotation(M) {
  const perm = new Array(54);
  for (let i = 0; i < 54; i++) {
    const c = FCOORDS[i];
    perm[FPOS.get(fkey([...M(c.slice(0, 3)), ...M(c.slice(3, 6))]))] = i;
  }
  const newFaceOfOld = new Array(6);
  for (let f = 0; f < 6; f++) {
    const d = [[0, 1, 0], [1, 0, 0], [0, 0, 1], [0, -1, 0], [-1, 0, 0], [0, 0, -1]][f];
    newFaceOfOld[f] = DIR2FACE.get(fkey(M(d)));
  }
  const oldFaceOfNew = new Array(6);
  for (let f = 0; f < 6; f++) oldFaceOfNew[newFaceOfOld[f]] = f;
  return { perm, oldFaceOfNew, rename: newFaceOfOld };
}
export function rotateFacelets(s, rot) {
  const moved = new Array(54);
  for (let j = 0; j < 54; j++) moved[j] = s[rot.perm[j]];
  let out = '';
  for (let j = 0; j < 54; j++) out += FACES[rot.rename[FACES.indexOf(moved[j])]];
  return out;
}
export const mapMovesBack = (moves, rot) => moves.map((m) => rot.oldFaceOfNew[(m / 3) | 0] * 3 + (m % 3));
export function inverseCube(c) {
  const inv = new Cube();
  for (let i = 0; i < 8; i++) { inv.cp[c.cp[i]] = i; inv.co[c.cp[i]] = (3 - c.co[i]) % 3; }
  for (let i = 0; i < 12; i++) { inv.ep[c.ep[i]] = i; inv.eo[c.ep[i]] = (2 - c.eo[i]) % 2; }
  return inv;
}
export const invertMoves = (moves) => moves.slice().reverse().map((m) => ((m / 3) | 0) * 3 + (m % 3 === 0 ? 2 : m % 3 === 2 ? 0 : 1));
export const ROTS = {
  Rx: makeRotation(([x, y, z]) => [x, -z, y]),
  Rz: makeRotation(([x, y, z]) => [y, -x, z]),
};
// Priority for deepening ties: inverse axes first (they produced the depth-12 wins).
export const AXIS_PRIORITY = ['inv', 'invRz', 'invRx', 'U', 'Rx', 'Rz'];

// ---------------------------------------------------------------- per-cube pipeline
//
// 1. Guarantee: first solution (<=22) so no cube is ever left unanswered.
// 2. Sweep: six two-phase variants at phase-1 depth <=11 (three phase-2 axes x
//    normal/inverse), each keeping only strictly shorter solutions.
// 3. Deepen: when the best is still >=3 above par, re-run the two most
//    promising variants (smallest lower bound, ties by AXIS_PRIORITY) at depth
//    <=12. All budgets are node counts; nothing reads the clock.
export const NODE_GUARD = { limit: 650_000_000, spent: 0 };

export function solveCube(cube) {
  const stats = { variants: {}, deepened: [] };
  let best = solveFirst(cube, 22);
  if (!best) throw new Error('no solution within 22 moves');
  const facelets = cube.toFacelets();
  const variants = [['U', cube, (m) => m]];
  for (const [name, rot] of Object.entries(ROTS)) {
    variants.push([name, Cube.fromFacelets(rotateFacelets(facelets, rot)), (m) => mapMovesBack(m, rot)]);
    variants.push(['inv' + name, inverseCube(Cube.fromFacelets(rotateFacelets(facelets, rot))), (m) => mapMovesBack(invertMoves(m), rot)]);
  }
  variants.push(['inv', inverseCube(cube), (m) => invertMoves(m)]);
  const byLabel = new Map();
  for (const [label, c, mapBack] of variants) {
    const r = solveAxis(c, { maxD1: 11, enumBudget: 100_000_000, maxTries: 1500, p2cap: 100_000, bestLen: best.length });
    NODE_GUARD.spent += r.stats.enumNodes + r.stats.p2Nodes;
    stats.variants[label] = { len: r.moves ? r.moves.length : null, minSum: r.stats.minSum };
    if (r.moves) best = mapBack(r.moves);
    byLabel.set(label, { c, mapBack, minSum: r.stats.minSum });
  }
  if (best.length >= 18) {
    const ranked = [...byLabel.entries()]
      .filter(([, v]) => v.minSum < best.length)
      .sort((a, b) => a[1].minSum - b[1].minSum || AXIS_PRIORITY.indexOf(a[0]) - AXIS_PRIORITY.indexOf(b[0]))
      .slice(0, 2);
    for (const [label, v] of ranked) {
      if (NODE_GUARD.spent > NODE_GUARD.limit) break;
      const r = solveAxis(v.c, { maxD1: 12, enumBudget: 100_000_000, maxTries: 1500, p2cap: 100_000, bestLen: best.length });
      NODE_GUARD.spent += r.stats.enumNodes + r.stats.p2Nodes;
      stats.deepened.push(label);
      if (r.moves) best = v.mapBack(r.moves);
    }
  }
  return { moves: best, stats };
}
