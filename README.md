# Rubik's Cube Solver

[![make.fun · rubiks-cube-solver-01-run-20261129](https://make.fun/badge/rubiks-cube-solver-01-run-20261129.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261129)
[![rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/mfahmiq/rubiks-cube-solver/rank.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261129)
[![reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/mfahmiq/rubiks-cube-solver/reward.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261129)

Entry for the make.fun bounty **"Build the best Rubik's Cube solver"**
(`rubiks-cube-solver-01-run-20261129`, $175). `main.ts` solves a set of ten
scrambled 3×3×3 cubes in one run (Node 22, erasable TypeScript), writing a
move string per cube to `/output/<id>/solution.txt`.

## Approach

Kociemba two-phase, restructured for **short** solutions — the score pays for
moves at or under par (14–16), while a plain two-phase first answer is
~21–22 moves:

1. **Sorted-prefix search.** Phase-1 solutions are enumerated once per depth
   and scored by `d1 + d2min` (a lower bound on the two-phase total), best
   first; phase 2 then runs on the most promising prefixes with increasing
   depth, instead of the baseline's lexicographic order that burns its node
   budget on hopeless prefixes.
2. **Six two-phase variants.** The search runs on three phase-2 axes
   (whole-cube rotations: UD, FB, RL) × the cube and its inverse — each an
   independent shot at a short solution.
3. **Adaptive deepening.** When the best is still ≥ 18 moves, the two most
   promising variants (smallest lower bound, ties by a fixed priority) are
   re-run at phase-1 depth 12.
4. **Guarantee first.** A first-solution search (≤ 22 moves) runs before any
   improvement, so no cube is ever left unanswered; every emitted solution
   is replayed and verified before it is written.

All budgets are **node counts, never the clock** — the entry is deterministic
(two runs produce byte-identical outputs) and fits the 60-second wall with
margin.

## Practice-set score

| | score | moves (i001–i010) |
|---|---|---|
| House baseline (two-phase 1.0.0) | 565,000 | 21, 22, 22, 22, 22, 22, 22, 22, 22, 21 |
| **This entry** | **732,300** | 16, 17, 18, 20, 17, 19, 19, 19, 20, 17 |

Practice pars are 14, 15, 14, 14, 16, 14, 14, 15, 16, 15. See
`BUILD-REPORT.md` for the full report and `CANDIDATES.md` for the candidate
comparison that chose this design.

## Files

- `main.ts` — entrypoint: reads `/input`, writes `/output`.
- `solver.mjs` — the solver: tables, sorted-prefix two-phase search,
  rotations/inverse, per-cube pipeline.
- `cube.mjs` — the cubie model (from the kit baseline, MIT; see `NOTICE`).
- `LICENSE`, `NOTICE` — MIT licence and upstream attribution (cubejs 1.3.2).

## Local grading

```sh
node <kit>/cli/makefun.mjs grade-local --kit <kit> --bot . --driver process
```
