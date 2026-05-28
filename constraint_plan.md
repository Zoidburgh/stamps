# Constraint Plan — Frame puzzle

> **STATUS: DRAFT.** Working document. Nothing here is final; numbers and
> diagnoses are starting points, not commitments. As constraints get
> playtested, mark them with `// LOCKED YYYY-MM-DD` comments in the
> checker files when their behaviour is confirmed.

## 0. Context

The game is currently the constraint-puzzle direction (see `GDD-CONNECT.md` §
post-pivot). Player frames a 2×2 region, optionally rotates, stamps it. The
WIN condition is "every constraint of every color is satisfied." The
constraint subsystem is modular: new types are one file under
`src/core/constraints/checkers/` plus one line in `registry.ts`.

**Key design pressure** (USER, 2026-05-28): constraints must NOT be
trivially satisfiable in a single 2×2 stamp. A 2×2 stamp deposits at most
4 cells in a 2×2 footprint. Any constraint whose target shape FITS inside a
2×2 (e.g., the original `shape:2x2`, the 3-cell L) can be solved in one
move once the source palette is good — that defeats the framing verb.

The constraints below are designed to FORCE multi-stamp planning,
positional reasoning, or inter-color decisions that a single stamp can't
handle.

---

## 1. Currently implemented

| Type | File | Trivial in 2×2? | Status |
|---|---|---|---|
| `shape:L` (≥3 cells, multi-group OK) | `checkers/lShape.ts` | YES (3-cell L fits in 2×2) | needs to be buffed |
| `isolated` (no 4-adjacent same color) | `checkers/isolated.ts` | NO (stamps want to cluster) | keep |
| `shape:2x2` (multi-group OK) | `checkers/square2x2.ts` | YES (exactly one stamp) | tutorial-only |

**Recommendation**: keep `isolated` as-is; promote `shape:L` and `shape:2x2`
to "tutorial-only" status; the production puzzles draw from the new types
below.

---

## 2. The 10 candidate constraints

Each one is annotated with:
- **Rule**: exact win condition in one sentence.
- **Type-string**: proposed registry key.
- **Why non-trivial**: which property prevents single-stamp solutions.
- **Min stamps**: lower bound on a clean solve.
- **Cognitive type**: shape-local / positional / relational / topological.
- **Effort**: rough implementation time.

### 2.1 Straight line ≥3 cells

- **Rule**: All cells of the target form one straight horizontal or vertical run, length ≥3.
- **Type-string**: `shape:line`
- **Why non-trivial**: A 2×2 stamp deposits at most 2 cells in any straight line. A 3-cell line requires at least 2 perfectly aligned stamps.
- **Min stamps**: 2
- **Cognitive type**: shape-local
- **Effort**: ~30 min

### 2.2 Large L (≥5 cells)

- **Rule**: All cells of the target form one L with ≥5 cells (bbox 3×3 or larger).
- **Type-string**: `shape:L` (with `minSize: 5` param)
- **Why non-trivial**: Spans 3×3 bbox at minimum. Cannot fit in a 2×2 stamp.
- **Min stamps**: 2
- **Cognitive type**: shape-local
- **Effort**: tweak existing checker (~10 min — just enforce minSize)

### 2.3 Plus / 5-cell cross

- **Rule**: All cells of the target form a `+` shape — 1 center cell + 4 cells orthogonally adjacent. Exactly 5 cells.
- **Type-string**: `shape:plus`
- **Why non-trivial**: Spans 3×3 bbox; symmetric shape means small framing errors produce wrong shape.
- **Min stamps**: 2 (carefully aligned)
- **Cognitive type**: shape-local
- **Effort**: ~45 min

### 2.4 Hollow rectangle frame

- **Rule**: Cells form the perimeter of a rectangle ≥3×3 (interior cells are NOT this color). Multi-group allowed.
- **Type-string**: `shape:frame`
- **Why non-trivial**: Minimum 8 cells (3×3 frame). Each stamp covers ≤4 cells; needs ≥4 stamps minimum (corners + edges). Interior must remain empty.
- **Min stamps**: 4+
- **Cognitive type**: shape-local + topology
- **Effort**: ~1 hr (corner detection + edge enumeration)

### 2.5 Solid 3×3 block

- **Rule**: All cells of the target form a 3×3 block (exactly 9 cells in a 3×3 bbox).
- **Type-string**: `shape:block` (with `size: 3` param)
- **Why non-trivial**: 9 cells > 4 per stamp. Needs ≥3 stamps and aligned planning.
- **Min stamps**: 3
- **Cognitive type**: shape-local
- **Effort**: ~30 min (generalize current 2×2 checker)

### 2.6 Edge-perimeter only

- **Rule**: Every cell of the target color must touch the board edge (row 0, last row, col 0, or last col).
- **Type-string**: `region:edge`
- **Why non-trivial**: Stamping near the edge puts SOME cells in interior rows, which violates the rule. Needs careful 2×2 alignment so the stamp's footprint stays on the edge.
- **Min stamps**: 1+ (but adjacent-to-edge requires specific framing)
- **Cognitive type**: positional
- **Effort**: ~30 min

### 2.7 Interior only

- **Rule**: No cell of the target color may touch the board edge.
- **Type-string**: `region:interior`
- **Why non-trivial**: Inverse of #2.6. Stamps near the perimeter immediately violate. Players must plan AWAY from the edge.
- **Min stamps**: 1+
- **Cognitive type**: positional
- **Effort**: ~30 min

### 2.8 No-touch (pair)

- **Rule**: Cells of color A and cells of color B must NEVER be 4-adjacent. Cells of A can touch other A's; same for B's.
- **Type-string**: `no-touch`
- **Why non-trivial**: Multi-color captures (any 2×2 capture from a region containing both colors) put A and B adjacent in one stamp. Player must take single-color captures OR position carefully so adjacent cells of the conflicting color don't end up in the same stamp.
- **Min stamps**: n/a (relational, not shape-driven)
- **Cognitive type**: relational (binary, two targets)
- **Effort**: ~45 min (constraint takes two `target` fields)

### 2.9 Single connected component

- **Rule**: All cells of the target color form exactly ONE 4-connected group (no fragments).
- **Type-string**: `shape:oneGroup`
- **Why non-trivial**: Direct opposite of the current multi-group L/2×2 rules. If the random start has the color scattered, you have to BRIDGE the components with stamps. A 2×2 stamp can only bridge 2 cells at a time (so multiple gaps require multiple stamps).
- **Min stamps**: depends on starting fragmentation
- **Cognitive type**: topological
- **Effort**: ~45 min

### 2.10 Empty cells form one connected region

- **Rule**: The "negative space" (cells without any color) must remain a single 4-connected blob. No isolated empty pockets.
- **Type-string**: `shape:oneGroup` with `target: "empty"`
- **Why non-trivial**: Every solid stamp shrinks/divides the empty region. Players must plan placements so empty cells never get split off. Naturally creates the "fill the board" instinct without forcing complete coverage. Pairs the player's natural impulse with a real puzzle constraint.
- **Min stamps**: depends on starting empty topology
- **Cognitive type**: topological / negative-space
- **Effort**: ~1 hr (uses existing component finder with target="empty"; already supported by `cellGrid.ts`)

---

## 3. Master comparison

| # | Constraint | Min stamps | Cognitive type | Pair-mode? | Multi-color tension | Effort |
|---|---|---|---|---|---|---|
| 1 | Line ≥3 | 2 | shape-local | no | low | 30 min |
| 2 | Large L (≥5) | 2 | shape-local | no | low | 10 min |
| 3 | Plus / 5-cross | 2 | shape-local | no | low | 45 min |
| 4 | Hollow frame | 4+ | shape-local + topology | no | medium | 1 hr |
| 5 | 3×3 block | 3 | shape-local | no | low | 30 min |
| 6 | Edge-perimeter | 1+ | positional | no | high | 30 min |
| 7 | Interior-only | 1+ | positional | no | high | 30 min |
| 8 | No-touch (pair) | n/a | relational | **YES** | **very high** | 45 min |
| 9 | Single component | varies | topological | no | medium | 45 min |
| 10 | Empty one-blob | varies | topological | no | **very high** | 1 hr |

---

## 4. Constraint combos worth trying (sample puzzle templates)

Each set is a level-config: 3 constraints (one per color, or with `no-touch` as the pair). Designed so satisfying any single one accidentally creates pressure on the others.

| Puzzle | Red | Blue | White | Rationale |
|---|---|---|---|---|
| **A — Line + isolated + 2×2** | Line ≥3 | isolated | 2×2 block | Soft tutorial; current shape vocabulary stretched a tiny bit. |
| **B — Frame + no-touch** | Frame (3×3 perimeter) | no-touch with red | 2×2 block | Frame creates a "donut hole" that blue may or may not want to live in. Geometric. |
| **C — Big-L + interior + edge** | Large L (≥5) | Interior only | Edge-only | Three positional constraints intersect at the corners. |
| **D — Plus + single-component + 3×3** | Plus | Single component | 3×3 block | Three different shapes that compete for board real estate. |
| **E — Empty-blob + line + isolated** | Line ≥3 | isolated | (no constraint, just count) | The "negative space must stay connected" rule forces non-greedy stamping. |
| **F — No-touch ABC** | (any shape) | no-touch with red AND white | (any shape) + no-touch with red | Three-way separation. Each color is its own island. |

---

## 5. Recommended implementation order

If we add 3 next, my pick: **#8 (no-touch) + #10 (empty-one-blob) + #1 (line ≥3)**.

Justification:
- **#8 no-touch**: highest puzzle-design leverage; creates real inter-color tension.
- **#10 empty-one-blob**: matches USER's earlier "filling the board feels like winning" instinct; turns the natural fill impulse into a real rule.
- **#1 line ≥3**: simplest of the shape constraints; immediately unlocks ~3 new puzzle templates.

If we add 5, append: **#2 (Large L, just a parameter tweak)** and **#6 OR #7 (a positional constraint)**.

Total to implement all 10: ~6-7 hours of focused work. Each is independent.

---

## 6. Decisions still open

- **Should the no-touch constraint allow diagonal touching, or only orthogonal?** Default: orthogonal (matches our 4-neighbor convention everywhere).
- **Should the empty-one-blob rule require empty cells to EXIST (≥1)?** Trivially-true vacuous case (empty.length === 0 = board fully painted) is interesting — it's the original "fill the board" win. Probably leave both modes open: `target:"empty", minCount: 1` vs `target:"empty"` (no min).
- **Do we want constraint composition?** E.g., "red is large L AND on edge." Could be a future feature (`shape:and` with sub-constraints). Not v1.
- **Soft mode**: a constraint could score partial credit instead of hard fail. Out of scope for now.

---

## 7. Document hygiene

Mark any constraint LOCKED with a dated comment in the checker file once its
behaviour is confirmed by playtest. Anything without such a marker is still
up for renaming, retargeting, or removal.

Cross-reference: `GDD-CONNECT.md` for the high-level pivot framing;
`src/core/constraints/` for the implementations.
