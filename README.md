# Justle Crime Sandbox

A first-person crime sandbox for the browser: a PSX-style city generated from a seed, with a living economy, turf, rivals and production chains you run by hand. Set in a fictional late 1990s with smartphones, drones and AI gear. Solo, keyboard and mouse.

## Run it

```
npm install
npm run dev      # play while you edit
npm run build    # one self-contained file: dist/index.html
npm test         # city generation and economy tests
```

## Where things are

| Path | What it holds |
| --- | --- |
| `src/world/` | City generation. Plain data, deterministic per seed |
| `src/sim/data.ts` | Every tuning number: goods, shops, machines, costs |
| `src/sim/online.ts` | Coin mining, clicks and render contracts: money that needs power and a phone instead of deliveries |
| `src/sim/sim.ts` | The empire: trust, trade, turf, crew, rivals, police, time. No rendering, so it can be tested and simulated |
| `src/game/` | What happens on the street: movement, combat, crowd, traffic, crates, drones |
| `src/render/` | Texture painting, the PSX shader, city and character meshes |
| `src/ui/` | Phone, dialogs, map |
| `src/audio.ts` | All sound, synthesised |

## Interface style

Black and white, on slightly transparent dark panels. Colours are CSS variables at the top of `src/style.css`. State is shown by inverting (white panel, black text), by shape or by pattern, never by hue. Mini games draw into `#minigame`, which is already a panel, and can use `.ui-title`, `.ui-hint`, `.ui-bar`, `.ui-track` and `kbd`.

## Performance rules

- The city shares one material and one texture array, with one mesh per block.
- People, cars, crates and doors are instanced.
- The picture is drawn at 270 lines and scaled up.
- Only people near the player exist as characters. Everyone else lives in the simulation.

## Interiors

Every building can be entered and explored from basement to roof. Nothing is stored or downloaded for this: floors are worked out from the city seed.

- `src/world/interior.ts` plans each building as rectangles (rooms) and openings (doors, archways), in the lot's own `u` (right along the front) and `v` (into the building). Every room must be reachable from the stairs, which `test/interior.test.ts` checks.
- `src/world/city.ts` `skeleton()` fixes the shared core at the back of every building: corridor, stairs, lift, back rooms. Shops leave a passage beside them that leads to it.
- `src/interiors/build.ts` turns one floor into one mesh, a list of solid boxes and a list of people.
- `src/interiors/rooms/*.ts` furnish rooms by kind, using the `Kit` in `src/interiors/kit.ts`. The kit keeps doorways clear and stops things overlapping.
- `src/game/interiors.ts` streams floors. Only the player's floor and its neighbours exist; everything else is a plain solid box.
- A place id is the lot id for the main ground-floor room, plus 1000 for each further unit. Any unit can be owned, furnished and used for production. `lotOf(place)` gives the building.

Limits, enforced by `test/budget.test.ts`: 6,000 triangles, 500 solid boxes and 16 people a floor, and 72 texture tiles in the whole game. Everything shares one material and one texture array. Prefer tinting an existing tile, and `face` over `box` for detail.
