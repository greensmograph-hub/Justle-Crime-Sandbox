# Handoff

Start here if you are an agent or a person picking up work on Justle. `README.md` says how the code is laid out and has a section for each feature. `CHANGELOG.md` says what changed in each version.

## Branches

- The default branch (`claude/project-thread-5ig79p`): the owner's approved version, currently 0.10.1, the merged game.
- `justle-next`: where both sides' tested updates are collected (0.11.0 onward, not yet approved). Base new work on it.
- `justle-merged` and `justle-local-0.9.0`: how 0.10.1 and the earlier 0.9.0 work were put together. Reference only.
- Each agent works on its own branch from `justle-next` and merges back into it after each small, tested update. Never push over another agent's branch, and never force push a shared one.
- Only the owner approves moving the default branch.

## Who has what

| One agent | The other agent |
| --- | --- |
| Crew growth, gangs, clubs, smuggling, politics, Brick and Sparkle, all sound (`src/audio.ts`, `src/game/acoustics.ts`, `src/game/ambience.ts`, `src/game/hums.ts`) | Tab menu charts, banks and safes, computers and hacking, the desktop app, Test tour feedback |

Do not start new features in your areas until the owner's playtest notes on them have come in.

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

Sound, the machines' included, belongs to the agent in the left column since 0.19.0. A new feature may add sounds, by these rules:

- Something that happens somewhere: `g.sfx(name, volume, at)`, with `at` the place it happens (`{ x, z, y }`). Distance, walls, echo and direction are worked out for you, so do not fade it by hand. Leave `at` out only for sounds in the player's own hands or on the screen.
- Something that keeps sounding: an `Emitter` in `src/game/hums.ts` (machines) or `src/game/ambience.ts` (the city).
- README "Sound" has the layout and the limits, and `test/sound.test.ts` holds them.

## Maps and saves

- A city is generated from its seed and the options, and is not stored. Anything that changes generation must leave old seeds and options drawing the same city.
- New games set `options.ring` and `options.banks`. Saves without them keep the older layout.
- Saves from 0.9.0 and from the GitHub version both load. `fillExtras` in `src/sim/features.ts` adds what an old save lacks and moves 0.9.0's job data to `x.posts`.

## Test tour, changelog and versions

- Every new feature gets a check in `src/tour/checks.ts`. The owner's marks and notes are stored by check `id`, so never rename or reuse an id. Checks that came with the merge have ids starting `gh-`.
- Every change adds a line to `CHANGELOG.md` under `## Unreleased`, written for the player. An app update turns that into a version and raises `version` in `package.json` and `desktop/package.json` (middle number for features, last for fixes).

## Checks before handing over

`npx tsc --noEmit`, `npm test`, `npm run build`. Some balance checks fail since 0.15.0 or earlier: in "no route runs away from the rest", bootlegs and brick earn under 0.55 times the median route. The owner has not decided on those, so leave them unless asked.

This repository is public: no saves, keys, built app files or personal details.
