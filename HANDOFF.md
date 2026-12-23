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
| The Claude agent that built the gangs | **Next: the jobs below.** Also crew growth, crew posts and schedules (`src/sim/posts.ts`, `src/game/posts.ts`), schedules and needs for everybody, gangs, clubs, smuggling, politics, Brick and Sparkle, and all sound (`src/audio.ts`, `src/game/acoustics.ts`, `src/game/ambience.ts`, `src/game/hums.ts`) |
| The Claude project (several threads) | A dice or numbers game, gambling house levels, cars that stop bullets, the Tab menu, the map, addresses and offices, banks and safes, computers and hacking, the desktop app, installs on the owner's PC, playtest feedback |
| Gemini (Antigravity, on the owner's PC) | First flickering geometry and textures, then rendering performance, mostly in `src/render/`. It pushes `gemini/` branches and does not merge: the Claude project reviews and merges them |

Only the Claude project installs builds on the owner's PC.

## Next for the gang agent

Schedules are done (0.37.0). The jobs left are below, each its own small version. **(suggested)** order: needs for everybody, then the gang jobs (3 to 5), then the hall and the exclusive deals. If you have already begun a job, finish it first.

A thread in the Claude project has taken three things the owner found broken in 0.34.1, so leave them: whether paying a sergeant for a jailed captain overlaps with bail, a hurt boss getting away (by car) where they now vanish, and the hospital text showing as one hard-to-read line.

 Keep edits to building interiors, gunplay and the Tab menu small, because others are changing them. Since 0.34.0 the Empire cards show what each place makes and sells (`src/sim/tally.ts`), and each sale is noted where it happens. Keep that noting when you move crew work onto shifts.

Delivery drivers are fixed in 0.35.1: while `onRoad(sim, person)`, `posts.ts` and `crew.ts` leave them out, and `src/game/drivers.ts` walks them between the van and each stop. Keep that when you add shifts, and do not draw somebody on a round at their post.

Lines marked **(suggested)** are the Claude project's ideas, not the owner's words. Follow them unless the code gives a good reason not to, and say so if you don't.

### 1. One schedule system for everybody (done in 0.37.0)

See "Schedules" in the README. Every table of hours is in `src/sim/schedule.ts`. Constraints that still apply to the jobs below: store as little as possible, keep people out of sight cheap, let nobody appear or vanish in view (`comeIn` and `goHome` in `src/game/schedule.ts`), stay right when time jumps (`Sim.advance`), and keep `test/balance.test.ts` passing.

### 2. Needs for everybody

**The owner asked for** people to have needs "just like the player has". Use the player's, in `src/sim/needs.ts` and `src/game/needs.ts`: energy, which runs down while awake and comes back with sleep, coffee and food; meals and their boosts; and style, clean clothes and haircuts where they make sense for somebody else. The player has no hunger meter, so don't invent one without asking.

Proposed with the crew schedules: a worker left around the clock still works, but slows down, makes more mistakes and may ask for more pay.

The constraints under job 1 apply here too **(suggested)**.

### 3. A sit-down is a trade

The owner, after testing a sit-down: "Just paying cash to another boss doesn't seem realistic enough. There should be an even exchange or demands from the boss and the player can make there demand and offer with an equal exchange of value between the two sides or one sided, depending on the relationship between the two sides."

Today a deal is one price in cash, sometimes paid to the player. See `terms` and `agree` in `src/sim/rivals.ts`, the table screen in `src/ui/rivals.ts`, and `src/game/sitdown.ts`.

### 4. Gangs are hard to get close to

The owner, after testing the gang members: "These interactions should lean towards being more difficult initially. Rival crew soldiers are naturally aggressive and cautious to strangers." And: "Bosses shouldn't be found standing outside of shops either. To sit down with them, should be requested and go up the chain of command until the boss reaches out to the player for the meet."

Today any of their people can set up a sit-down (`askTalk` in `src/sim/rivals.ts`, rows in `src/ui/rivals.ts`), and a boss stands at a shop from 11 AM to 8 PM (`whereIs` there, placed by `populate` in `src/game/actors.ts`). What people will say about each other is in `src/sim/nemesis.ts`. The murder board and "Go after them" point at where somebody is, so check them when the boss leaves the street.

### 5. Corner crews are a loose, early option

The owner: "Corner crews need a more dynamic approach. They should be revealed through the network of favors and relationships or from running into them in the game world. The player would find out about them from conversation with people in there network."

"Also Corner Crews shouldnt be as efficient and organized as rival crews, so the tasks that players send them on should have a variable rate of failure. Also, corner crews are poorly equipped so they may ask the player for equipment, vehicles and/or weapons to do jobs, and depending on what the player gives them increases the odds they succeed (there odds should be lower by default)."

"Corner Crews are a risky early option for expanding in neighborhoods before the player can establish there own enforcers and soldiers later on."

Today a crew is known once you pass it or deal with it (`seeCrew` in `src/sim/unlocks.ts`, `src/game/discover.ts`), not by word of mouth. The jobs are in `src/sim/rivals.ts`: `orderHit`, which `crewsMorning` settles at a fixed 60%, then `buyTip`, `buyLead`, `calmDown` and `permit`. None of them takes equipment.

### 6. A longshoremen's hall

A dock union that buys in bulk. What the City of Gangsters guide says:

- The hall sells nothing. Somebody has to introduce you before they deal.
- They buy only the best liquor, by the barrel, and pay well.
- It is not always by the water.
- Selling there once while holding its territory is a legacy goal.

**(suggested)** Buy Justle's better goods in bulk, stand it near the pier (`src/world/landings.ts`, `src/sim/smuggling.ts`), and add a legacy goal in `src/sim/story.ts`.

**The owner also asked**, after testing smuggling, for a place where the smuggling contacts can be found, instead of doing business with them outside in random spots. Do it as part of this job. Today the station master and the dockmaster are placed by `src/world/landings.ts`, with rules in `src/sim/smuggling.ts`.

**(suggested)** The river contact is found in the hall, and the rail contact gets a fitting indoor place of their own, if the code suits it. Saved games must keep their contacts.

### 7. Exclusive shop deals

What the guide says:

- You ask a business for an exclusive deal and they accept or not. It runs out after a while and you can ask again.
- A friendly crew member gets it cheaper, so it costs something.
- It calls such a shop a tied house. A luxury hotel as a tied house is a legacy goal, and nine at once is an achievement.

The guide does not say what the deal gets you. **(suggested)** The shop buys your goods only from you, and gangs can't sell there while it lasts. The two hotels already have standing orders (`src/sim/hotels.ts`).

## Changed lately

Read `CHANGELOG.md` from 0.11.0 for the rest. These are the ones that can trip up new work.

- **Addresses (0.22.0).** Every building has one. Text that sends the player somewhere uses `sim.directions(place)`.
- **Offices and firms (0.24.0, 0.25.0).** Office floors are divided into suites, firms rent most of them, and larger firms fill several floors (`src/world/tenants.ts`). A rented office is not for sale, so do not assume a unit is free to use, for a meeting place or a safehouse. A save keeps a building undivided where anything points at a room in it (`src/sim/layout.ts`).
- **Discovery (0.18.0, 0.21.0).** Phone pages and their panels stay hidden until they matter. Gangs, corner crews and sergeants are named only once `knownGang`, `knownCrew` or `knownCop` says so (`src/sim/unlocks.ts`). New pages and panels follow the same rule.
- **Bullets (0.26.0).** Every shot, by anybody, is a `Round` in `src/game/ballistics.ts` that takes time to arrive and drops. Cars stop them and take damage (0.27.0).
- **Sit-downs (0.28.0).** `x.rivals.talk` has a `venue` and a `place` instead of a `lot`. Places come from `src/sim/sitdown.ts` and the table from `src/game/sitdown.ts`. Only shop back rooms and ground floor warehouses are used, never an office.
- **Jailed captains (0.33.0).** `Member.held` is the district whose precinct has somebody; read it with `heldIn`. `loseCase` in `src/sim/precinct.ts` frees a captain, and bail for one is `CREW.bailCaptain` times as much.
- **City rankings (0.30.0).** `ranking(sim, 'money' | 'sales' | 'turf' | 'people')` in `src/sim/ranks.ts` lists the player and the gangs they know of, best first. Gang sales are an estimate made once a day (`takings`), not real trades, and do not touch `gangCash`.
- **People in gangs (0.29.0).** `x.nemesis.files` has a file on everybody in `Outfit.members`: job, strong and weak points, and what the player knows (`src/sim/nemesis.ts`). Show a name, a job or a place of theirs only through `known`, `boardName` and `haunt`. `fell` with `street` set may leave somebody alive.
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
- Runners only sell to shops that are open. `sim.offline` means closed by damage, `isClosed` also means after hours.
- The `shift` hook is about hospital, jail and driving. Work shifts are `onClock` and `working` in `schedule.ts`.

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
