# Handoff

Start here if you are an agent or a person picking up work on Justle. `README.md` says how the code is laid out and has a section for each feature. `CHANGELOG.md` says what changed in each version.

## Branches

- The default branch (`claude/project-thread-5ig79p`): the owner's approved version, currently 0.10.1. Only the owner approves moving it.
- `justle-next`: where all tested updates are collected (0.11.0 onward, not yet approved). Base new work on it.
- `justle-merged` and `justle-local-0.9.0`: how 0.10.1 and the earlier 0.9.0 work were put together. Reference only.
- Pull `justle-next` before you start and again before you merge. Work on your own branch, in small tested changes. Never push over another agent's branch, and never force push a shared one.
- The Claude project merges its own threads' work. The gang agent and Gemini do not merge on their own: the gang agent merges a branch only when the owner says so, and Gemini's are reviewed (see below).

## Known failing

Since weed was slowed to 3 days, most checks in `test/balance.test.ts` fail: every route reaches day 30 with about half the money it had. The owner has not yet chosen whether to keep that pace, so the targets are unchanged.

## Who has what

The owner split the new design (production chains, street selling, cars, new areas) between two Claude agents.

| Who | What |
| --- | --- |
| The Claude agent that built the gangs ("the gang agent") | **Next: the jobs below.** Corners, crews that grow, working on cars and drag racing are done; then the Exporter and wanted cars; the countryside and the airport. Also still its own: crew posts and schedules (`src/sim/posts.ts`, `src/game/posts.ts`), schedules and needs for everybody, gangs, clubs, smuggling, politics, and all sound (`src/audio.ts`, `src/game/acoustics.ts`, `src/game/ambience.ts`, `src/game/hums.ts`) |
| The Claude project (several threads) | **The economy:** slower, riskier production starting with weed (done: `src/sim/grow.ts`), then the other production chains including Brick and Sparkle, their supply contacts and cartels, the Flash system, legal businesses. Also gambling, the Tab menu, the map screen, addresses and offices, banks, computers and hacking, the desktop app, installs on the owner's PC, playtest feedback |
| Gemini (Antigravity, on the owner's PC) | Flickering geometry and textures, then rendering performance, mostly in `src/render/`. It pushes `gemini/` branches and does not merge: the Claude project reviews and merges them |

Only the Claude project installs builds on the owner's PC.

## The owner's standing rules

- **No elements of youth in the game.** Every customer, worker, seller and storyline involves adults only. No schools, students, parents-and-children stories or places meant for children. Existing flavor lines that mention grown people's families or a college hoodie may stay.
- **Use the roles the game already has** (operators, runners, drivers) before inventing a new one.
- **Tab pages and panels stay hidden until they matter** to the player (crew vehicles once one is owned, rival gangs once discovered, and so on).
- **Small steps** that can each be tested on their own. One step, then the owner tries it.
- **Your branches merge only when the owner says so.**
- Keep the game true to its late-1990s setting.

## After the war for the city: the endings

The war for the city is built (README "The war for the city"; rebuilt for 0.79.0 around `bosses.ts` and `ways.ts`). **The endings now belong to the gang agent**, by the owner's job sheet for 0.75.0: leaving the country, handing the game to a crew member, and federal prison, each on its own branch and pull request into `justle-next`, merged only when the owner says so. They share `src/sim/endings.ts`:

- **Ways out.** Register one with `addWay` (in a feature's `ready`). The phone lists them while `endingsOpen(sim)`: the four days after the war (`windowOpen` in `src/sim/war.ts`), or whenever another endgame calls `openEndings(sim, why, hours)`. A way may give `choices(sim)` to pick from. Nothing in the endings depends on the war or on weed.
- **Handing over** is built (README "Handing over"). `src/sim/standin.ts` picks who in the crew can stand in for the player and how well they would do; use it again wherever somebody has to look after things.
- **The run's record.** `recordRun(sim, { way, title, text, took })` is what the final screen gets. `endRun` ends the game. `passOn` keeps the old boss's record and the game goes on (`pastBosses`).
- **The final screen.** The shared one, `finaleView` in `src/ui/finale.ts`, with `showRunEnd` for a game that has ended. Its figures are `runRecord` in `src/sim/record.ts`: add rows there.
- **The way back.** Call the game's `hooks.keepCopy?.()` before the last step: the final screen then offers to go back to it.
- **Federal prison is built** (README "Federal prison"). `serve` in `src/sim/prison.ts` jumps the calendar. A new feature with hour timers or work under way should be cleared there.
- **Testing.** The "After the war" scenario on the test tour starts just after it (`afterTheWar` in `src/tour/afterwar.ts`). Add each ending's task to it, and its tests to `test/endings.test.ts`.

The Claude project is building Grow House in three lengths and the story of War For The City (it is editing `src/sim/war.ts` and the feds code, so keep changes there small).

## Next for the gang agent

Your earlier list (schedules, needs, sit-downs, the way up to a boss, corner crews, the longshoremen's hall, exclusive deals) is done. These three jobs replace it, **in this order**. In each, "Decided" is what the owner asked for or agreed to. **(Suggested)** is the Claude project's idea, not the owner's: follow it unless the code gives a good reason not to, and say so if you don't.

### 1. Corners, and crews that grow

**Decided**

- Selling on corners the player holds is called **Corners** (say "corner", not "block"). Weed, vapes and Brick share the one system, and each product has its own results and changes the area in its own way.
- Crowds: weed, laid-back working class people. Vapes, hipsters and techies. Brick, rough outcasts and the poor. Sparkle belongs to the hip nightlife crowd.
- Gangs change their corners too.
- The player can empower a corner crew until it grows into a gang holding a small territory. It is a way to play without managing a crew of enforcers.
- Hustle crews grow the same way.
- Crews can turn on the player.
- A strong hustle crew can attempt big feats (a bank, a zero day), and a gang the player raised can fight a war for the city. The player can trigger either one directly or through a crew they advise. These endgames belong to the Claude project (see "Where the two halves meet").

**(Suggested)**

| | Weed | Vapes | Brick |
| --- | --- | --- | --- |
| The corner becomes | Relaxed | Trendy | Rough |
| Money | Steady regulars, lower prices | Rises and falls with the brand | The most and the fastest |
| Shops | Corner stores and diners earn more | Electronics, record and streetwear shops earn more | All earn less, and buildings empty |
| Trouble | Complaints about smell and crowds | Rents climb, neighbors resent it, the news notices | Break-ins, fights, police sweeps |
| Long game | Easy to keep for years | A hot corner lifts its neighbors, but trends fade | Rents drop, so property gets cheap |

- Sparkle is sold in clubs, not on corners.
- Two products on one corner earn more but their effects clash (Brick drives off the vape crowd). A corner heals slowly with a softer product or money put into its shops. A corner treated well warns the player about police; a ruined one doesn't. It should be visible: more people out, new posters or boarded windows.
- Brick corners: a seller and a lookout on each. Risks: rival gangs push onto good corners, police sweeps (lookouts, rotating corners), sellers who skim or talk (loyalty, a paid lawyer).
- Street crew growth: **corner crew** (a few people, one corner; the player tips them, lends gear, sends small jobs), **known crew** (two or three corners, a hangout, name and colors), **small gang** (a boss, a few blocks, a shop or two, a seat at sit-downs). Guns make them feared, product makes them rich, advice makes them last. The player gets a cut, a steady buyer and muscle on call, with no payroll and less heat. Influence, not control.
- Hustle crew growth is in reach, not territory: **hustle crew**, **known outfit** (workspace, name, specialty), **syndicate** (a front business, clients across the city). Computers make hackers, printers and ID gear make forgers, phones and clicks make hype sellers.
- Turning. Causes: too big a cut, broken promises, no help when it mattered, arming a rival, a better offer. Signs: late payments, a boss who stops answering, numbers that don't add up, a rival who knows too much. Outcomes: they stop paying, join another gang, attack, or give the player to the law. Answers: lower the cut, sit down, back a new boss, cut off supply, go to war. Crews treated well may show up when the player is losing.

**State.** Corners are finished (README "Corners"): one or two products, what the corner turns into and how it looks, police sweeps and lookouts, gangs pushing in, sellers who skim, the gangs' own corners, and a "Two corners" scenario on the test tour. Crews are finished too (README "Crews that grow"): street crews from one corner to a small gang, hustle crews from a few clients to a syndicate, help that shapes them, crews that turn and the answers to that, and a "From one corner" scenario. Left out: a paid lawyer for sellers who talk, a known crew owning shops (they use the pool hall), and a syndicate's front business. For the Claude project: the endings can read `crewRecords(sim)` in `src/sim/rise.ts`, which has each backed crew's stage, loyalty, standing, shape and trade. `src/sim/war.ts` starts the war for the city; nothing starts a big hack. For the Claude project: corners sell the items `weed` (then `shake`), `vapes` and `chip` from the racks and take prices from `ITEMS`. If Brick from the cartel comes as another item, change `Good` and the `chip` row of `SELL` in `src/sim/corners.ts`, or say so here. Guards are graded by experience and gear (`sim/grade.ts`).

### 2. Cars

**Decided**

- Fuller car customization, plus simplified customization and repair **mini-games** ("the kitchen sink").
- **Motorcycles** are customized and tuned like cars.
- A **drag racing** mini-game. It need not happen on the live city map: it can use the game's car models in its own window.
- Gangs race with their own cars, and may ask an independent player (one not rivaling the crews) to drive for them.
- Fancy cars draw a criminal element, as flashy clothes and jewelry do.
- **The Exporter** is the contact for cars.

**(Suggested)**

- Customizing. Look: paint, rims, tint, body kits, neon, plates. Sound: a system heard before the car is seen. Performance: engine, tires, brakes, suspension. Working parts: hidden compartments, armor, run-flat tires, police scanner. Stripped parts can go on the player's own cars, and custom work for customers is legal money.
- Mini-games, each short, which a skilled worker can do instead: spray paint (even sweeps, no drips), hammer out dents (rhythm), change a wheel (nuts in a star pattern), tune the engine (stop the dial at the smooth spot), find the tracker (against a timer), strip the car (right order).
- Racing (in, see below). About 15 seconds: hold the revs, launch on the light, time the shifts, one boost. Parts matter but bad shifting still loses. Side-on along a dark strip with a rev gauge. The meet moves around and happens in the city, with side bets; stakes are cash, the loser's car or respect. The player can run the book. Risks: police raid, sore losers, sabotage, fixed races. Motorcycles race in their own class.
- Driving for a gang (in, see below): they supply the car, carry the bet and pay a share. Winning builds trust, losing or wrecking leaves a debt, driving for one gang too often marks the player as theirs, and a rival may pay for a thrown race.
- Wanted cars and the Exporter. Every few days a list (model, color, condition). Bring one in without a chase or a dent, then strip it, give it a new identity (about 2 days) or ship it out. The Exporter is calm and exact, keeps a spotless lot and cuts the price for one scratch. Stripping two cars a day nets about $400; a perfect listed car $1,500 or more. Risks: trackers, hot cars noticed the longer they are driven, police bait cars, a gang boss's car, carjackers.

**Already in: working on your own car** (README "Working on your own car"). Paint, finish, stripes, rims, tint, neon, engine, tires, brakes, suspension, sound system, hidden compartment, armor, run-flat tires, police scanner, and the spray, tuning, dents and wheel mini-games, for cars and motorcycles the player bought. An arrest beside the car now searches its trunk (`searchCar` in `src/game/gear.ts`). Flash can read `carShow` in `src/sim/tune.ts`. Still to do from this list: body kits and custom plates.

**Already in: drag racing and driving for a gang** (README "Drag racing"). The race, the meet, stakes, driving for gangs and crews, the four kinds of trouble and the book. Nobody races on the live streets. Everything won or lost goes through `gain` in `src/sim/racing.ts`, so the night's limit (`RACING.cap`) holds whatever is added. `state.x.racing.drives` says whom the player drove for. Not in: betting a car that isn't the player's, racing for a gang's car.

**Already in: heat on stolen cars** (README "Stolen cars"), added by the Claude project at the owner's request. `hotStage(sim, car.hot, car.seen)` in `src/sim/hotcar.ts` says how hot one is. The Exporter, trackers and new identities are built on that record. Anything new should be too, rather than on a second clock.

**Already in: the Exporter, wanted cars and stripping** (README "The Exporter, wanted cars and stripping"), with trackers, new identities, bait cars, a gang boss's car, carjackers, saved parts, customers' cars and skilled workers. A car that has to be told apart from the rest of the street gets a `Car.mark` (`Mark` in `src/sim/exporter.ts`), and `place` in `src/game/exporter.ts` puts it at the kerb. Numbers are in `EXPORT`, `CARWORK`, `TROUBLE` and `TRACKER`. In thirty days a careless thief is left with about $18,000, an average one $36,000 and a careful one $44,000. Left for later: more than one good part from a car, and guards on the lot.

**Already in: key fobs.** Some kinds lock by fob (`fobCar` and `FOB_CARS` in `src/sim/fobs.ts`) and are broken into with the scanner (`fobIn` in `src/game/drive.ts`, `scanFob` in `src/game/scan.ts`) instead of the jimmy and wires. Build on that: give new expensive cars the fob there, and reuse `scanFob` for trackers or alarms that work by code.

Start from README "Cars" and "Motorcycles", `src/sim/damage.ts`, and `src/sim/routes.ts` (the crew's vans and today's only respray). Car kinds are saved by their place in `KINDS`, so add new ones at the end. Motorcycles merged recently and are not in a numbered version yet. Their source models are not in the repository and must stay out of it.

### 3. Countryside and airport

**Built so far:** the county and the way to it (a bridge or a tunnel, by map) (README, "The county"), then its two gangs, the sheriff who notices strangers, lying low, quieter barns and the county airfield (README, "The county"). Left for later: the escape ending starts from `airport.spots.clerk` (a ticket under a fake name) or `spots.pilot` (the private hangar), and `spots.arrivals` is free for people who fly in. The stone and arms contacts are not built.

- The Claude project's arms contact can stand in the county: any barn (`Lot.barn`) or the wood with the campfire has room.
- The county counts as a district in elections and laws like any other.
**Decided**

- The city map does not grow. Two separate **procedural spaces** connect to it.
- **Suburbs and countryside:** the suburbs move there. Countryside to move operations to, avoid the city's heat and lay low, with its own gangs.
- **The airport:** certain business happens there, and it is where the player escapes the country if not by ship.

**(Suggested)**

- Countryside: rich homes, farms, barns, woods, a lake, a gas station, a roadhouse. Good for large grows and stills, stash barns, burglary and hiding. The catch is long supply runs, few buyers and a sheriff who notices strangers. Gangs: a biker club and an old moonshine family.
- Airport: couriers for stones, air freight for cars, arriving cartel people, a crooked baggage handler. No guns past security, cameras everywhere, federal agents on site. Leave on a ticket under a fake identity, or from a private hangar that costs more and asks less.
- Only one space loaded at a time.
- Settled by the owner: the city fills the space the suburbs leave (`FILLS` in `src/world/country.ts`), in new games only. Old saves keep their map.

Moving the suburbs changes city generation, so it applies to **new games only**, behind its own option, as `options.variety` does. Old saves keep their city.

## Where the two halves meet

Please don't edit the other side's numbers or code. If you need a change there, say so in this file or tell the owner.

- **Product supply and prices (Corners).** The Claude project owns what things cost, how long they take, yields, risks to machines and where supply comes from: `ITEMS` and the production numbers in `src/sim/data.ts`, and `src/sim/risks.ts`. Weed is changing now. Homemade Brick (clay, kneader, kiln) is going to be removed, and Brick will be bought from a cartel. You own how goods sell on a corner and what that does to it. Take supply and price as given, keep corner effects in their own module and numbers block, and pull `justle-next` often.
- **Flash (cars).** Flash is one level for how showy the player is, from clothes, jewelry and cars, growing out of the style score (`styleOf` in `src/sim/needs.ts`, which already takes the car). The Claude project builds it. Give it one function that says how showy a car is with its customization, and let it read that. Don't build a second attention system for fancy cars.
- **Flash is in** (README "Flash"). It reads `carShow` and adds no second car system. Police stops, muggers and carjackers go by `standsOut` in `src/sim/flash.ts`.
- **Crews and the endings.** The endings are the gang agent's now (see "After the war for the city"). `crewRecords(sim)` in `src/sim/rise.ts` has each backed crew.
- **The airport and countryside.** The cartels' people, the stone contact and the arms contact (who is meant to be out in the countryside) are the Claude project's. Make the places and leave room for them.

## Weed packaging (gang agent, for the Claude project)

The owner handed this piece of the weed chain to the gang agent (README "Packaging weed"). It adds the item `baggies` and the `bagger` table, gives shops that take weed the same demand for bags, changes the edibles icon color, and changes how corners and the street sell weed. Shop prices of loose weed, jars and edibles are unchanged. One corner number is changed: `SELL.weed.price` went from 1.3 to 1.05, so that a corner selling bags stays near what a weed corner made before (about $1,080 a day in the eight-corner test, against $970 with loose weed on the old code).

## Still true from the earlier jobs

- Every table of hours is in `src/sim/schedule.ts`. Store as little as possible, keep people out of sight cheap, let nobody appear or vanish in view (`comeIn` and `goHome` in `src/game/schedule.ts`), stay right when time jumps (`Sim.advance`), and keep `test/balance.test.ts` passing.
- While `onRoad(sim, person)`, `posts.ts` and `crew.ts` leave a driver out and `src/game/drivers.ts` walks them; don't draw somebody on a round at their post.
- Each sale is noted where it happens (`src/sim/tally.ts`). Keep that noting when you move selling around.
- Bosses are off the street, so nothing should point the player at one outside a shop.
- Keep edits to building interiors, gunplay and the Tab menu small, because others change them.

## Changed lately

Read `CHANGELOG.md` from 0.11.0 for the rest. These are the ones that can trip up new work.

- **Taxis.** `game.riding` is the taxi the player sits in, beside `game.driving` for a car they drive; check both where being in a car matters. A `Car` with `cab` is a taxi with a driver, and one with `cab.held` belongs to `src/game/taxi.ts`, so leave it alone in the traffic. A taxi company the player buys is left for the legal businesses; `x.taxi.takings` and `x.taxi.drivers` are where it would start.
- **Hand trucks.** A crate with `on` set is on a hand truck, not on the ground: skip it wherever loose crates are picked up or moved. What the player holds may be on the truck they push, so use `inTheOpen` and `handsFull` (`src/sim/dolly.ts`) rather than `state.hand` alone. `Dolly.by` is ready for crew to push one; nobody does yet, and there is no pushing pose in `src/render/people*.ts`.
- **Crews at the player's pool hall.** A corner crew spends most evenings there (`guestsOn` in `src/sim/talent.ts`); `seat` in `src/game/hangouts.ts` leaves that crew out of the city's pool hall for the evening.
- **Brands, signs and adverts.** Every sign, logo and advert comes from `brandingOf` in `src/world/branding.ts` and `displaysOf` in `src/world/ads.ts`; see "Brands, signs and adverts" in the README. A new trade needs a logo in `logos.ts`, lines and a word in `branding.ts` and names in `shopnames.ts`. Anything new on a side wall should keep clear of `displaysOf(city)`. New shop names are behind `options.branded`. Startup time in software rendering is unchanged; not yet timed on a real graphics card.
- **City variety (0.58.0).** New games get suburbs, skyscrapers, landmarks by city type and map, gas stations, parking garages, six more trades, chains, and people and animals with things to do. See City variety in the README. Everything is behind `options.variety`, so older saves keep their city. If the newer landmarks leave no open block for City Hall, `generateCity` lays the city out again with one held back.
- **Addresses (0.22.0).** Every building has one. Text that sends the player somewhere uses `sim.directions(place)`.
- **Offices and firms (0.24.0, 0.25.0).** Office floors are divided into suites, firms rent most of them, and larger firms fill several floors (`src/world/tenants.ts`). A rented office is not for sale, so do not assume a unit is free to use, for a meeting place or a safehouse. A save keeps a building undivided where anything points at a room in it (`src/sim/layout.ts`).
- **Discovery (0.18.0, 0.21.0).** Phone pages and their panels stay hidden until they matter. Gangs, corner crews and sergeants are named only once `knownGang`, `knownCrew` or `knownCop` says so (`src/sim/unlocks.ts`). New pages and panels follow the same rule.
- **Bullets (0.26.0).** Every shot, by anybody, is a `Round` in `src/game/ballistics.ts` that takes time to arrive and drops. Cars stop them and take damage (0.27.0).
- **Sit-downs (0.28.0).** `x.rivals.talk` has a `venue` and a `place` instead of a `lot`. Places come from `src/sim/sitdown.ts` and the table from `src/game/sitdown.ts`. Only shop back rooms and ground floor warehouses are used, never an office.
- **Jailed captains (0.33.0).** `Member.held` is the district whose precinct has somebody; read it with `heldIn`. `loseCase` in `src/sim/precinct.ts` frees a captain, and bail for one is `CREW.bailCaptain` times as much.
- **City rankings (0.30.0).** `ranking(sim, 'money' | 'sales' | 'turf' | 'people')` in `src/sim/ranks.ts` lists the player and the gangs they know of, best first. Gang sales are an estimate made once a day (`takings`), not real trades, and do not touch `gangCash`.
- **People in gangs (0.29.0).** `x.nemesis.files` has a file on everybody in `Outfit.members`: job, strong and weak points, and what the player knows (`src/sim/nemesis.ts`). Show a name, a job or a place of theirs only through `known`, `boardName` and `haunt`. `fell` with `street` set may leave somebody alive.
- **Crew hangouts and hustle crews (0.54.0).** `x.rivals.crews` now holds hustle crews too (`hustle` set). Skip them wherever a crew means a corner. The pool hall and gaming den are warehouses reserved by `isHideout`; see README "Hustle crews and hangouts" before adding a building type that could claim them.
- **Loose things (0.22.1).** Anything set down in a room goes on the drawn surface through `src/game/surfaces.ts`, never on a collision box. `test/placement.test.ts` checks it.

### Bicycles

- Car kinds with `pedal` set are bicycles (README "Bicycles"). They are never `lastCar` or `state.car`, so code that loops over cars should skip them where it means engines, trunks or theft for parts.
- New economy numbers, for the Claude project to judge: `GRADES`, `DRESS`, `EXTRAS` and `TRADE` in `src/sim/bicycles.ts`, and `bikeparts`, `bikeframes`, `bicycles`, `bikejig`, `bikestand`, `bikerack` and `wheelstand` in `src/sim/data.ts`. A shop with one rack sells about three a day at about $100 each.
- People on bicycles pedal through a small hook in `src/render/people.ts` and `peopleMotion.ts`.
- Not done: the city is flat, so uphill and downhill hardly show. There are no bicycle lanes and no delivery work by bicycle.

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

## Breaking things

`src/sim/breaking.ts` is the one place for anything that gets broken: car crashes, raids or fire that should smash equipment call `damage` or `breakAll` there. See README "Breaking things" for adding new breakables.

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
- `options.variety` works the same way, for the newer cities.
- Saves from 0.9.0 and from the GitHub version both load. `fillExtras` in `src/sim/features.ts` adds what an old save lacks and moves 0.9.0's job data to `x.posts`.

## Test tour, changelog and versions

- Every new feature gets a check in `src/tour/checks.ts`. The owner's marks and notes are stored by check `id`, so never rename or reuse an id. Checks that came with the merge have ids starting `gh-`.
- Every change adds a line to `CHANGELOG.md` under `## Unreleased`, written for the player. Leave it under `Unreleased` and don't raise the version: the Claude project numbers it at the next install.

## Checks before handing over

`npx tsc --noEmit`, `npm test`, `npm run build`. Some balance checks fail since 0.15.0 or earlier: in "no route runs away from the rest", bootlegs and brick earn under 0.55 times the median route. The owner has not decided on those, so leave them unless asked.

This repository is public: no saves, keys, built app files or personal details.
