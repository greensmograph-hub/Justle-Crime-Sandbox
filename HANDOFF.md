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

Four jobs, each its own small version, in this order. Keep edits to building interiors, gunplay and the Tab menu small, because others are changing them. Since 0.34.0 the Empire cards show what each place makes and sells (`src/sim/tally.ts`), and each sale is noted where it happens. Keep that noting when you move crew work onto shifts.

Delivery drivers are fixed in 0.35.1: while `onRoad(sim, person)`, `posts.ts` and `crew.ts` leave them out, and `src/game/drivers.ts` walks them between the van and each stop. Keep that when you add shifts, and do not draw somebody on a round at their post.

Lines marked **(suggested)** are the Claude project's ideas, not the owner's words. Follow them unless the code gives a good reason not to, and say so if you don't.

### 1. One schedule system for everybody

**The owner asked for** one standard system of schedules that every person in the city uses: crew, shopkeepers, office staff, gang members, guards, police and passers-by. It started with their question whether workers have schedules, because assigned crew work endlessly.

The crew part, which the Claude project proposed and the owner took up:

- Each worker is set to days, nights or around the clock. Two people can split a day, so a big operation needs more crew.
- They arrive, work, take a smoke or meal break, then walk out and go home when the shift ends.
- Nights meet fewer witnesses but have fewer open shops to sell to. A place with nobody on shift is easier to rob.
- New hires start on days. Crew in a saved game stay around the clock until the player changes them, so income does not suddenly drop.

Constraints **(suggested)**:

- Only people with names or jobs need anything stored. A passer-by's day can be worked out from the seed and the hour, so saves and frame rate do not suffer.
- People out of sight are simulated cheaply. Nobody appears or vanishes in view (`unseen` in `src/game/posts.ts` already does this for crew).
- Every place that needs staff still works when somebody goes home.
- It stays right when time jumps, as after sleep or jail (`Sim.advance`).
- The balance tests cover what crew on shifts earn (`test/balance.test.ts`, routes in `test/players.ts`).

What keeps hours today, to bring into the one system:

| Who or what | Today | Where |
| --- | --- | --- |
| Crew | Work every hour for a daily wage. Machines run by themselves | `hourly`, `runRoute`, `tend`, `wage` in `src/sim/sim.ts` |
| Shops | Open and shut by kind, and the shopkeeper is there while open | `HOURS`, `openAt` in `src/sim/burglary.ts`; `isClosed` in `src/sim/sim.ts` |
| Office firms | Doors open 9 to 5. The hour does not move the people inside | `officeHours` in `src/game/locks.ts`, `src/world/tenants.ts`, `src/interiors/build.ts` |
| Gang members | At their shop by day, in the safehouse otherwise | `whereIs` in `src/sim/rivals.ts` |
| Police sergeants | On their corner from 7 AM to 11 PM | `src/sim/precinct.ts`, `src/game/politics.ts` |
| Passers-by | Fewer at night | `populate` in `src/game/actors.ts` |
| Traffic and muggers | No hours | `src/game/traffic.ts`, `src/sim/mugger.ts` |

People are only drawn near the player (`populate`, and the floors in `src/game/interiors.ts`). Everybody else is numbers in the simulation. A feature can already take over a crew member's hour with the `shift` hook (`onShift` in `src/sim/features.ts`); that name is about hospital, jail and driving, not work shifts.

### 2. Needs for everybody

**The owner asked for** people to have needs "just like the player has". Use the player's, in `src/sim/needs.ts` and `src/game/needs.ts`: energy, which runs down while awake and comes back with sleep, coffee and food; meals and their boosts; and style, clean clothes and haircuts where they make sense for somebody else. The player has no hunger meter, so don't invent one without asking.

Proposed with the crew schedules: a worker left around the clock still works, but slows down, makes more mistakes and may ask for more pay.

The constraints under job 1 apply here too **(suggested)**.

### 3. A longshoremen's hall

A dock union that buys in bulk. What the City of Gangsters guide says:

- The hall sells nothing. Somebody has to introduce you before they deal.
- They buy only the best liquor, by the barrel, and pay well.
- It is not always by the water.
- Selling there once while holding its territory is a legacy goal.

**(suggested)** Buy Justle's better goods in bulk, stand it near the pier (`src/world/landings.ts`, `src/sim/smuggling.ts`), and add a legacy goal in `src/sim/story.ts`.

**The owner also asked**, after testing smuggling, for a place where the smuggling contacts can be found, instead of doing business with them outside in random spots. Do it as part of this job. Today the station master and the dockmaster are placed by `src/world/landings.ts`, with rules in `src/sim/smuggling.ts`.

**(suggested)** The river contact is found in the hall, and the rail contact gets a fitting indoor place of their own, if the code suits it. Saved games must keep their contacts.

### 4. Exclusive shop deals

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
