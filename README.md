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
| `src/game/walker.ts` | The player's body on foot: speeds, jumping, crouching, sliding, climbing, and the numbers the camera and hands move by. Testable without a screen |
| `src/render/hands.ts` | First-person hands and their animation. `held.ts` has the shapes they hold |
| `src/render/` | Texture painting, the PSX shader, city and character meshes |
| `src/ui/` | Phone, dialogs, map |
| `src/audio.ts` | All sound, synthesised |

## Interface style

Black and white, on slightly transparent dark panels. Colours are CSS variables at the top of `src/style.css`. The one font, Jersey 10, is embedded (13 KB). Goods are drawn as 16 by 16 grey pictures in `src/ui/icons.ts`, shown in square `.slot` cells. State is shown by inverting (white panel, black text), by shape or by pattern, never by hue. Mini games draw into `#minigame`, which is already a panel with white corner brackets, and can use `.ui-title`, `.ui-hint`, `.ui-bar`, `.ui-track` and `kbd`.

## Performance rules

- The city shares one material and one texture array, with one mesh per block.
- People, cars, crates and doors are instanced.
- The picture is drawn at 270 lines and scaled up.
- Only people near the player exist as characters. Everyone else lives in the simulation.

## People

Everyone is a blend of measured human shapes (sex, age, build, ancestry and a dozen facial features) on one shared mesh, moved by captured human motion. Nothing is downloaded: it all lives in `src/render/peopleData.ts`, which `tools/people` generates.

- `src/render/peopleLooks.ts` decides who somebody is and how they dress, from their number, job and gang. Change outfits here.
- `src/render/peopleBody.ts` turns that into vertices once, when they come into view: body, clothes, hair, hat.
- `src/render/peopleMotion.ts` plays clips, blends them, and adds looking, aiming, phone calls and flinching.
- `src/render/peopleShader.ts` skins the bodies on the graphics card and paints skin, hair and clothes without textures, apart from one 128 pixel face map.
- `src/render/people.ts` picks what each person's body is doing from how they move. The rest of the game only sets position, `mode`, `swing`, `down` and `armed`.

Limits, enforced by `test/people.test.ts`: 3,000 triangles for somebody close, 150,000 for everybody on screen, and 8 draw calls.

## Interiors

Every building can be entered and explored from basement to roof. Nothing is stored or downloaded for this: floors are worked out from the city seed.

- `src/world/interior.ts` plans each building as rectangles (rooms) and openings (doors, archways), in the lot's own `u` (right along the front) and `v` (into the building). Every room must be reachable from the stairs, which `test/interior.test.ts` checks.
- `src/world/city.ts` `skeleton()` fixes the shared core at the back of every building: corridor, stairs, lift, back rooms. Shops leave a passage beside them that leads to it.
- `src/interiors/build.ts` turns one floor into one mesh, a list of solid boxes and a list of people.
- `src/interiors/rooms/*.ts` furnish rooms by kind, using the `Kit` in `src/interiors/kit.ts`. The kit keeps doorways clear and stops things overlapping.
- `src/game/interiors.ts` streams floors. Only the player's floor and its neighbours exist; everything else is a plain solid box.
- A place id is the lot id for the main ground-floor room, plus 1000 for each further unit. Any unit can be owned, furnished and used for production. `lotOf(place)` gives the building.

Limits, enforced by `test/budget.test.ts`: 6,000 triangles, 500 solid boxes and 16 people a floor, and 72 texture tiles in the whole game. Everything shares one material and one texture array. Prefer tinting an existing tile, and `face` over `box` for detail.

## Doors, locks and shop fronts

- `src/render/storefront.ts` draws the wall between a shop and the pavement, by `frontKind` in `src/world/fixtures.ts`: plate glass, pub, roller door, bank, blank wall or house. At most 400 triangles each with its door.
- `src/render/glass.ts` holds every pane in the city in one draw call. Windows of a business that went under are papered over.
- `src/render/doors.ts` swings the doors. Shop doors push open and close themselves. Other people open any door in their way that isn't locked.
- A `Box` marked `clear` is glass: it stops people, not looks or bullets. One marked `gate` is a door that would open for somebody walking up.
- `wayThrough` in `src/world/interior.ts` finds the next doorway between two points on a floor, or to and from the street. Police and raiders use it.
- `lockOn` says which doors have a lock (units, a shop's back room, the front of a shut business) and `src/game/locks.ts` who it applies to. The rules of the lock game are in `src/game/lockpick.ts`, and its picture in `src/ui/lockpick.ts`.

## Cars

- The cars are made from [PSX Style Cars by GGBot](https://ggbot.itch.io/psx-style-cars), released under CC0 1.0: free for any use, no credit needed. `python3 tools/build-cars.py <unpacked pack>` lifts the wheels out, cuts the doors and trunks along their painted seams, paints over brand badges, kitbashes the muscle car, pickup, limousine, off-roader, riot van and ice cream truck, and writes `src/render/carData.ts`. That one file holds 16 vehicles and 36 skins in about 200 kB. The pack itself is not in the repository.
- `src/game/carPhysics.ts` lists the kinds of car and how they drive. Sizes come from the models. Saves store a car's place in `KINDS`, so add new ones at the end. Grip is worked out for each axle, in fixed 1/120 second steps, so handling does not depend on the frame rate. `test/driving.test.ts` runs every kind through the handbrake turn, the power slide and the recovery.
- `src/game/carDoors.ts` swings doors, trunks and tailgates. A car keeps no door state while it is shut up.
- `src/game/traffic.ts` owns every car: traffic, crashes, cars knocked loose, smoke and tyre marks. `src/game/drive.ts` is getting in and out, stealing, the trunk, and the chase camera.
- `src/render/carModels.ts` unpacks the shapes and skins before the first frame, and `src/render/cars.ts` draws them in two calls: one batch for every body, wheel, door, seat and crate, and one for lamps, shadows and smoke. A car is 300 to 1,050 triangles with its wheels, plus about 200 for the cabin while a door is open.
- `src/game/theft.ts` has the rules of the slim jim and hot-wire games, and `src/ui/hotwire.ts` draws them.
