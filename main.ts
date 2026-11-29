// Entry for make.fun rubiks-cube-solver-01-run-20261129.
//
// Reads every /input/<id>/cube.txt (Kociemba facelet string), solves the set in
// one run with the multi-axis two-phase solver in solver.mjs, and writes
// /output/<id>/solution.txt for each instance, creating the directory.
//
// Deterministic: the solver budgets by node count, never by the clock, and
// never reads the clock, the environment (beyond the input/output directory
// paths, as the kit starter does) or any file outside /bot, /input, /output.
// Every emitted solution is replayed here before it is written; if a pipeline
// answer ever failed to solve, the guaranteed first solution is used instead,
// so no instance is left unanswered.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './cube.mjs';
import { initTables, solveCube, solveFirst } from './solver.mjs';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

initTables();
for (const id of readdirSync(I).sort()) {
  let moves = [];
  try {
    const cube = Cube.fromFacelets(readFileSync(join(I, id, 'cube.txt'), 'utf8').trim());
    if (cube !== null) {
      moves = solveCube(cube).moves;
      if (!cube.clone().apply(moves).isSolved()) {
        const fallback = solveFirst(cube, 22);
        moves = fallback !== null && cube.clone().apply(fallback).isSolved() ? fallback : [];
      }
    }
  } catch {
    moves = [];
  }
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), moves.map(moveName).join(' ') + '\n');
}
