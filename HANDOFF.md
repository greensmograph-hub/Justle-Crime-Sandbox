# Handoff

Start here if you are an agent or a person picking up work on Justle. `README.md` says how the code is laid out and has a section for each feature. `CHANGELOG.md` says what changed in each version.

## Branches

- The default branch (`claude/project-thread-5ig79p`): the owner's approved version, currently 0.10.1. Only the owner approves moving it.
- `justle-next`: where all tested updates are collected (0.11.0 onward, not yet approved). Base new work on it.
- `justle-merged` and `justle-local-0.9.0`: how 0.10.1 and the earlier 0.9.0 work were put together. Reference only.
- Pull `justle-next` before you start and again before you merge. Work on your own branch and merge back after each small, tested change. Gemini is the exception: see below. Never push over another agent's branch, and never force push a shared one.

## Who has what

| Who | What |
| --- | --- |
| The Claude agent that built the gangs | **Next: the four jobs below.** Also crew growth, gangs, clubs, smuggling, politics, Brick and Sparkle, and all sound (`src/audio.ts`, `src/game/acoustics.ts`, `src/game/ambience.ts`, `src/game/hums.ts`) |
| The Claude project (several threads) | A dice or numbers game, gambling house levels, cars that stop bullets, the Tab menu, the map, addresses and offices, banks and safes, computers and hacking, the desktop app, installs on the owner's PC, playtest feedback |
| Gemini (Antigravity, on the owner's PC) | First flickering geometry and textures, then rendering performance, mostly in `src/render/`. It pushes `gemini/` branches and does not merge: the Claude project reviews and merges them |
| Nobody yet | A longshoremen's hall (a dock union that buys in bulk), exclusive supply deals with shops |

Only the Claude project installs builds on the owner's PC.

## Next for the gang agent

Each is its own version. Keep edits to building interiors, gunplay and the Tab menu small, because others are changing them.

1. **Gang sit-downs at a table.** The player and the gang leader meet at a table with chairs, in a warehouse or backroom, or sometimes in a park or plaza. Pick the place at random. Never use a curb in front of a shop front or a building entrance. Today `askTalk` in `src/sim/rivals.ts` picks a shop and the talk happens outside it, placed by `src/game/rivals.ts`.
2. **Rival crew members, like the Nemesis system in Shadow of Mordor.** Each rival crew has named members the player can target. A murder board shows who is in each crew, and details fill in as the player learns more. People and crews stay hidden until discovered, as on the Rivals page now. `Outfit.members` in `src/sim/rivals.ts` and `src/ui/rivals.ts` are the places to start. Suggested, not yet confirmed by the owner: make the board a real corkboard hung in the player's home.
3. **City rankings.** How the player's money and sales compare with each gang's, after City of Gangsters. `worth` in `src/sim/story.ts` and `gangCash` are a starting point.
4. **Freeing a jailed captain.** Pay a friendly police sergeant to lose the case. Sergeant deals are in `src/sim/precinct.ts`, jail and bail in `src/sim/crew.ts`.

## Changed lately

Read `CHANGELOG.md` from 0.11.0 for the rest. These are the ones that can trip up new work.

- **Addresses (0.22.0).** Every building has one. Text that sends the player somewhere uses `sim.directions(place)`.
- **Offices and firms (0.24.0, 0.25.0).** Office floors are divided into suites, firms rent most of them, and larger firms fill several floors (`src/world/tenants.ts`). A rented office is not for sale, so do not assume a unit is free to use, for a meeting place or a safehouse. A save keeps a building undivided where anything points at a room in it (`src/sim/layout.ts`).
- **Discovery (0.18.0, 0.21.0).** Phone pages and their panels stay hidden until they matter. Gangs, corner crews and sergeants are named only once `knownGang`, `knownCrew` or `knownCop` says so (`src/sim/unlocks.ts`). New pages and panels follow the same rule.
- **Bullets (0.26.0).** Every shot, by anybody, is a `Round` in `src/game/ballistics.ts` that takes time to arrive and drops. Cars stop them and take damage (0.27.0).
- **Loose things (0.22.1).** Anything set down in a room goes on the drawn surface through `src/game/surfaces.ts`, never on a collision box. `test/placement.test.ts` checks it.

## What the merge kept

| Area | What the game has now |
| --- | --- |
| From the 0.9.0 work | City maps (`options.map`), ringed hills (`options.ring`), banks and check cashers (`options.banks`), main menu, Test tour, jobs for crew and walking workers, physical cash, house security, opening hours, computers and hacking, risks and power |
| From GitHub | Crew levels, jail and captains; schemes; four rival gangs and corner crews; clubs; delivery routes and vans; smuggling; upgrades and side goods; trust, favors, jobs and hotels; politics and laws; Brick and Sparkle; weapons; city types, backgrounds, legacy goals and trophies; shop sizes, upstairs suites and warehouse halls |

Things that are easy to trip over:

- There are two "crew" modules. `crew.ts` (state in `x.crew`) is who crew are: levels, health, jail, captains. `posts.ts` (state in `x.posts`) is the jobs they are given. In the street, `posts.ts` draws operators, runners and managers walking their rounds, and `crew.ts` seats only the others.
- `data.ts` calls the job assignment numbers `ASSIGN`.
- Brick's kneader and kiln carry the fire risk, Sparkle's trap and dome the defects risk.
- Crew keep trading outside a shop's opening hours. `sim.offline` means closed by damage, `isClosed` also means after hours.

## Production chains

Anything that produces follows one framework: it is an object placed in a space the player controls, it has value, some cost something to run (supplies, ink, power), and each has a random risk with equipment that protects against it. A new machine needs an entry in `HAZARDS` (`src/sim/risks.ts`), odds in `RISK` (`src/sim/data.ts`) and a `draw` if it is big. "Backroom" is the word for a production space that is not a shop front.

## Power

`FURN[kind].draw` against what the place supplies: `POWER` in `src/sim/data.ts`, by kind of unit or shop. `Sim.place` refuses what does not fit, and saves that already held more keep it (`x.risks.allow`). See `src/sim/power.ts`.

## Sound

Sound, the machines' included, belongs to the gang agent since 0.20.0. A new feature may add sounds, by these rules:

- Something that happens somewhere: `g.sfx(name, volume, at)`, with `at` the place it happens (`{ x, z, y }`). Distance, walls, echo and direction are worked out for you, so do not fade it by hand. Leave `at` out only for sounds in the player's own hands or on the screen.
- Something that keeps sounding: an `Emitter` in `src/game/hums.ts` (machines) or `src/game/ambience.ts` (the city).
- README "Sound" has the layout and the limits, and `test/sound.test.ts` holds them.

## Maps and saves

- A city is generated from its seed and the options, and is not stored. Anything that changes generation must leave old seeds and options drawing the same city.
- New games set `options.ring` and `options.banks`. Saves without them keep the older layout.
- Saves from 0.9.0 and from the GitHub version both load. `fillExtras` in `src/sim/features.ts` adds what an old save lacks and moves 0.9.0's job data to `x.posts`.

## Test tour, changelog and versions

- Every new feature gets a check in `src/tour/checks.ts`. The owner's marks and notes are stored by check `id`, so never rename or reuse an id. Checks that came with the merge have ids starting `gh-`.
- Every change adds a line to `CHANGELOG.md` under `## Unreleased`, written for the player. Make one small version per change: when you merge, turn `Unreleased` into the next free number on `justle-next` and raise `version` in `package.json` and `desktop/package.json` (middle number for features, last for fixes). Choose the number at merge time, because others merge too.

## Checks before handing over

`npx tsc --noEmit`, `npm test`, `npm run build`. Some balance checks fail since 0.15.0 or earlier: in "no route runs away from the rest", bootlegs and brick earn under 0.55 times the median route. The owner has not decided on those, so leave them unless asked.

This repository is public: no saves, keys, built app files or personal details.
