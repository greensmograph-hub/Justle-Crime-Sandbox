# Graffiti Generator Handoff

Design spec, recommended settings, shader notes, and memory budget for bringing the procedural graffiti generator into Justle World (`justle-next`).

- **Interactive prototype:** [`tools/graffiti/index.html`](tools/graffiti/index.html) (standalone, no game code modified yet)
- **Constraint check:** Baked once at load onto a shared `Sheet(2048)` canvas texture (`0 ms/frame` during play, **no new shaders**, no external image/font files, works cleanly with `vite-plugin-singlefile`).
- **Standing rules:** 100% made-up writer handles, crews, and slogans only; no real writers, crews, gangs, or brands; late-1990s city vibe; **no elements of youth** anywhere in words, icons, or characters.

---

## 1. The Look

All lettering and graphics are generated from procedural vector paths (not system fonts for tags, throwies, pieces, or rollers), driven deterministically by `Rng` (`mulberry32` + FNV `hashSeed`, matching `src/core/rng.ts`).

### Five Graffiti Kinds

| Kind | Target Slot | Visual Character |
| --- | --- | --- |
| **Handstyle Tag** | `112×47` (street tags) & over-tags | Custom A–Z / 0–9 single- and multi-stroke skeletons in 3 sub-styles: *Sharp Street*, *Fat-Cap Flare* (wide bloomed spray ends), and *Chisel Nib* (angled width modulation). Flourishes: halos, tilted crowns, sweeping/double-swish underlines, arrowheads, quotes, asterisks, 3-dot clusters. |
| **Throw-Up ("Throwie")** | `384×160` (corners/gates) & `112×47` | Tightly overlapping inflated bubble lobes built from structural letter bars in 3 sub-styles: *Marshmallow Bubble*, *Flame-Tip ("Dirty")* whipped top peaks, and *Slanted Hollow / Dusty Chrome*. Stepped 3D drop shadow, horizontal quick-fill spray streaks, inner counter slits/stars/dots, drips, splashes, and optional flanking character/icon badge. |
| **Full Piece / Wildstyle Burner** | `384×160` (corner blocks) & `256×256` (murals) | Modular multi-layer burner built from tapered & kinked/elbow-bent bars. Combines **5 backdrops × 5 3D extrusion styles × 6 interior fill FX** with wildstyle arrows, under/over connector bridges, floating beveled shards, white top-left bevel shines, glints, corner crew/year stamps (e.g. `KVR 98`), and optional peeking-top or flanking cartoon characters + icon badges. |
| **Stencil** | `128×128` (wall spots) & `112×47` | Sharp cutout motifs + stencil-bridged mottoes (`EYES OPEN`, `CASH ONLY`, `NIGHT SHIFT`, `NO SLEEP`, etc.) with rectangular cardboard-frame overspray mist, uneven aerosol mottling, and optional misaligned 2-color registration shift. |
| **Extension-Pole Roller** | `256×160` / `256×256` (end walls/alleys) | Tall stark matte blockbusters with wide dry-roller nap stipple, pole wobble, optional hastily rolled background slab, bold offset outline, and heavy pooled gravity drips from horizontal bars. |

### Full Piece Layer Matrix (Modular Range)
Each Full Piece picks its layers independently from the wall seed:
- **Backdrops (5):** Aerosol Mist Cloud, Scalloped Bubble Puddle Cloud, Starburst & Splatters, Tilted Checker & Speed Bars, Electric Glow Band.
- **3D Extrusions (5):** Deep Diagonal Block, Striped / Ribbed 3D, Vanishing-Point Perspective 3D, Rim-Glow Step 3D, Cross-Hatched 3D.
- **Interior Fill FX (6):** Smooth Spray Fade, Subway Chrome Horizon Reflection, Marbled Bubbles & Splatters, Candy Diagonal Stripes, Halftone Spray Dots, Electric Cracks & Veins.

### Spray Paint Physics & Wall History
- **Aerosol strokes:** Cached soft radial dab sprites per color, 1D smooth value noise for uneven can pressure, velocity-based thinning, fat-cap end/downstroke flares, fine edge spatter specks, and tapered gravity drips with wet beads.
- **Weathering / Fade:** `destination-out` sun-fade, horizontal brick-mortar course wear, and flaking paint specks so the 3D building wall peeks through.
- **Multi-layer wall history (1–5 layers):** Older faded under-layer → optional municipal roller **buff patch** (mismatched flat gray/beige/taupe translucent roller passes so the old tag ghosts underneath) → hero piece/throw-up/roller/stencil → fresh corner over-tag → optional crew stamp.

### Cached SVG `Path2D` Icons & Cartoon Characters
Instead of an icon font (which would introduce async `FontFace` loading races during synchronous `Sheet.finish()` baking, inconsistent cross-OS glyphs, and larger singlefile base64 overhead), all graphics live in a compiled **`Path2D` cache** (normalized `0..100` viewBox, parsed once on first use):
- **8 Adult Cartoon Characters** (`CHAR_DEFS`, dynamically recolored from the wall's active palette):
  - `writer` (Spray Writer w/ cap, shades & spray can), `respirator` (Masked Bomber), `alleycat` (Alley Cat), `streetdog` (Scrapyard Hound), `pigeon` (Boss Pigeon), `gremlin` (Subway Lurker), `skullboss` (Crowned Skull), `ratking` (Sewer Rat).
  - Placed **peeking over the top** of Full Pieces (nudging letter baseline down ~9% so eyes/face clear the top edge) or **flanking the side** of Pieces and Throw-Ups with matching keyline, 3D shadow, and comic ink lines.
- **12 Street Icons** (`ICON_DEFS`, silhouette + cutout + accent paths):
  - `skull`, `gasmask`, `boombox`, `spraycan`, `crow`, `rat`, `eyeball`, `crown`, `dice`, `padlock`, `cassette`, `bomb`.
  - Shared across Stencils (`destination-out` holes), Piece side-badges (3D + keyline), and Throw-Up stamps.
- **Asset footprint:** `10.3 KB` total SVG path source for all 20 assets; `< 0.1 ms` per cached `Path2D` draw call.

---

## 2. Recommended Settings

### Default Physics & Geometry Parameters
| Parameter | Default | Auto-Vary Range (per wall) | Notes |
| --- | --- | --- | --- |
| `soft` (Soft Edges & Overspray) | `0.65` | fixed or `±0.15` | Controls mist halo radius & spatter count |
| `drips` (Gravity Drips) | `0.55` | fixed | Higher on raw throwies/rollers, lower on stencils |
| `pressure` (Flares & Uneven Pressure) | `0.70` | fixed | Drives can pressure noise, quick-fill streaks & flare blooms |
| `fade` (Weathering & Fade) | `0.30` | `0.15–0.50` by district age | Under-layers automatically add `+0.45` fade |
| `kern` (Kerning / Overlap) | `0.00` | `±0.14` + per-pair jitter | Base overlap: `0.74` throw-ups, `0.74–0.80` pieces, `0.84` handstyles, `0.98` rollers; narrow letters (`I`, `1`, `!`) auto-tuck tighter |
| `skew` (Slant Angle) | `-10°` | `-35°` to `+35°` (`±20°` swing) | Drop-shadow / 3D X direction flips automatically when skew > `+8°` |
| `bounce` (Arch, Wave & Swing) | `0.55` | `±0.28` | Picks among 7 baseline curves: `arch`, `sag`, `wave`, `rampUp`, `rampDown`, `alternate`, `flat` |
| `flourish` (Arrows, Crowns, Shards) | `0.70` | `±0.25` | Controls arrows, bridges, shards, crowns, double-underlines, quotes, glints, crew stamps |
| `layers` (Wall History) | `1–2` for `112×47` tags; `2–4` for `384×160` pieces; `2–3` for rollers | seeded | Keeps tiny tags readable while letting corner walls look heavily bombed |
| `buffMode` | `auto` (`55%` when `layers >= 3`) | seeded | Uses 6 muted municipal roller tones (`#8f8c84`, `#a49b8d`, `#7b7d7c`, `#968477`, `#b8b1a3`, `#74787c`) |
| `graphicMode` | `auto` (`~55%` char / `~20%` icon on `>= 180px` pieces & throwies; `100%` on stencils) | seeded | Skipped on `112×47` tags so small cells stay legible |

### Six Curated Palettes
1. **Sunset Heat** (`#ffdf42 → #ff6a1f → #d91644`, purple 3D `#44116b`, electric mint keyline `#4cf5b6`)
2. **Neon Candy** (`#ff5277 → #ff9e7d → #ffe0d4`, deep teal 3D `#16594f`, cyan keyline `#38d9ff`)
3. **Acid Slime** (`#e4ff47 → #7cf032 → #29b84c`, forest 3D `#133d1f`, yellow keyline `#ffee44`)
4. **Chrome Street** (`#f4f7fb → #bfc8d4 → #7a8494`, charcoal 3D `#1e222b`, red keyline `#ff3636`)
5. **Electric Night** (`#63f2ff → #5685ff → #a94cff`, indigo 3D `#1d1054`, yellow keyline `#ffe94d`)
6. **Rust & Bone** (`#ffd24c → #e08224 → #fff0c2`, rust 3D `#5e2314`, red-orange keyline `#ff5238`)

### Seeding & Determinism Rules
- Derive every wall seed from `(city.seed * 2654435761) ^ (wallIndex * 374761393) ^ hashSeed(kind)`.
- Use **independent sub-RNGs per layer** (`rMeta`, `rOld1`, `rOld2`, `rBuff`, `rHero`, `rGfx`, `rOver1`, `rOver2`) and select hero word, palette, character, and icon up front from `rMeta` / `rGfx` before any resolution-dependent stroke calls. This keeps the exact same city wall identical regardless of target cell size.

---

## 3. PSX Shader Compatibility (`src/render/signkit.ts`)

`sheetMaterial()` in `src/render/signkit.ts` uses `THREE.NearestFilter` and hard alpha cutout:
```glsl
vec4 t = texture(uMap, vUv);
if (t.a < 0.5) discard;
```

Without a post-pass, smooth translucent spray edges get clipped into harsh solid blobs at `alpha = 0.5`. To keep soft aerosol mist, flares, overspray, and brick weathering intact with **zero shader changes**:

1. **Bake-time Aerosol Alpha-Dither Pass (`applyPsxAlphaCutout`):** After painting each cell on its 2D canvas, walk its RGBA buffer once and quantize semi-transparent edge pixels (`0 < a < 255`) using a seeded stochastic threshold:
   ```ts
   const p = a / 255;
   d[i + 3] = (p > 0.78 || (p > 0.05 && rng.next() < Math.pow(p, 1.15))) ? 255 : 0;
   ```
   Core strokes stay 100% solid (`a = 255`), while spray mist halos, flares, and weathered mortar edges turn into authentic micro-droplets that let the 3D brick/concrete wall show right through under `NearestFilter` + `t.a < 0.5`.
2. **Minimum Stroke Width on `112×47` Street Tags:** Clamp `drawHandstyle` base radius to `Math.max(2.1, ...)` so thin handstyle strokes stay solid at `112×47` after alpha cutout.
3. **Reuse Scratch Canvases:** Keep two module-scoped scratch canvases (`_scratchA`, `_scratchB`) during load-time baking to avoid allocating hundreds of temporary canvases and GC pauses.

---

## 4. Memory & Load-Time Budget

Measured directly using the exact `Sheet(2048)` shelf-packer from `src/render/signkit.ts` (`PAD = 2`, sorted tallest-first, height rounded up to multiple of 4):

### Option A — Full Dedicated Graffiti Sheet (52 unique cells, recommended)
| Cell Type | Dimensions | Count | Usage in Game |
| --- | --- | --- | --- |
| Street Tags (handstyles & mini throwies) | `112×47` | 24 | `src/render/adverts.ts` (`scrawls`) |
| Corner Pieces & Throw-Ups (with chars/icons) | `384×160` | 12 | `src/render/blockScene.ts` (`TAGS` / roll-down gates / party corners) |
| Street Stencils (icons & characters) | `128×128` | 10 | Alley / utility / storefront wall spots |
| Rollers & End-Wall Burners | `256×160` | 6 | Industrial & projects end walls / alleys |

- **Packed Sheet Dimensions:** `2048 × 760` (`81.8%` packing efficiency)
- **Raw Canvas / Upload RGBA:** `5.94 MB` (`2048 * 760 * 4` bytes)
- **GPU VRAM (with mipmaps, ×1.333):** **`7.92 MB`** (1 texture, 1 draw call per mesh)
- **One-Time Load Bake:** **`~1.26 s`** total in Chrome (`~24 ms` avg/cell; `0 ms/frame` during play)
- **JS Bundle Addition:** ~`28 KB` unminified (~`10.3 KB` cached `Path2D` definitions + ~`18 KB` generator/physics)

### Option B — Lightweight Drop-In Budget (32 cells, lower VRAM / faster load)
- 16 Street Tags (`112×47`) + 8 Corner Pieces (`384×160`) + 4 Stencils (`128×128`) + 4 Rollers (`256×160`)
- **Packed Sheet Dimensions:** `2048 × 440` (`~78%` packing efficiency)
- **Raw RGBA:** `3.44 MB`
- **GPU VRAM (with mipmaps):** **`4.58 MB`**
- **One-Time Load Bake:** **`~0.75 s`**

> **Tip for load-time budget:** If `~1.26 s` feels noticeable on low-end CPUs, either use Option B (`~0.75 s`), drop `layers` from 3 to 2 on secondary cells, or replace `sprayStroke` dab step `Math.max(1.8, radius * 0.52)` with `Math.max(2.2, radius * 0.65)` (cuts bake time by ~25% with virtually identical output at PSX `384×160` / `112×47`).

---

## 5. Integration Map for `justle-next`

1. **Extract `src/render/graffiti.ts`** from the engine in `tools/graffiti/index.html`:
   - Replace the inline `Rng`/`hashSeed` copy with imports from `../core/rng`.
   - Export `paintGraffiti(g: Pen, w: number, h: number, opts: GraffitiOpts): void` (runs generator + `applyPsxAlphaCutout` directly on the cell buffer).
   - Export `GRAFFITI_WORDS`, `GRAFFITI_STENCILS`, `GRAFFITI_CREWS` (all vetted adult-only, fictional names).
2. **`src/render/adverts.ts` (`paintTag`, `112×47`):**
   - Swap `paintTag()` to call `paintGraffiti(g, w, h, { kind: r.chance(0.33) ? 'throwup' : 'handstyle', seed, layers: r.chance(0.25) ? 2 : 1, word: tags[s.tag] })`.
   - Zero change to `AdvertView`'s existing `Sheet` or `Panels` mesh!
3. **`src/render/blockScene.ts` (`TAGS` / `paintTag`, `384×160`):**
   - Replace the 8 hardcoded `TAGS` (note: remove `'ZEPHYR'`, which is a real writer name) with 10–12 seeded `384×160` cells mixing `piece`, `throwup`, and `roller` via `paintGraffiti()` seeded from `city.seed` (pass `city.seed` into `BlockSceneView` constructor so every city gets its own pieces!).
   - Zero change to `BlockSceneView.sheet`, `sheetMaterial`, or `Panels` placement.
4. **`src/render/district.ts` (`mural`):**
   - Keep `mural()` for crisp geometric neighborhood murals, or add optional `Panels` quads on industrial/projects end walls pointing at the `256×160` roller / `256×256` burner cells from the shared graffiti sheet.
5. **Cleanup after integration:**
   - Keep `tools/graffiti/index.html` as a dev/tuning playground (like `tools/people/` and `tools/hands/`), and verify `npm run build` + `npx vitest run` stay green.

---

## 6. How it went into the game

The engine is `src/render/graffitiEngine.ts`, taken from the lab as it is, and `src/render/graffiti.ts` calls it. Where the game differs from the plan above:

- Street tags are cells of 160×67 (stencils 128×128), sprayed at 320 wide with a tighter cap and brought down. At 112×47 the strokes turned to lumps and specks in the game.
- Every small wall has its own work, about 70 in a city and 40 more on the footways of bridges.
- The hills and sun mural stays on half of the painted end walls of the projects. The other half carry a piece low down and a rolled name high up.
- Names swapped: SOVK, TREN, SKOL, KAVO, GANT and the crew NKD (brands or bad meanings), in the lab too.

To tie tags to gang turf later, pass `word` and `palette` to `spray()`.
