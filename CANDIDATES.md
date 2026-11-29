# Candidate comparison (practice set, pars 14, 15, 14, 14, 16, 14, 14, 15, 16, 15)

Scored with the kit's scorer on the practice set. Baseline for reference:
house two-phase 1.0.0, **565,000** (moves 21, 22, 22, 22, 22, 22, 22, 22,
22, 21). Every candidate below was run on the same 10 practice cubes; all
move counts were verified by replaying the solution on the cube.

## (a) Baseline two-phase, first solution ≤ 22 (the house baseline itself)

- Score **565,000**. Moves 21–22. ~0.3 s for the set.
- The starting point. A plain two-phase answer is 5–8 moves above par, so
  it scores ~565/1000 per cube.

## (b) Baseline `solve()`, continued search (first: false), 3M nodes/cube

- Score **634,600**. Moves 16, 21, 22, 21, 19, 20, 21, 19, 22, 21.
- Letting the baseline's own search run past its first solution helps (+70k),
  but the search order (phase-1 depths ascending, phase 2 retried at every
  increasing depth for every prefix) burns nodes on hopeless prefixes: i002
  stays at 21 even at 10M nodes/cube.

## (c) Sorted-prefix two-phase, one axis (UD), phase-1 depth ≤ 11

- Score **634,600**. Moves 16, 21, 22, 21, 19, 20, 21, 19, 22, 21. ~0.8 s.
- Same score as (b) at a fraction of the nodes: collecting phase-1 solutions
  per depth, sorting by `d1 + d2min`, and running phase 2 best-first is far
  more node-efficient. But depth 11 alone cannot reach the short solutions
  that need a phase-1 depth of 12 (the old solver's best i002/i003 solutions
  split 12+8).

## (d) Sorted-prefix two-phase, one axis, phase-1 depth ≤ 12

- Score **~645,000** (early variant with phase 2 capped at d2min+2).
- Depth 12 matters (i003 22 → 20), but capping phase 2 to d2min+2 loses
  solutions whose true phase-2 distance exceeds the pruning-table bound by
  3+ — the bound is loose for these cubes. Phase 2 must run with increasing
  depth until success, distinguishing "tree exhausted" from "node cap hit".

## (e) Multi-axis sorted-prefix, depth ≤ 11 (UD, FB, RL axes × inverse)

- Score **694,200**. Moves 16, 19, 18, 20, 17, 20, 20, 19, 20, 20.
  (~15 s, 280M nodes — with the depth-12 U axis included.)
- The big jump (+60k over one axis): different phase-2 axes are independent
  lottery tickets. Rotating the cube (verified by replay) and solving the
  inverse cube each find shorter solutions on different cubes.

## (f) (e) + inverse-on-rotated-axes variants (invRx, invRz)

- Score **715,700**. Moves 16, 19, 18, 20, 17, 19, 20, 19, 20, 17.
- The extra two variants help i006 (20 → 19) and i010 (20 → 17).

## (g) (f) + adaptive depth-12 deepening — CHOSEN

- Score **732,300**. Moves 16, 17, 18, 20, 17, 19, 19, 19, 20, 17.
  (~26 s, 463M nodes.)
- When the best is still ≥ 18 moves, the two most promising variants
  (smallest `d1 + d2min` lower bound, ties by fixed priority
  inv, invRz, invRx, U, Rx, Rz) are re-run at phase-1 depth 12.
  This finds i002 = 17 (via inverse, was 19) and i007 = 19 (via invRz,
  was 20). Deepening the other rotated axes to 12 was tested and gave
  nothing, so it is not done.

## (h) Window-replacement shortener (6→4, 5→3/4, 4→2/3)

- Score change **+0** on all 10 cubes. Rejected.
- Exhaustive canonical-sequence search over every window of the final
  solutions found no shorter equivalent (a random 6-window matches a
  4-sequence with probability ~0.6%). Cost ~8 s for nothing.

## (i) IDA* optimal solver with pattern databases — NOT BUILT

- Rejected on cost/benefit. Exact optimal solving needs pattern databases
  far larger than the 1 MiB repo cap (or minutes of BFS table-building at
  runtime). The two-phase design above already lands 1–3 moves above par
  on the practice set; the remaining gap is the phase-2 pruning bound, not
  the search structure.

## Verdict

Candidate (g): sorted-prefix two-phase × six variants + adaptive depth-12
deepening, with a guaranteed first solution up front. Practice score
**732,300** vs baseline **565,000** (+167,300), all 10 cubes solved and
verified by replay, deterministic by node-count budgeting.
