# Build report — rubiks-cube-solver-01-run-20261129

## Result (kit local grader, `--driver process`, 2026-11-29)

| | score | per-cube points (×1000) | moves |
|---|---|---|---|
| House baseline two-phase 1.0.0 | **564,967** | 556, 572, 524, 524, 623, 524, 524, 572, 623, 608 | 21, 22, 22, 22, 22, 22, 22, 22, 22, 21 |
| **This entry** | **732,209** | 813, 823, 684, 592, 909, 634, 634, 699, 712, 823 | **16, 17, 18, 20, 17, 19, 19, 19, 20, 17** |

- `answered: 10`, `passed: 1`, eligible `ranked yes, prize yes`.
- Practice pars: 14, 15, 14, 14, 16, 14, 14, 15, 16, 15.
- Entry size: 40,703 bytes over 6 counted files (limit 1,048,576).
- `result_sha256: 8ba0512991bd696dfe2bb6c7d3008bdbb67885e0bb673ea530503c793266a685`
  (grade-local run; the note says it cannot equal the server's because the
  server harness runs Node v26.13.1 and this machine runs v24.22.1).

## Chosen approach

Kociemba two-phase, restructured for short solutions (see `CANDIDATES.md`
for the full comparison):

1. **Sorted-prefix search** (`solver.mjs`): phase-1 solutions are enumerated
   once per depth and scored by `d1 + d2min`, best first; phase 2 runs on
   the most promising prefixes with increasing depth (distinguishing "tree
   exhausted" from "node cap hit"), instead of the baseline's lexicographic
   order.
2. **Six variants**: three phase-2 axes (whole-cube rotations UD/FB/RL) ×
   the cube and its inverse. Rotations are computed from 3D facelet
   coordinates (position + outward normal) and verified by replay.
3. **Adaptive deepening**: when the best is still ≥ 18 moves, the two most
   promising variants (smallest lower bound, ties by fixed priority
   inv, invRz, invRx, U, Rx, Rz) are re-run at phase-1 depth 12.
4. **Guarantee first**: a first-solution search (≤ 22 moves, verified
   move-for-move identical to the kit baseline's `solve(first: true)`)
   runs before any improvement, so no cube is ever unanswered; every
   emitted solution is replayed and verified in `main.ts` before writing.

## Determinism

- Budgets are node counts only; the code never reads the clock, the
  environment (beyond the input/output directory paths, as the kit starter
  does), or files outside `/bot`, `/input`, `/output`.
- Grader: `L1 regrade reproduced byte for byte` (two executions).
- Manual check: two full runs of `main.ts` on `practice/input` produce
  byte-identical `/output` trees (`diff -r` clean).

## Runtime

- ~26 s wall locally for the full set (463M nodes); initTables ~1.5 s.
  The 60 s grader wall leaves roughly 2× headroom on a comparable core.
  A global node guard (650M) stops further deepening if the budget is ever
  exceeded, deterministically.

## What was rejected

- Window-replacement shortener: +0 moves on all 10 practice cubes.
- Depth-12 deepening of the non-inverse rotated axes: no improvement.
- Bigger phase-2 caps / more prefix tries: no improvement (prefixes are
  exhausted; the limit is the phase-2 pruning bound, not the budget).
- IDA* with pattern databases: exceeds the 1 MiB repo cap / build time.

## Files

- `main.ts` — entrypoint (reads `/input`, writes `/output`, verifies).
- `solver.mjs` — tables, sorted-prefix search, rotations/inverse, pipeline.
- `cube.mjs` — cubie model (kit baseline, MIT; see `NOTICE`).
- `README.md`, `CANDIDATES.md`, `BUILD-REPORT.md` (this file).
- `LICENSE` (MIT, starter), `NOTICE` (upstream attribution).

## Not done by this agent (for the parent)

- No push to GitHub and no submission — the parent does that.
- No payment; entry is free. Usage rows still need attaching by the parent
  (a Muse subagent cannot attach its own rows).
