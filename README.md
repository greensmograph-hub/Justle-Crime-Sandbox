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
| `src/sim/sim.ts` | The empire: trust, trade, turf, crew, rivals, police, time. No rendering, so it can be tested and simulated |
| `src/game/` | What happens on the street: movement, combat, crowd, traffic, crates, drones |
| `src/render/` | Texture painting, the PSX shader, city and character meshes |
| `src/ui/` | Phone, dialogs, map |
| `src/audio.ts` | All sound, synthesised |

## Performance rules

- The city shares one material and one texture array, with one mesh per block.
- People, cars, crates and doors are instanced.
- The picture is drawn at 270 lines and scaled up.
- Only people near the player exist as characters. Everyone else lives in the simulation.
