# Changelog

What has changed in Justle World, newest first. New changes go under `## Unreleased` until the next app update gives them a number.

## 0.93.3

- **Grow House Scenario Starter Furniture Rework** ([scenarios.ts](file:///c:/Games/Justle-Gemini/src/game/scenarios.ts), [the-debt.json](file:///c:/Games/Justle-Gemini/src/scenarios/the-debt.json), [new-blood.json](file:///c:/Games/Justle-Gemini/src/scenarios/new-blood.json), [war-for-the-city.json](file:///c:/Games/Justle-Gemini/src/scenarios/war-for-the-city.json)):
  - Added `bedOnly` scenario start flag and stripped all starter furniture except the bed across all three Grow House lengths (`The Debt`, `New Blood`, and `War For The City`).
- **Shop Displays, Repeating Materials & Prop Optimization (PR #288)** ([shops.ts](file:///c:/Games/Justle-Gemini/src/interiors/tiles/shops.ts), [nightlife.ts](file:///c:/Games/Justle-Gemini/src/interiors/tiles/nightlife.ts), [surfaces.ts](file:///c:/Games/Justle-Gemini/src/render/surfaces.ts), [models.ts](file:///c:/Games/Justle-Gemini/src/render/models.ts)):
  - Updated packaging, bottle labels, and cover art on shop displays; pavers, block walls, and floorboards now tile cleanly across repeats.
  - Reduced geometry on shelf units and disc cartons, and simplified register keys and under-bench props in crowded rooms (see [docs/asset-audit.md](file:///c:/Games/Justle-Gemini/docs/asset-audit.md)).

## 0.93.2

- **Stairwell Fob Lockout Hotfix** ([fob.ts](file:///c:/Games/Justle-Gemini/src/game/fob.ts), [locks.ts](file:///c:/Games/Justle-Gemini/src/game/locks.ts)):
  - Floors you are admitted to during a building visit now stay unlocked for the duration of that visit (until you exit the building), preventing stairwell lockouts if you hire an introduced ped or a visit timer expires while inside.
  - Widened stairwell threshold/elevation tolerance (`1.1m` vertical, `+0.15m` threshold margin) so the floor side of stair doors never falsely reports locked.
  - Players carrying a Fob Scanner can now also scan locked stairwell fob readers directly.

## 0.93.1

- **Expanded City Job Ecosystem (9 New Job Types)** ([sim/sidejobs.ts](file:///c:/Games/Justle-Gemini/src/sim/sidejobs.ts), [game/sidejobs.ts](file:///c:/Games/Justle-Gemini/src/game/sidejobs.ts), [ui/sidejobs.ts](file:///c:/Games/Justle-Gemini/src/ui/sidejobs.ts), [jobs.ts](file:///c:/Games/Justle-Gemini/src/ui/jobs.ts), [jobpane.ts](file:///c:/Games/Justle-Gemini/src/ui/jobpane.ts)):
  - **Honest / Early-Game Hustle Jobs**: **Clean-up shift (`clean`)** (scrub 4 mess spots inside a shop), **Crate haul (`haul`)** (pick up supply crates and haul them to the giver's shop), **Flyer run (`flyer`)** (wheatpaste 4 promo spots around the block), and **Door watch shift (`watch`)** (hold down a venue entrance for 45s and handle a rowdy troublemaker).
  - **Gritty Street / Shady Jobs**: **Repo job (`repo`)** (locate and boost a debtor's parked car and drive it back to the garage/lot), **Quiet sabotage (`sabotage`)** (slip into a rival shop and cut security wiring without being seen), and **Alley dead drop (`drop`)** (stash a hot package in a marked alley spot out of sight of police).
  - **Specialist / Social Web Jobs**: **Serve legal papers (`papers`)** (from Lawyers & Property Owners — track down a ped at home or a public venue and serve notice; `hothead` targets may swing on you) and **Tail & watch (`tail`)** (from Info Brokers & Mob Lawyers — follow a walking target at 5–36m for 25s without blowing cover).
  - All 9 jobs track live progress, map markers, HUD timers, and one-click payouts inside the phone **Jobs** menu.

## 0.93.0

- **Bulk Crate Buying Peds (Social Web Unlocked)** ([sim/bulkbuyers.ts](file:///c:/Games/Justle-Gemini/src/sim/bulkbuyers.ts), [game/bulkbuyers.ts](file:///c:/Games/Justle-Gemini/src/game/bulkbuyers.ts), [ui/bulkbuyers.ts](file:///c:/Games/Justle-Gemini/src/ui/bulkbuyers.ts), [jobs.ts](file:///c:/Games/Justle-Gemini/src/ui/jobs.ts), [jobpane.ts](file:///c:/Games/Justle-Gemini/src/ui/jobpane.ts)):
  - Added 5 specialized Bulk Crate Buyers hidden under Fog of War until revealed: **Greenhouse Broker** (weed/jars/edibles/vapes), **Garment & Disc Jobber** (knockoffs/denim/bags/bootlegs), **Backroom Liquor Jobber** (moonshine/aged/topshelf/whisky/cigars), **Nightlife Supply Runner** (vapes/edibles/sparkle/jars/chains), and **Grey-Market Tech Buyer** (burners/parts/IDs/hot goods/car parts).
  - **Social Web Unlock Paths**: High-trust shopkeepers (`18+` trust + 1 favor, or free at `24+` trust), high-trust street contacts (`22+` trust + 1 favor), Hotel Concierges & Building Doormen (`12+` trust), Property Owners (Slumlords, Shark Developers, Old Money at `10+` trust), Wholesalers (`12+` trust), and Tier 1/2 Information Brokers (for cash).
  - **Full-Crate Orders & Trunk Offloading**: Revealed bulk buyers post multi-crate orders (`2–6` crates scaling with trust, `~82–94%` of retail + `+10%` completion bonus) tracked as **`📦 Bulk order`** job chips in the phone **Jobs** menu with map markers. Offload crates straight from your hands, hand truck, pockets, or a nearby parked car trunk, plus ad-hoc full-crate sales and daily chat/gift trust building.

## 0.92.10

- **Shop Security Fixtures 3D Upgrade (PR #287)** ([securityFixtures.ts](file:///c:/Games/Justle-Gemini/src/render/securityFixtures.ts), [render/security.ts](file:///c:/Games/Justle-Gemini/src/render/security.ts), [infra.ts](file:///c:/Games/Justle-Gemini/src/game/infra.ts)):
  - Shop DVR recorders now sit on bracketed shelves with room-facing controls and status lights, and security cameras swivel beneath fixed wall arms.

## 0.92.9

- **Unified Marker-Tracked Job Chips in Phone Jobs Menu** ([jobs.ts](file:///c:/Games/Justle-Gemini/src/ui/jobs.ts), [jobpane.ts](file:///c:/Games/Justle-Gemini/src/ui/jobpane.ts)):
  - Converted ped introductions & "Who's looking for work" meetups (`visits.waiting`) into trackable job chips in the phone **Jobs** menu showing the contact's name, recruit status, countdown, venue/home address, next steps, and one-click Map pin buttons.
  - Converted all other marker-directed tasks across the game into trackable job chips in the **Jobs** menu: Cartel Brick & Glint salt pickup drops, Sparkle club residency drops, gang war flashpoints, gang boss sit-downs, street racing meets, abandoned/stolen boss car recovery, storage auctions & won units to clear, detective visits/warnings, and active get-out-of-town escape routes.
  - Fixed errand next-step hints in `jobPane` so `fix`, `pest`, `warn`, `scout`, `tab`, and `errand` jobs each display accurate instructions instead of falling back to the `fetch` template.

## 0.92.8

- **Public Venue Meetups for Introduced Peds** ([visits.ts](file:///c:/Games/Justle-Gemini/src/sim/visits.ts), [game/visits.ts](file:///c:/Games/Justle-Gemini/src/game/visits.ts), [sim.ts](file:///c:/Games/Justle-Gemini/src/sim/sim.ts), [favors.ts](file:///c:/Games/Justle-Gemini/src/sim/favors.ts), [missions.ts](file:///c:/Games/Justle-Gemini/src/ui/missions.ts), [screens.ts](file:///c:/Games/Justle-Gemini/src/ui/screens.ts)):
  - Introduced street peds now frequently agree to meet you at a nearby open public spot (diners, bars, arcades, corner stores, barbers, or laundromats — weighted by time of day, ped quirks, and whether their home building is fob-locked) instead of only at their apartment.
  - When a public meetup is arranged, the contact tells you the venue name and address, pins it on your map (`Meet <Name> at <Venue>`), spawns the ped seated/standing inside the venue when you arrive with a floating `meet` marker overhead, and clears the marker once you talk to them.

## 0.92.7

- **Radio Static Fix** ([audio.ts](file:///c:/Games/Justle-Gemini/src/audio.ts)):
  - Added an urgent priority render queue (`urgent`) for the player's active car radio so it renders ahead of background shop radios, distant ambient loops, and idle sound effects instead of starving on static.
  - Added cached-cut fallback for radio stations: if another track on the tuned station is already rendered, it plays immediately with zero static while the current broadcast slot renders and crossfades in.
  - Hardened the background audio job runner against exceptions so a failed job can never stall rendering.
- **Current Street Label on HUD** ([address.ts](file:///c:/Games/Justle-Gemini/src/world/address.ts), [index.html](file:///c:/Games/Justle-Gemini/index.html), [style.css](file:///c:/Games/Justle-Gemini/src/style.css), [hud.ts](file:///c:/Games/Justle-Gemini/src/ui/hud.ts)):
  - Added `streetAt()` and a dedicated `#street` label in the top-left HUD showing the exact street (or intersection) the player is currently on, both in town and out in the county.
- **Temporary Building Access for Introduced Peds** ([visits.ts](file:///c:/Games/Justle-Gemini/src/sim/visits.ts), [locks.ts](file:///c:/Games/Justle-Gemini/src/game/locks.ts)):
  - Added `awaitedIn()` and wired it into `buildingOpen()` so key-locked (`entry`) and fob-locked (`entryFob`) building doors temporarily buzz open (`Go in (buzzed in)`) for the 36-hour visit window whenever a trusted contact introduces you to someone who lives there (matching the interior floor fob reader exemption).

## 0.92.6

- **Animated & Audible Police Response Countdown + Unified Buffs/Debuffs** ([dispatch.ts](file:///c:/Games/Justle-Gemini/src/sim/dispatch.ts), [game/dispatch.ts](file:///c:/Games/Justle-Gemini/src/game/dispatch.ts), [hud.ts](file:///c:/Games/Justle-Gemini/src/ui/hud.ts), [street.ts](file:///c:/Games/Justle-Gemini/src/game/street.ts), [security.ts](file:///c:/Games/Justle-Gemini/src/game/security.ts), [breaking.ts](file:///c:/Games/Justle-Gemini/src/game/breaking.ts)):
  - **Animated Police Dispatch HUD**: Active police response timers (street witness calls, mugging/pickpocket calls, shop alarms, bust-up/breaking calls, and bank heist alarms) now display a top-center **POLICE DISPATCH** banner with alternating red/blue flashing lightbars, a live shrinking countdown bar (`0.1s` precision), clear-distance readout, and active modifier pills.
  - **Escalating Game Juice & Audio**: Ticks audibly at 1 Hz (`> 10s`), accelerates to 2 Hz with amber/blue border pulsing (`<= 10s`), and hits 4 Hz with micro-shake and urgent alert tones in the final 5 seconds.
  - **Unified Response Buffs & Debuffs**: Consolidated all police response timers through `policeResponse()` — **Debuffs**: Precinct District (`-30%`), High District Heat (`-12%` at `40+`, `-25%` at `70+`); **Buffs**: Facemasks (`+20–40%`, now applied everywhere), Heavy Weather (`+20%` in rain/storm/fog), Paid-Off Precinct Sergeant (`+40%`), Police Commission Seat (`+20%`), and Dispatch Radio law (`+15%`).

## 0.92.5

- **Dump Unwanted Pocket Items** ([sim.ts](file:///c:/Games/Justle-Gemini/src/sim/sim.ts), [mepage.ts](file:///c:/Games/Justle-Gemini/src/ui/mepage.ts), [style.css](file:///c:/Games/Justle-Gemini/src/style.css)):
  - Added a corner `×` dump button and right-click dump action on every pocket slot in the `Me` menu (`sim.dumpPocket`) to discard 1 unwanted item—or hold `Shift` while clicking `×` / right-clicking to dump the entire stack and immediately free pocket space.

## 0.92.4

- **Apartment Door-Knocking Noise Complaints & Anti-Cheese Heat** ([visits.ts](file:///c:/Games/Justle-Gemini/src/game/visits.ts)):
  - Knocking on uninvited apartment doors during quiet hours (9 PM–8 AM) now draws a minor noise-complaint heat bump (`+2` heat), and going door-to-door knocking on 3+ different doors in the same building within 2 hours draws hallway disturbance complaints (`+3` heat by day, `+5` at night) — curbing door-to-door apartment weed-dealing cheese while exempting crew members and expected visits.

## 0.92.3

- **Removed "Call your car" Menu Button** ([mepage.ts](file:///c:/Games/Justle-Gemini/src/ui/mepage.ts), [carlots.ts](file:///c:/Games/Justle-Gemini/src/ui/carlots.ts)):
  - Removed the `Call your car` teleport shortcut button from the `Me` menu's vehicle card and updated the car-lot repair tip accordingly.

## 0.92.2

- **Ped Name Gender Sync, Apartment Door Visits & Gendered Walk Gaits** ([names.ts](file:///c:/Games/Justle-Gemini/src/world/names.ts), [peopleLooks.ts](file:///c:/Games/Justle-Gemini/src/render/peopleLooks.ts), [visits.ts](file:///c:/Games/Justle-Gemini/src/game/visits.ts), [people.ts](file:///c:/Games/Justle-Gemini/src/render/people.ts)):
  - **Male/Female Name Alignment**: Exported `MALE_FIRST`, `FEMALE_FIRST`, and `WOMEN` directly from [names.ts](file:///c:/Games/Justle-Gemini/src/world/names.ts) into [peopleLooks.ts](file:///c:/Games/Justle-Gemini/src/render/peopleLooks.ts) so all 70 female first names always generate female peds and all 70 male first names always generate male peds (fixing 45 newly added female names from `0.91.8` that were generating male bodies).
  - **Apartment Doors Stay Closed Without Invite**: Knocking on a resident's apartment door to talk or sell weed no longer swings the door open automatically; the door now only opens once the resident actually invites you inside (`askIn`).
  - **Gendered Walking Animations**: Split walking clip selection by gender in [people.ts](file:///c:/Games/Justle-Gemini/src/render/people.ts) so male peds use masculine strides (`swagger`, `walk`, `walkBrisk`, `walkCasual`) and female peds use lighter, more feminine gaits (`stroll`, `walkCasual`, `walkBrisk`, never `swagger`).

## 0.92.1

- **42 New Radio Beats & Second Radio Session (PR #286)**: Added 42 original radio beats across seven stations ([audio.ts](file:///c:/Games/Justle-Gemini/src/audio.ts), [radioScores.ts](file:///c:/Games/Justle-Gemini/src/radioScores.ts)), including a second set with nine new instrumental voices (brass, mallets, guitar, strings) and a fresh drum kit, while keeping each station's original track.

## 0.92.0

- **Concierge & Doorman Social Web** ([concierge.ts](file:///c:/Games/Justle-Gemini/src/sim/concierge.ts), [game/concierge.ts](file:///c:/Games/Justle-Gemini/src/game/concierge.ts), [ui/concierge.ts](file:///c:/Games/Justle-Gemini/src/ui/concierge.ts), [cartel.ts](file:///c:/Games/Justle-Gemini/src/ui/cartel.ts), [alerts.ts](file:///c:/Games/Justle-Gemini/src/sim/alerts.ts)):
  - **Two Concierge Archetypes**:
    - **White-Glove Hotel Concierges** (wired into both Hotel Managers and the Sparkle desk concierge so they're lively social contacts from Day 1).
    - **Streetwise Building Doormen** (4 uniformed doormen stationed outside multi-story residential/office towers across distinct districts, 7 AM–11 PM).
  - **Early-Game Social Loop**: Daily lobby chatter (`+2` trust), palm-grease tips (`$30` tower / `$50` hotel, `+4` trust, `+1` style bonus at hotels), zero-heat **Lobby Errands** (`$45–$85` + `+5` trust), and **Lobby Desk Cash Safekeeping** (`10+` trust, stash up to `$5,000` safe from street mugging/arrest).
  - **Deep Social Web Bridges**:
    - **Vacant Unit Tips** (`6+` trust): Flags discounted empty flats/lofts on your map.
    - **Landlord Vouches**: Tower doormen (`8+` trust) introduce **Shark Developers**; hotel concierges (`14+` trust, `style 14+`) vouch you past the **Old Money** velvet rope.
    - **VIP Hotel Guests** (`10+` trust, hotel): Sends high-rollers to your gambling den or cellar club for 3 days (`+15%` nightlife draw & income).
    - **Airfield VIP Arrivals** (`12+` trust, hotel): Introduces the flying-in **Stone Contact** at the County Airfield.
    - **Elite & Street Specialist Intros**: Hotel concierges (`14+` trust, `style 14+`) vouch into **Private Banker** or **White-Shoe Defense Attorney**; tower doormen (`10+` trust) point to **Tier 1/2 Information Brokers** or vouch the **Strip-Mall Criminal Lawyer**.
    - **Look the Other Way** (`12+` trust, tower, `$120`): Doorman steps out for a 12-hour smoke break for quiet building access.
  - **Lobby Lookout Passive**: Having any concierge/doorman at `10+` trust surfaces live early-warning cards in `PHONE · ALERTS` when investigators start closing in.

## 0.91.19

- **Three New Street Vehicles (PR #285)**: Added three vehicle models with working doors and trunks to the traffic, car lot, and showroom pools—a winged street coupe, a skirted executive sedan, and a rounded budget sedan.

## 0.91.18

- **Ped Cellphone Hand Placement & Angle Fix** ([peopleBody.ts](file:///c:/Games/Justle-Gemini/src/render/peopleBody.ts)):
  - Re-seated the ped cellphone handset squarely inside the right palm instead of floating past the fingertips, angled it naturally ear-to-mouth along the cheek during calls, and added a classic late-1990s stubby top antenna using the second prop box.
- **Player-Presence Interior Security Buff** ([risks.ts](file:///c:/Games/Justle-Gemini/src/sim/risks.ts), [art.ts](file:///c:/Games/Justle-Gemini/src/sim/art.ts), [crooks.ts](file:///c:/Games/Justle-Gemini/src/sim/crooks.ts), [game.ts](file:///c:/Games/Justle-Gemini/src/game/game.ts), [stations.ts](file:///c:/Games/Justle-Gemini/src/ui/stations.ts)):
  - Being physically inside one of your own interiors now blocks off-screen break-ins, ripe-crop thefts, gallery painting thefts, and table-thief pilfering while you're there, and adds a softer crook-spotting presence bonus (`+0.072`, below a dedicated guard or camera).
  - The Security station card now shows `Presence: You (here)` / `You are here` while you're on-site instead of `Unwatched`, and only flags `Unwatched` when you are away with no camera or assigned guard.

## 0.91.17

- **Rarer Related Shop Owners** ([sim.ts](file:///c:/Games/Justle-Gemini/src/sim/sim.ts)):
  - Tuned family generation in `populate()` so shop owners still have neighborhood street relatives, but related business owners are now much rarer (~18% chance for a family to run a second shop, capped at 2 shops per family) instead of most neighboring shopkeepers sharing a family.

## 0.91.16

- **County Airfield 3D Assets (PR #283)**: Detailed the county airfield with runway lights and markings, a control tower gallery, a pitched hangar roof, clearer terminal signs, and a departures board.
- **Cellar Clubs 3D Rework & Themed Lighting (PR #284)**: Reworked cellar clubs around the bar and show floor, with grouped booths, illuminated dance panels, balcony marquees, and distinct lighting for neon, industrial, and art deco rooms.

## 0.91.15

- **Private Car Buyers Moved Into the Social Web** ([dealing.ts](file:///c:/Games/Justle-Gemini/src/ui/dealing.ts)):
  - Removed the `A private buyer` shortcut button from the phone's `Empire` menu.
  - Added **Private car buyer** dialogue topics directly to **body shop / garage owners** (at `0+` trust, via their local cash buyer list) and **trusted shopkeepers & street contacts** (`12+` trust, word-of-mouth neighborhood buyers), awarding `+2` trust on a completed private sale.

## 0.91.14

- **Call Taxi Pathfinding Recalibration, Reliable Spawning & Map Cancel Button** ([taxi.ts](file:///c:/Games/Justle-Gemini/src/game/taxi.ts), [taxi.ts (UI)](file:///c:/Games/Justle-Gemini/src/ui/taxi.ts)):
  - **Guaranteed Same-Side Spawning**: `dispatch()` now filters spawn candidates to the player's side of the bridge/tunnel, widens its search radius if needed, and falls back to spawning directly up the pickup street so called taxis never fail to spawn in outer blocks or Haskell County.
  - **Stuck, Slow & Despawn Recovery**: Incoming taxis now track movement progress; if a cab stalls for 5s, gets knocked off-route, or takes too long (> 16s), it automatically recalibrates its route to the player's current curb, relocates to a cleaner nearby street if still blocked, and pulls in cleanly by 35s max. If a dispatched cab despawns before arriving, dispatch automatically sends a replacement.
  - **Map Cancel Button**: Added a `Cancel taxi` button in the city map sidebar even after the cab has spawned or pulled up (alongside live distance to your incoming taxi).

## 0.91.13

- **Clearer Planter Visual States** ([furniture.ts](file:///c:/Games/Justle-Gemini/src/render/furniture.ts)):
  - **Empty Planter**: Empty planters no longer draw a full dirt bed—they now show the hollow wooden/steel interior tray and drainage slats so you can tell at a glance when a box is empty.
  - **Loaded Soil, Seeds & Water**: Loading fresh potting soil fills the bed with dry brown soil (or pebbly clay-brown if rough yard dirt is used); adding water visibly darkens the soil to damp espresso (or forms a shallow puddle if poured into an empty box); adding seeds places visible seed clusters in 3 planting spots across the bed.
  - **Spent Soil After Harvest**: Harvested planters with reusable depleted soil now render a lower, paler soil bed with trimmed root stubs so they are clearly distinct from both empty boxes and freshly loaded soil.

## 0.91.12

- **In-Building Fix Jobs & Faster Weed Growth** ([owners.ts](file:///c:/Games/Justle-Gemini/src/game/owners.ts), [markers.ts](file:///c:/Games/Justle-Gemini/src/game/markers.ts), [missions.ts](file:///c:/Games/Justle-Gemini/src/ui/missions.ts), [owners.ts](file:///c:/Games/Justle-Gemini/src/ui/owners.ts), [data.ts](file:///c:/Games/Justle-Gemini/src/sim/data.ts)):
  - **Physical In-Building Repair Spots**: Fix jobs (from both shopkeepers and Property Owners) no longer launch the repair mini-game directly from the ped's dialogue window. Instead, walking inside the target building highlights the faulty fixture (fuse box on the back wall, leaky pipe in the back corner, front door lock, HVAC/compressor in the back, or cash register by the counter) with a floating marker so you can walk up and press `E` to run the repair mini-game right on site.
  - **Slightly Faster Weed Growth Baseline**: Lowered `GROW_HOURS` from `72` hours (3 days) to `60` hours (2.5 days).

## 0.91.11

- **City Map Turf & Fog-of-War Fix** ([sim.ts](file:///c:/Games/Justle-Gemini/src/sim/sim.ts), [scenarios.ts](file:///c:/Games/Justle-Gemini/src/game/scenarios.ts), [lease.ts](file:///c:/Games/Justle-Gemini/src/sim/lease.ts), [map.ts](file:///c:/Games/Justle-Gemini/src/ui/map.ts), [bigmap.ts](file:///c:/Games/Justle-Gemini/src/ui/bigmap.ts)):
  - **Player Home Turf Persistence (`homeUnit`, `buyFlat` & `lease`)**: Fixed a bug in studio/flat start scenarios (*New Blood*, *The Debt*, *War for the City*) where moving home into an apartment unit removed the default safehouse without transferring corner influence (causing player turf to vanish on Days 2–4) and left the starter unit subject to daily upkeep cutoffs (`lease.ts` only exempted `city.home`, not `homeUnit`). `buyFlat` now immediately seeds corner influence, `setUpScenario` clears ghost turf from the removed safehouse, `lease.ts` exempts the active starter home unit, and existing affected saves automatically recover their home turf on load.
  - **Owned Unit Map Markers**: Upstairs studios, flats, lofts, and warehouses you own now show a blue `yours` marker on the full city map even when the ground floor is another business or residential building.
  - **Corner Crew Turf Fog-of-War**: Gated grey `CREW_TURF` shading, sidebar counts, and map hover tooltips behind `knownCrew()` so undiscovered corner crews no longer leak onto the city map before you encounter them.

## 0.91.10

- **Trade, Fog-Safe Gang/Crew & Personality-Tag Banter** ([talkcity.ts](file:///c:/Games/Justle-Gemini/src/sim/talkcity.ts)):
  - **Recent Sales & Buying Reactions**: Shopkeepers react to recent batches you sold them, active exclusive (`tied`) deals, rough moonshine complaints, and street-level sales buzz.
  - **Fog-of-War-Safe Gang & Corner Crew Chatter**: Peds comment on gang turf and corner crews without ever leaking undiscovered names (hinting *"somebody’s running muscle on this block"* until discovered, then naming known gangs, truces, backed crews, and Federal gang pressure once uncovered).
  - **Personality-Tag Misc Banter**: Added distinctive casual lines across all 14 ped personality quirks (`greedy`, `generous`, `brave`, `timid`, `hothead`, `calm`, `crooked`, `upright`, `discreet`, `loudmouth`, `loyal`, `grudge`, `grafter`, `idler`).

## 0.91.9

- **Simulation-Aware & Job-Reaction Ped Banter** ([talkcity.ts](file:///c:/Games/Justle-Gemini/src/sim/talkcity.ts)):
  - **Recent Job Reactions**: Peds now react specifically to recent jobs you completed for (or against) them—distinct lines for repairs/fixer-uppers, crew repair dispatches, pest clearing, dynamic Size Up recon reports, settled tabs, deliveries, and negative friction (getting caught checking locks, delivering warnings, debt collection).
  - **Live City & World Reactions**: Added simulation-aware banter signals for **weather** (downpours, rain, fog), **bank heist manhunts**, **recent local shop robberies**, **hot Sparkle batches**, **wholesale shortages**, **overnight Crypto Coin crashes/spikes**, **weekend bar surges**, **smuggling seasons & fresh rare ships**, **landlord rounds hints** (tenants mentioning their Property Owner visiting today), **contractor/mogul reputation**, **art gallery buzz**, and **clean downtown partner standing**.

## 0.91.8

- **Hotfixes & Polish** ([names.ts](file:///c:/Games/Justle-Gemini/src/world/names.ts), [banter.ts](file:///c:/Games/Justle-Gemini/src/sim/banter.ts), [tiers.ts](file:///c:/Games/Justle-Gemini/src/sim/tiers.ts), [catalog.ts](file:///c:/Games/Justle-Gemini/src/ui/catalog.ts), [macrocenter.ts](file:///c:/Games/Justle-Gemini/src/ui/macrocenter.ts), [sim.ts](file:///c:/Games/Justle-Gemini/src/sim/sim.ts), [missions.ts](file:///c:/Games/Justle-Gemini/src/ui/missions.ts)):
  - **Expanded Ped Name Pools**: Tripled the city name pools to **140 first names** and **120 last names** for much richer NPC variety.
  - **Heat-Aware Ped Conversations**: Peds now react naturally to all 4 levels of local police heat (quiet, light patrols, heavy sweeps, lockdown) during conversations, naming the specific district.
  - **Temporary Online Out-of-Stock Rotations**: Non-essential SupplyNet 98 and Circuit Shack SKUs now have a deterministic daily chance (`~12%`, rotating every 1–2 days) to be temporarily out of stock (showing a back-in-stock day; starter essentials and at least one brand tier always remain available).
  - **Dynamic "Size Up" (`scout`) Jobs**: Replaced the single generic button with 3 tactical recon approaches at the target shop—**Chat casually & inspect the counter** (safe cover, `+1` target trust), **Check back door, cameras & locks** (`+\$35` bonus & `+3` giver trust, small suspicion risk if hot), and **Time foot traffic, turf & patrols** (`+\$15` bonus, `+\$25` with a pocket camera)—with tailored turn-in reports.

## 0.91.7

- **Seated Information Brokers in Venues** ([brokers.ts](file:///c:/Games/Justle-Gemini/src/game/brokers.ts), [interiors.ts](file:///c:/Games/Justle-Gemini/src/game/interiors.ts)):
  - Information brokers (Tier 1 in diners/bars, Tier 2 in offices, Tier 3 in supper clubs/lounges) now claim real booths, barstools, or office chairs (`PersonSpot` seats tucked toward the back of the room) instead of standing awkwardly in the middle of the floor, with Tier 3 bodyguards flanking their booth.

## 0.91.6

- **Updated Detective Looks (PR #282)**: Crusaders clip a brass shield to their belt. Climbers and detectives who run a crew wear theirs on a chain. Detectives on the take conceal their badge and wear darker clothes.

## 0.91.5

- **Airport Arrivals: Stone Contact & Arms Contact** ([arrivals.ts](file:///c:/Games/Justle-Gemini/src/sim/arrivals.ts), [airport.ts](file:///c:/Games/Justle-Gemini/src/sim/airport.ts), [game/airport.ts](file:///c:/Games/Justle-Gemini/src/game/airport.ts), [ui/airport.ts](file:///c:/Games/Justle-Gemini/src/ui/airport.ts), [owners.ts](file:///c:/Games/Justle-Gemini/src/sim/owners.ts), [county.ts](file:///c:/Games/Justle-Gemini/src/ui/county.ts), [alerts.ts](file:///c:/Games/Justle-Gemini/src/sim/alerts.ts)):
  - Filled the reserved `spots.arrivals` lounge at the County Airfield Terminal with two alternating flying-in specialists (2-day stays on a 4-day cycle, 8 AM–10 PM), hidden behind fog of war until introduced and announced via morning toasts + live `PHONE · ALERTS` cards when in town:
    - **Stone Contact *(Diamond & Bullion Broker)***: Unlocked via **Old Money** (`jeweler` bridge) or **Airport Baggage Handler** (`14+` trust). Sells bulk uncut `stones` crates (`30%` below city shops), buys **Bank-Heist Gold Bars** (`+35%`, paid in clean bank or cash), `gold`, `chains`, and `emeralds` at `+25–35%` premiums, offers gem market intel, and can vouch you into **Old Money** (`16+` trust).
    - **Arms Contact *(International Black-Market Arms Broker)***: Unlocked via **County Bikers** (`14+` standing) or **Airport Baggage Handler** (`14+` trust). Sells restricted heavy weapons (**Sawn-off Shotgun**, **SMG**, **Hunting Rifle**, **Assault Carbine** — `-15%` at `16+` trust), bulk `guns` crates, and 120-round ammo packs. Paying the **Airport Baggage Handler** for the day shields airfield arms buys from Federal trace.

## 0.91.4

- **Social Web Expansion: Specialist Social Depth, Network Buffs & Cross-Web Ripple Debuffs** ([socialweb.ts](file:///c:/Games/Justle-Gemini/src/sim/socialweb.ts), [storage.ts](file:///c:/Games/Justle-Gemini/src/ui/storage.ts), [wholesale.ts](file:///c:/Games/Justle-Gemini/src/ui/wholesale.ts), [hall.ts](file:///c:/Games/Justle-Gemini/src/ui/hall.ts), [exporter.ts](file:///c:/Games/Justle-Gemini/src/ui/exporter.ts), [county.ts](file:///c:/Games/Justle-Gemini/src/ui/county.ts), [airport.ts](file:///c:/Games/Justle-Gemini/src/ui/airport.ts)):
  - **6 Specialists Upgraded from Vending Machines to Living Contacts**:
    - **Storage Facility Keeper**: Daily catch-up, `$75` lunch gift (finally making the `15+` trust auction hints organically earnable!), and **Inside Manifest** intel (`8+` trust) flagging valuable & hot police units.
    - **Wholesaler Keepers**: Daily catch-up, `$100` dock tip, **Supply Demand Intel** (`8+` trust, marks shops burning through stock), and **Preferred Account** buff (`14+` trust: `-8%` crate cost).
    - **Longshoremen’s Hall Steward**: Daily catch-up, `$120` union round, **Next Ship Manifest** intel (`10+` trust: previews next 3 rare imports & dock patrol risk), and **Union Standing** buff (`16+` trust: `+6%` barrel pay, `-10%` rare/marble crate cost).
    - **The Car Exporter**: Daily catch-up, `$150` parts gift (builds toward `10+` trust 3-car lists), **Hot Sheet** intel (`8+` trust: flags live GPS trackers & marks top payout car), and **Shark Developer referral** (`12+` trust).
    - **County Bikers & Bootlegging Family**: Standing progression (`0..50`) with drinks & rounds, county intel (`10+` standing: highway/broker word or weekend bar liquor surge), and landlord referrals (**Bikers → Cut-Rate Slumlord** at `12+`, **Bootlegging Family → Old Money velvet rope** at `16+`).
    - **Airport Baggage Handler**: Trust progression (`0..50`), **Federal & Customs Chatter** intel (`10+` trust), and **Cleared Ramp** buff (`15+` trust cuts daily `$80` fee to `$40`; `25+` waives it completely).
  - **Network-Level Passive Buffs & Cross-Web Ripple Debuffs**:
    - **Block Watch** (met Block Steward `20+` trust while clean): `-4` extra overnight district heat cooling.
    - **Old Money Credit** (met Old Money `20+` trust): `+25%` daily clean bank deposit cap.
    - **Contractor Rep** (`5+` completed jobs): `+10%` trust gain with shopkeepers & landlords.
    - **Supper Club Gossip**: Missing a **Glint Salt** cartel debt leaks `-6` trust to **Old Money**.
    - **Supply Burn**: Holding up a wholesaler sours met **Cut-Rate Slumlords** (`-10` trust).

## 0.91.3

- **Live `PHONE · ALERTS` Expansion** ([alerts.ts](file:///c:/Games/Justle-Gemini/src/sim/alerts.ts), [hub.ts](file:///c:/Games/Justle-Gemini/src/ui/hub.ts)):
  - Upgraded `PHONE · ALERTS` from 3 basic checks to **22+ live-computed, fog-of-war-clean simulation alerts** sorted by the existing 5-tier color-code priority (`bad` red → `goal` orange → `bank` yellow → `cash` green → `you` blue) that automatically disappear once resolved:
    - **Critical (`bad`)**: Gang raids, Federal arrest warrants & incoming search warrants, Detective warrants/pressure, defaulted Banker/Accountant loans, urgent Cartel debts, unseen PC break-ins, power cut off on rigs/nodes, fronts in the red, unpaid Sparkle coolant, late storage rent, and police storage inquiries.
    - **Deadlines & Calls (`goal`)**: Live corner crew score calls, paused Captain schemes waiting for your decision, landed smuggling crates, Cartel pickups & favor offers, Hotel standing orders due soon, storage auctions & won-unit clearing deadlines, accepted ped/fixer jobs due soon, render gig deadlines, rival feelers/sit-downs, RSVP’d parties tonight, and Election Day / rallies.
    - **Warnings (`bank`)**: Loans due within 2 days, expiring Finance/Legal retainers, expiring Precinct Sergeant deals, expiring exclusive shop deals (`tied`), expiring County dues, and owned apartment building repairs.
    - **Ready (`cash`)**: Car new papers finished at your garage and Shell-LLC washes clearing into your bank.
    - **Social (`you`)**: Met key specialist trust (Property Owners, Bankers, Accountants, Lawyers) starting to fade.

## 0.91.2

- **Fog-of-War & Discovery Notification Audit for Finance, Legal & Property Owner Peds** ([legal.ts](file:///c:/Games/Justle-Gemini/src/sim/legal.ts), [finance.ts](file:///c:/Games/Justle-Gemini/src/sim/finance.ts), [game/legal.ts](file:///c:/Games/Justle-Gemini/src/game/legal.ts), [game/finance.ts](file:///c:/Games/Justle-Gemini/src/game/finance.ts), [game/owners.ts](file:///c:/Games/Justle-Gemini/src/game/owners.ts), [ui/legal.ts](file:///c:/Games/Justle-Gemini/src/ui/legal.ts), [ui/finance.ts](file:///c:/Games/Justle-Gemini/src/ui/finance.ts), [ui/owners.ts](file:///c:/Games/Justle-Gemini/src/ui/owners.ts)):
  - **No Day-1 Phone or World-Space Leaks**: `Strip-Mall Criminal Lawyer` no longer appears on the People page on Day 1—unlocked with a clear notification on first arrest (`busted`), Federal file opening, crew arrest, or meeting them outside their office (where they show as `'attorney'` until met).
  - **Gated Specialist Spawning**: `Private Banker`, `Crooked Accountant`, `White-Shoe Defense Attorney`, and `Mob Defense Attorney` no longer spawn with their role titles on the street before the player has been introduced or self-discovered them. Unmet Property Owners show as `'property owner'` until met.
  - **Clean Referral Gating**: Inbound referral buttons (`ownerReferralRows`, `financeReferralRows`, `legalReferralRows`) now stay hidden until the player actually meets the contact's trust threshold (matching `brokers.ts` & `wholesale.ts` fog of war).
  - **Timely Discovery Toasts**: Added hourly discovery checks with exact office locations and business hours in `sim.say()` notifications when financial or legal specialists become available.

## 0.91.1

- **Legal Specialists: 3-Tier Clean vs. Dirty Defense Attorneys** ([legal.ts](file:///c:/Games/Justle-Gemini/src/sim/legal.ts), [game/legal.ts](file:///c:/Games/Justle-Gemini/src/game/legal.ts), [ui/legal.ts](file:///c:/Games/Justle-Gemini/src/ui/legal.ts), [owners.ts](file:///c:/Games/Justle-Gemini/src/sim/owners.ts), [finance.ts](file:///c:/Games/Justle-Gemini/src/sim/finance.ts)):
  - **Strip-Mall Criminal Lawyer *(Entry-Level, 9 AM – 7 PM)***: Bus-bench attorney open right away (cash or bank). Covers all bases modestly: Federal motions (`-8` file / `-22` warrant), crew bailouts (`\$900`), light detective cool-off (`-10` lean), basic retainer (`-12%` arrest fines), and at `14+` trust refers you up to either the **White-Shoe** or **Mob Defense Attorney**.
  - **White-Shoe Defense Attorney *(Elite Clean Mirror, 9 AM – 5 PM)***: Clean bank only, gated by clean referral (Old Money, Private Banker, Block Steward, Hotel, Strip-Mall) or `\$20k` clean bank. Delivers powerhouse Federal dismissals (`-16` / `-38` warrant), fast crew acquittals (`\$700`), **Legal Shield Retainer** (`-30%` fines, `-20%` owned-property heat), and vouches into **Old Money**, **Private Banker**, and **City Hall (`+3` Council Influence)**. Refuses dirty cash & witness suppression.
  - **Mob Defense Attorney *(Elite Dirty Mirror / Consigliere, 10 AM – 6 PM)***: Cash-only underworld consigliere gated by Slumlord, Shark Developer, Crooked Accountant, Cartel, Strip-Mall, or `\$25k` earned / `2+` fronts. Offers cash Federal docket fixes (`-16` / `-38`), **Suppress Evidence** (`-25` detective pressure, wipes open theft trails, `-15` heat), fast crew springs (`\$800`), **Consigliere Retainer** (`-25%` fines, `-20%` bribe costs, `-35%` crew rat odds), and bridges to **Crooked Accountant**, **District Sergeant**, and **Tier 2/3 Brokers**.
  - **Clean vs. Dirty Web Friction**: Retaining the **Mob Defense Attorney** clashes with the **White-Shoe Attorney**, **Private Banker**, and **Block Stewards** until cancelled.

## 0.91.0

- **Financial Specialists: Private Banker (Clean) & Crooked Accountant (Dirty)** ([finance.ts](file:///c:/Games/Justle-Gemini/src/sim/finance.ts), [game/finance.ts](file:///c:/Games/Justle-Gemini/src/game/finance.ts), [ui/finance.ts](file:///c:/Games/Justle-Gemini/src/ui/finance.ts), [owners.ts](file:///c:/Games/Justle-Gemini/src/sim/owners.ts)):
  - **Private Banker *(Clean Wealth Manager, 9 AM – 5 PM)***: Gated by clean introduction (Old Money, Block Steward, Hotel Manager, Jeweler, Bookkeeper past, or `\$10k` clean bank) and refuses clients with Federal file `>= 25` or an active warrant. Offers **low-interest clean bridge loans** (`\$5k–\$30k` into `state.bank`, 8% -> 5% at 16+ trust), **Preferred Client Retainer** (`+45%` daily bank deposit cap, `+8%` clean shop income, `-8%` property buyout cost), **Tax-Lien & Compliance Intel**, and **Old Money velvet-rope introductions** (`16+` trust).
  - **Crooked Accountant *(Dirty Shell-Company Fixer, 10 AM – 6 PM)***: Gated by underground intro (Slumlord, Shark Developer, Laundromat/Print/Pawn, Cartel, Bookkeeper past, or `\$10k` earned / owning a front). Offers **Shell-LLC Bulk Laundering** (`\$2.5k–\$15k` cash into clean bank in 2 days at 15% -> 9% fee with minimal Fed exposure), **Fast Cash Juice Loans** (`\$4k–\$10k` dirty cash, 18% -> 14%), **Cooked Books Retainer** (`+30%` front laundering capacity, `-15%` owned-property heat), **Federal Paper-Trail Scrub** (`-12` Fed file at 18+ trust), **Federal Audit Exposure Scans**, and **Shark Developer + Tier 2 Broker intros**.
  - **Real Trade-Offs & Cross-Web Friction**:
    - **Clean vs Dirty Rivalry**: Retaining **Cooked Books** blocks **Private Banker** preferred status/loans and freezes out **Block Stewards** until cancelled.
    - **Marked Heist Bills**: Trying to push marked bank-heist bills through the Crooked Accountant spooks them into a 4-day lockout (`-8` trust).
    - **Default Fallout**: Defaulting on a Private Banker loan slashes bank deposit cap (`-40%`) and leaks `-10` trust to **Old Money & Block Stewards**; defaulting on a Crooked Accountant juice loan spikes district heat (`+12`) and sours **Shark Developers & Slumlords** (`-10` trust).

## 0.90.13

- **Property Owner Cross-Networking Web, Archetype Specialization & Velvet-Rope Gating** ([owners.ts](file:///c:/Games/Justle-Gemini/src/sim/owners.ts), [ui/owners.ts](file:///c:/Games/Justle-Gemini/src/ui/owners.ts), [ui/cartel.ts](file:///c:/Games/Justle-Gemini/src/ui/cartel.ts), [ui/storage.ts](file:///c:/Games/Justle-Gemini/src/ui/storage.ts), [tenants.ts](file:///c:/Games/Justle-Gemini/src/world/tenants.ts)):
  - **Cut-Rate Slumlord (Counterfeiting & Hustler Hub)**: Specializes in rough/industrial/print lots; bridges directly into **Wholesale** (`Dry goods wholesale` / `Trade supply` for `ink`, `paper`, `cards`, `dtgink`, `tees`), local **Print Shops** (`+8` trust toward `Fine printing` plates), **`paperjam` Forgers** at the Gaming Den, **County Bikers**, crooked precinct sergeants, and Tier 1/2 brokers.
  - **Block Steward (Anti-Flash, Clean-Record Community Activist)**: Refuses to deal if **Flash >= 35** (encouraging *Dress Down*), **district heat >= 25**, or **Federal file >= 20**. Refuses `crooked`/`hardnosed`/`connected` politicians and rallies grassroots candidates (`folksy`/`green`/`stickler`/`steady`) for `+8%`. Unlocks block-wide tenant vouches (`+5` trust to all tenants), clean character references (`-14` heat, `-12` detective interest, `+6` County Sheriff trust), and formal **Letters of Introduction to Old Money**.
  - **Shark Developer (90s Office/Tech-Startup & Logistics Hub)**: Prioritizes multi-floor office buildings & tech/commercial lots (added 90s dot-com/tech firms to [tenants.ts](file:///c:/Games/Justle-Gemini/src/world/tenants.ts)). Rewards crew repair dispatches (`+3` bonus trust). Bridges into the **Longshoremen's Hall** (`vouchHall` + `+8` trust) & Dockmaster (`+6` trust), **Black-Hat Hacker Broker** + **`nullpigeon` / `dialtone`** Gaming Den hustle crews, Tier 2 City Broker, and formal **Old Money introductions** (`$5k+` clean bank).
  - **Old-Money Billionaire (Velvet-Rope Endgame Hub)**: Gated behind a strict ladder—requires a formal introduction (from a Shark Developer, Block Steward, Hotel Manager, Jeweler, or Glint Salt contact) **or** self-made standing (`$25,000+` clean bank & `3+` owned fronts) with no Federal indictment. Specializes in **Tier 3 High-Roller Broker** intros, **City Hall Kingmaking** (`+4` direct Council Influence & `+9%` poll push), **Downtown Jewelers** (`+12` trust for gold bars & `Stone setting`), **Hotel Managers** (`+12`), **County Sheriff / Bootlegging Family**, and **30% Prime Foreclosures**.
  - **Inbound Specialist Referrals**: Wired two-way referrals from **Tenant Shopkeepers**, **Print Shops**, **Chop Shops**, **Jewelry Stores**, **Storage Keeper**, **Dockmaster / Station Master**, **Hotel Managers**, and **Brick / Glint Cartel Contacts** directly into the Property Owner web.

## 0.90.12

- **Property Owner Personalities & Principle Archetypes** ([owners.ts](file:///c:/Games/Justle-Gemini/src/sim/owners.ts), [game/owners.ts](file:///c:/Games/Justle-Gemini/src/game/owners.ts), [ui/owners.ts](file:///c:/Games/Justle-Gemini/src/ui/owners.ts)):
  - Added 4 distinct Property Owner archetypes with unique 3D attire, dialogue voices, daily catch-up bonuses, tailored gifts, and principle-driven bridge rules:
    - **Old-money landlord**: Measured & image-conscious—rewards clean clothes (`+1` chat bonus) and spotless 3-star repairs (`+3` craft bonus), requires clean clothes for wine gifts (\$150), excels at hotels/politics/high-roller brokers & clean-front heat cooling (`-15`).
    - **Cut-rate slumlord**: Cynical & tight-fisted—accepts cheap under-the-table cash (\$100), refuses uptown hotel intros, excels at crooked precinct sergeant intros (`15+` trust, `+10` sergeant trust) and distressed property deals.
    - **Block steward**: Old-school local owner—nudges tenant trust (`+1`) on daily chats, modest block gifts (\$80), refuses information broker intros, excels at tenant vouches (`10+` trust) and ward politics.
    - **Shark developer**: Fast-talking 90s speculator—respects bankroll (`+1` chat bonus at \$5k+ banked), power-lunch gifts (\$200), excels at Tier 2/3 brokers (`15+` trust) and ward campaigns (`+8%` poll boost).

## 0.90.11

- **Property Owners, Expanded Repair Mini-Games, Tool Buff Gear & Crew Repair Dispatch** ([owners.ts](file:///c:/Games/Justle-Gemini/src/sim/owners.ts), [game/owners.ts](file:///c:/Games/Justle-Gemini/src/game/owners.ts), [ui/owners.ts](file:///c:/Games/Justle-Gemini/src/ui/owners.ts), [handyRules.ts](file:///c:/Games/Justle-Gemini/src/game/handyRules.ts), [handy.ts](file:///c:/Games/Justle-Gemini/src/ui/handy.ts), [pests.ts](file:///c:/Games/Justle-Gemini/src/sim/pests.ts), [sim.ts](file:///c:/Games/Justle-Gemini/src/sim/sim.ts)):
  - **No Automatic Daily Pest Calls**: Removed the fixed daily pest call board from [pests.ts](file:///c:/Games/Justle-Gemini/src/sim/pests.ts); pest control is now offered organically as `pest` ped jobs by infested shopkeepers and property owners (while walk-in spraying and crew dispatch for accepted pest jobs still work).
  - **3 New Repair Mini-Games & Severity Scaling**: Added **Flickering neon sign** (`sign`), **Seized AC unit** (`ac`), and **Broken shop cooler** (`cooler`) to the `Handy` repair mini-game suite (9 total). Repairs now scale by **damage severity** (`Light` / `Moderate` / `Severe`), tightening target bands and speeding up gauges/heat at higher severities.
  - **Handyman Buff Gear**: Added purchasable repair gear at Garden Supply, Corner Stores, Pawn, and Phone shops—**Utility tool belt** (\$110, `+18%` steadiness & `+1` slip), **Insulated multimeter** (\$240, `+22%` electrical/machine steadiness & shock protection), and **Impact driver** (\$320, `+25%` faster bolts/screws/prying, `+15%` structural steadiness & faster crew repairs).
  - **Shopkeeper `fix` Jobs & Crew Dispatch**: Shopkeepers now offer honest `fix` repair jobs (modest pay, zero heat, strong trust). Players can complete repairs by hand or dispatch idle/operator/runner crew members from the owner/crew menu to build an organic neighborhood repair business.
  - **Property Owner Peds & 5 High-Tier Bridges**: Added 1 named Property Owner per district directly linked to their tenant shopkeepers, rotating daily across their buildings (9 AM–6 PM) with fixer-upper jobs (+2 tenant trust on completion). High trust unlocks 5 discreet bridges: **Off-Market Property/Tenant Deals** (12+ trust), **Hotel Manager Intros** (14+), **Ward Politics Polling & Support** (16+), **Tier 2/3 Information Broker Vouches** (18+/26+), and **Back-Channel Precinct Sergeant / Clean-Front Heat Pull** (20+).

## 0.90.10

- **Batch 3 — Cartel Contact Social Depth & New Ped Job Types** ([cartel.ts](file:///c:/Games/Justle-Gemini/src/sim/cartel.ts), [ui/cartel.ts](file:///c:/Games/Justle-Gemini/src/ui/cartel.ts), [sim.ts](file:///c:/Games/Justle-Gemini/src/sim/sim.ts), [ui/missions.ts](file:///c:/Games/Justle-Gemini/src/ui/missions.ts), [markers.ts](file:///c:/Games/Justle-Gemini/src/game/markers.ts), [screens.ts](file:///c:/Games/Justle-Gemini/src/ui/screens.ts)):
  - **Cartel Supplier Gating Bugfix**: Fixed `inLine()` in [cartel.ts](file:///c:/Games/Justle-Gemini/src/sim/cartel.ts) matching rival gang safehouse `cutting`/`dome` machines in `s.furn`, which had been bypassing the Day 10+/14+ cartel supplier gates on Day 1.
  - **Brick & Glint (Sparkle) Contact Social Menus**: Both cartel contacts now display trust & memories and offer daily **Catch up** (`+2` trust with distinct Glint vs Brick dialogue), **Show respect** (`$150` cash, `+6` trust & eases bad blood), **Ask for word on the street** (`8+` trust: reveals unknown district market demand/wealth or precinct heat plus best Sparkle/Brick prices), plus full **Ask for work**, **Bigger jobs**, and **Favors** menus. High trust also unlocks loyalty discounts (`15+` trust) and larger load limits (`25+` trust).
  - **4 New Ped Job Types**: Expanded street/shopkeeper jobs from 3 to 7 by adding **Errand** (pick up a parcel from another shop and bring it back), **Tab** (front `$60–$120` to cover a contact's tab for reimbursement + `$80` profit & goodwill), **Warn** (deliver a street warning to a rival shopkeeper for `$130`), and **Scout** (size up a target shop and report back for `$105`), with full 3D markers and Empire map tracking.

## 0.90.9

- **Batch 2 Visual & Club Interior Polish** ([life.ts](file:///c:/Games/Justle-Gemini/src/game/life.ts), [creatures.ts](file:///c:/Games/Justle-Gemini/src/render/creatures.ts), [interior.ts](file:///c:/Games/Justle-Gemini/src/world/interior.ts), [clubrooms.ts](file:///c:/Games/Justle-Gemini/src/interiors/rooms/clubrooms.ts), [clublayout.ts](file:///c:/Games/Justle-Gemini/src/interiors/rooms/clublayout.ts)):
  - **Street Preacher & Tourist Hand Rigs**: Replaced the pistol-aim pose with dedicated two-hand IK grips (`HANDS_ON.horn` and `HANDS_ON.camera`). Street preachers and protest organizers now grip the bullhorn handle up to their mouth while gesturing with their free hand; tourists now hold their camera with both hands at eye level (with viewfinder and shutter detail).
  - **Club Exterior Bathroom Door & Wall-Clipping Fix**: Removed the duplicate exterior corridor/passage doors on large clubs (`bigClub`) that opened directly through the washroom wall into the stalls, and clamped standard club entrance doors clear of the washroom footprint.
  - **Club Interior Geometry Polish**: Inset washroom and VIP room partition walls/tiles slightly from outer walls to prevent Z-fighting, made club wall trim/pilasters/sconces/light bars skip doorways and washroom walls, and kept club entrance staff clear of walls.

## 0.90.8

- **Hotfix & Batch 1 Polish** ([security.ts](file:///c:/Games/Justle-Gemini/src/render/security.ts), [main.ts](file:///c:/Games/Justle-Gemini/src/main.ts), [needs.ts](file:///c:/Games/Justle-Gemini/src/sim/needs.ts), [mepage.ts](file:///c:/Games/Justle-Gemini/src/ui/mepage.ts), [infra.ts](file:///c:/Games/Justle-Gemini/src/sim/infra.ts), [map.ts](file:///c:/Games/Justle-Gemini/src/ui/map.ts), [bigmap.ts](file:///c:/Games/Justle-Gemini/src/ui/bigmap.ts), [hud.ts](file:///c:/Games/Justle-Gemini/src/ui/hud.ts)):
  - **Shop Camera Destroy Crash & 95% Load Hang Fix**: Fixed a null dereference in `SecurityView.update` when a shop's security camera was destroyed (`s.camera === null`), which crashed on smash and also hung the loading screen at 95% when reloading a save near a smashed camera. Wrapped initial startup `prepare()` / `draw()` in error guards so a render exception can never stall the loader.
  - **No Free "Call Your Car" Repairs**: Calling your car from the Me / You menu now delivers it as-is for the flat valet fee instead of repairing damage—preserving body shops and garages.
  - **District Names on Forensic Notices**: Overnight police forensic notifications (prints, blood/casings, security tapes) now name the specific district(s) involved.
  - **Corner Crew Territory Color**: Added a distinct greyish turf color & hatch (`#9ea4ad`) on the minimap, full map, turf legend, lot hover cards, and HUD for blocks held by corner crews.

## 0.90.7

- **Multi-Slot, Crash-Resilient Save System** ([saves.ts](file:///c:/Games/Justle-Gemini/src/sim/saves.ts), [main.ts](file:///c:/Games/Justle-Gemini/src/main.ts), [menu.ts](file:///c:/Games/Justle-Gemini/src/ui/menu.ts), [screens.ts](file:///c:/Games/Justle-Gemini/src/ui/screens.ts), [main.cjs](file:///c:/Games/Justle-Gemini/desktop/main.cjs), [preload.cjs](file:///c:/Games/Justle-Gemini/desktop/preload.cjs)):
  - **Separate Saved Games**: New games now create their own independent save slot with a custom name instead of overwriting your existing save, and existing `justle-save-4` saves automatically migrate on first launch.
  - **CTD Corruption Protection**: Every save is validated before writing, wrapped in a checksummed envelope, and paired with a rolling backup (`.bak`) that automatically recovers if the primary save is truncated or damaged. On the desktop app, saves write atomically to disk (`%APPDATA%\Justle\saves\`) via temp file → `fsync` → rename instead of relying on Chromium LevelDB.
  - **Load Game & In-Game Save Controls**: Added a **Saved games** screen on the title menu (Load, Load/Recover backup, Rename, Export/Import `.justle.json`, Delete) and **Save now**, **Save as new copy**, and **Rename** controls under Phone → Settings & Quit.

## 0.90.6

- **Phone Menu Fog-of-War & Immersion Sweep** ([worldpage.ts](file:///c:/Games/Justle-Gemini/src/ui/worldpage.ts), [smuggling.ts](file:///c:/Games/Justle-Gemini/src/ui/smuggling.ts), [detective.ts](file:///c:/Games/Justle-Gemini/src/ui/detective.ts), [feds.ts](file:///c:/Games/Justle-Gemini/src/ui/feds.ts)):
  - **Detectives on Phone**: Removed remote detective assassination buttons (with exact `%` hit odds), removed live GPS detective tracking from the phone, removed the meta `"How many work this city"` toggle from the City phone page, and gated gang-focus/payroll notes behind known gangs & uncovered motives.
  - **Smuggling Fog of War**: Hidden smuggling contact names until you meet them or open their lane, and masked unknown rival gang turf names as `Rival turf`.
  - **Precinct & Feds Fog of War**: Masked gang-paid precinct labels until you've met that sergeant, and masked unknown gang names on federal case files as `Unidentified outfit`.

## 0.90.5

- **Phone Rivals Fog-of-War & Immersion Fix** ([worldpage.ts](file:///c:/Games/Justle-Gemini/src/ui/worldpage.ts), [rivals.ts](file:///c:/Games/Justle-Gemini/src/ui/rivals.ts)):
  - Removed the remote **Murder board →** button from the phone—the Murder Board, gang dossiers, heists, arms shipments, and exile plotting are now accessed exclusively at the physical **corkboard** in your safehouse.
  - Removed the remote **What they think →** menu, remote corner-pay/cut toggles, **City Rankings** financial spoilers, and un-earned shop/corner/anger/boss-name leaks from the phone's Rivals menus so fog of war and in-person social trust are preserved.

## 0.90.4

- **Hotfixes** ([cartel.ts](file:///c:/Games/Justle-Gemini/src/sim/cartel.ts), [variety.ts](file:///c:/Games/Justle-Gemini/src/world/variety.ts), [life.ts](file:///c:/Games/Justle-Gemini/src/game/life.ts)):
  - **Better Cartel Supplier Gating**: The **Brick supplier** now requires Day `10+`, `\$12,000+` earned, `2+` active corner pitches, and `2+` crew members (was `\$2,500` + `1` pitch); the **Glint salt (Sparkle) contact** now requires Day `14+`, `\$20,000+` earned, `2+` non-home properties (or a club + another property), and `3+` crew members (was `\$5,000` + `1` shop).
  - **Grounded Dock & Industrial Loaders**: Loaders no longer spawn at arbitrary industrial block centers or pop boxes out of thin air—they now only spawn along verified clear lanes anchored between real **pallets** and **crate stacks** (`4.4 m` apart), turning to load/unload at the physical stacks at each end.

## 0.90.3

- **Hotfixes** ([vendor.ts](file:///c:/Games/Justle-Gemini/src/ui/vendor.ts), [life.ts](file:///c:/Games/Justle-Gemini/src/game/life.ts), [data.ts](file:///c:/Games/Justle-Gemini/src/sim/data.ts), [bigmap.ts](file:///c:/Games/Justle-Gemini/src/ui/bigmap.ts), [discover.ts](file:///c:/Games/Justle-Gemini/src/game/discover.ts), [politics.ts](file:///c:/Games/Justle-Gemini/src/ui/politics.ts), [craft.ts](file:///c:/Games/Justle-Gemini/src/game/craft.ts), [game.ts](file:///c:/Games/Justle-Gemini/src/game/game.ts)):
  - **Street Stand Vendors**: Street food carts, food trucks, sidewalk stands, perfume oil tables, and newsstands now open compact limited-stock shop menus instead of only showing a one-line toast.
  - **Empty Bottles**: Empty bottles (`empties`) are now normal pocketable items (`pocket: true`, crate size `24`) that can be pocketed, split on racks, and carried like water bottles.
  - **Car Lots on the Map**: Used car lots, mid-range dealerships, and luxury showrooms now appear on the full map with distinct markers, names, and hover cards.
  - **Sergeant Reveal Fix**: Simply walking or driving past patrol officers no longer reveals the precinct sergeant—sergeants are revealed when you talk to an officer/sergeant, get wanted, or buy precinct intel.
  - **Tapwater Sink Radius**: Filling empty bottles with tap water now anchors to the actual 3D sink/basin fixture (`1.6 m` radius) instead of triggering anywhere in the room.
  - **Wall Occlusion on Interactions**: Aiming at targets now checks line-of-sight against solid walls so you can no longer interact with furniture, crates, or people through walls.

## 0.90.2

- **Weapons & War Tactics — Part 3: Rival Gang Arms Shipments & War Tactics** ([gangops.ts](file:///c:/Games/Justle-Gemini/src/sim/gangops.ts), [raid.ts](file:///c:/Games/Justle-Gemini/src/game/raid.ts), [brokers.ts](file:///c:/Games/Justle-Gemini/src/sim/brokers.ts), [board.ts](file:///c:/Games/Justle-Gemini/src/ui/board.ts), [rivals.ts](file:///c:/Games/Justle-Gemini/src/ui/rivals.ts)):
  - **Rival Gang Arms Shipments**: Gangs with a living **Armorer** now schedule 2-day illegal arms drops (`4–7` handguns + a Principle heavy weapon) that upgrade their members if left alone. Uncover them via informants, known gang ops, or Broker intel (`buyGangWord`).
  - **Hijack & Police Tip-Off Counterplay**: From the **Murder Board** or **Rivals** page, you can **Hijack** an incoming shipment (`$250` prep) to steal the handguns onto your racks, claim the heavy weapon + ammo, and starve the gang's arms supply for `5` days—or **Tip off the police** (free) so cops seize the drop, starve their supply, and spike their Federal file.
  - **Tactical Raid & War Squad Roles**: Convoy raids now deploy structured squads—tough **Enforcers** (`115 HP`, Principle heavy weapons), fast **Breachers** (shotguns/machetes), and **Shooters**—and visibly **degrade** into cheap snub leaders and street-melee **Scrappers** whenever their Armorer is dead or their arms supply is starved.

## 0.90.1

- **Weapons & War Tactics — Part 2: Physical Crew Arming & Street Concealment Rules** ([grade.ts](file:///c:/Games/Justle-Gemini/src/sim/grade.ts), [ui/grade.ts](file:///c:/Games/Justle-Gemini/src/ui/grade.ts), [breaking.ts](file:///c:/Games/Justle-Gemini/src/game/breaking.ts)):
  - **Physical Crew Arming from Gun Stock**: Guards can now be issued pistols directly from your physical `guns` crate stock (in your hands, at their post, or on your home racks) via the guard kit menu, and returning a duplicate handgun stores it back into `guns` stock instead of discarding it.
  - **Weapon-Tier Guard Combat Scaling**: Guard combat effectiveness now scales by the tier of weapon they carry (`1.85x` for long guns & `.357 Magnum`, `1.6x` for handguns, `1.35x` for machete/crowbar, `1.25x` for bat/blade).
  - **Long-Gun Open-Carry & Weapon Stashing**: Carrying a long gun (`shotgun`, `smg`, `rifle`, `carbine`) on foot outdoors is now visible even when holstered/slung—drawing police Wanted response (`26 m` drawn / `18 m` slung) and civilian panic (`12 m` drawn / `8 m` slung). You can now stow and retrieve weapons in your **car trunk** or on **property storage racks** to walk the streets clean.
  - **Uncovered Handgun Crate Heat**: Carrying an uncovered crate of `guns` in view of a patrol officer now triggers immediate Wanted escalation, and unattended loose `guns` crates confiscated outdoors draw double district heat (`+12`) and `2x` Federal contraband weight.

## 0.90.0

- **Weapons & War Tactics — Part 1: Expanded Arsenal, True NPC Weapon Physics & County Hardware** ([arms.ts](file:///c:/Games/Justle-Gemini/src/sim/arms.ts), [held.ts](file:///c:/Games/Justle-Gemini/src/render/held.ts), [ballistics.ts](file:///c:/Games/Justle-Gemini/src/game/ballistics.ts), [actors.ts](file:///c:/Games/Justle-Gemini/src/game/actors.ts), [county.ts](file:///c:/Games/Justle-Gemini/src/sim/county.ts)):
  - **New Weapons**: Added **Machete** (fast, heavy street blade), **.357 Magnum** (high-impact revolver), and **Assault Carbine** (automatic war rifle) with 3D first-person viewmodels, HUD icons, and ballistics profiles.
  - **True NPC Weapon Combat & Police/Fed Escalation**: NPCs now fight with their real weapon speed, reach, range, and damage—shotguns fire damaging multi-pellet spreads at close range, rifles/carbines reach out to 36 m, patrol cops escalate to shotguns/carbines at Wanted 4+, and Federal agents deploy with carbines/SMGs.
  - **Principle-Based Gang Arsenals**: Rival gangs arm recruits and rearm according to their Boss's Principle (`Old-school`, `Money talks`, `Clean fronts`, `Keep the block`), falling back to street melee (`bat`, `crowbar`, `blade`, `machete`) when their Armorer is down.
  - **County Biker Hardware**: Paying weekly dues to the county biker club now unlocks heavy weapons (`machete`, `magnum`, `shotgun`, `smg`, `carbine`), ammo boxes, and bulk **handgun crates**.

## 0.89.0

- **Dynasty Goals — Corner Crew Satellites & Gang Rebuilding Posture** ([rivals.ts](file:///c:/Games/Justle-Gemini/src/sim/rivals.ts), [gangops.ts](file:///c:/Games/Justle-Gemini/src/sim/gangops.ts), [ui/rivals.ts](file:///c:/Games/Justle-Gemini/src/ui/rivals.ts), [worldpage.ts](file:///c:/Games/Justle-Gemini/src/ui/worldpage.ts)):
  - **Vassalizing Corner Crews**: Instead of only ousting bordering corner crews, rival gangs can now take independent corner crews under their wing as **satellite crews** (`patron`), receiving daily tribute (`+$75/day`) and corner influence. You can **Poach them away (\$450 + 10 trust)** when talking to their boss on the street.
  - **Rebuilding & Rearming Posture**: When a gang loses key leadership (`Enforcer`, `Operator`, or `Runner`) or drops to `<= 3` members, it shifts into **Rebuilding & rearming**—pausing offensive raids and border clashes, boosting recruitment (`2.2x`), buying pistols for unarmed members, and proactively offering peace sit-downs if hurting.

## 0.88.1

- **Signature Detective & Gang Leader Outfits (PR 281)**:
  - City detectives now dress for their motives, and gang bosses and right hands wear distinct outfits based on their personal codes, with three cuts and three palettes per role and code ([signatureLooks.ts](file:///c:/Games/Justle-Gemini/src/render/signatureLooks.ts)).
- **Car Lot Windshield Price Sign Fix** ([carlots.ts](file:///c:/Games/Justle-Gemini/src/render/carlots.ts)):
  - Removed the windshield sale-price sign from beaters the player has already bought—windshield price tags now only appear on cars actively for sale on a lot.

## 0.88.0

- **Heat & Fed Survival Posture** ([gangops.ts](file:///c:/Games/Justle-Gemini/src/sim/gangops.ts), [rivals.ts](file:///c:/Games/Justle-Gemini/src/sim/rivals.ts)):
  - When a rival gang's Federal file climbs past `58` (or `50` for `Clean fronts` / `Careful` bosses), they switch into **Laying Low** posture—pausing raids and border clashes, slowing production, and laundering `gangCash` to cool down their Fed file.
  - Cornered `Money talks` / `Hothead` gangs may try to **deflect heat** by leaking tips on rival gangs (or a hostile player's local district) to pull heat off their own back.
- **Active Gang Heists & Scores with Player Counterplay** ([gangops.ts](file:///c:/Games/Justle-Gemini/src/sim/gangops.ts), [board.ts](file:///c:/Games/Justle-Gemini/src/ui/board.ts), [worldpage.ts](file:///c:/Games/Justle-Gemini/src/ui/worldpage.ts), [ui/rivals.ts](file:///c:/Games/Justle-Gemini/src/ui/rivals.ts)):
  - Cash-strapped or aggressive rival gangs now stage **2-day heists** (`bank job`, `dock shipment hijack`, or `rival safehouse raid`).
  - Once you uncover word of a heist (via your informant, Murder Board intel, or knowing their operations), you can choose how to play it: **Tip off the police** (gang walks into a sting and members get locked up), **Ambush & steal the score (\$300 prep)** to pocket 65% of the take, or **Partner 50/50** to split the payout and build goodwill.

## 0.87.0

- **Institutional Capture — Rival Gangs in City Hall & Precincts** ([politics.ts](file:///c:/Games/Justle-Gemini/src/sim/politics.ts), [precinct.ts](file:///c:/Games/Justle-Gemini/src/sim/precinct.ts), [ui/politics.ts](file:///c:/Games/Justle-Gemini/src/ui/politics.ts), [worldpage.ts](file:///c:/Games/Justle-Gemini/src/ui/worldpage.ts)):
  - **Gang-Backed Ward Elections**: Rich rival gangs now nominate and fund candidates in their ward elections, spending `gangCash` to swing polls daily and capturing council seats (`gangSeat`) if their candidate wins. Gang-controlled seats are shown on the City & Ward pages so you can out-campaign them or starve their cash flow.
  - **Precinct Sergeant Payroll**: Rich gangs (`Clean fronts` & `Old-school` first) can put district sergeants on a 7-day payroll (`gangDeal`), shielding their storefronts from raids and raising your bribe cost by `+35%` until you **Outbid the gang** to take the precinct back.
- **Underboss Prison-Release Splinter Trigger** ([gangops.ts](file:///c:/Games/Justle-Gemini/src/sim/gangops.ts)):
  - If a gang's Right Hand is jailed and comes home from prison with clashing principles or high friction (`40%+`), they immediately walk out to start their own splinter Corner Crew.

## 0.86.5

- **Physical Gang Production Machines, Principle Offenses & Heat/Demand Scaling** ([gangops.ts](file:///c:/Games/Justle-Gemini/src/sim/gangops.ts), [breaking.ts](file:///c:/Games/Justle-Gemini/src/sim/breaking.ts), [corners.ts](file:///c:/Games/Justle-Gemini/src/sim/corners.ts), [sim.ts](file:///c:/Games/Justle-Gemini/src/sim/sim.ts)):
  - **Physical Safehouse Machines**: Rival gang safehouses now physically spawn their active racket's 3D machines (`planter`, `still`, `press`, `lab`, `printer`, `cutting`, `dome`). Smashing them shuts down that racket for 3 days, destroys half its stock, spikes internal friction, and triggers crooked-detective retaliation if the gang has one on payroll.
  - **Principle Offense Reactions**: Selling hard drugs (`brick`, `chip`, `sparkle`) on an `Old-school` or `Keep the block` gang's turf—or wrecking a shop in a `Keep the block` ward—now triggers gang hostility, boss memory, crooked-detective retaliation, and local shopkeeper trust loss.
  - **District Heat & Demand Scaling**: Gang racket sales now scale down under high district heat (up to `-65%`) and respond to district wealth/demand, while booming illegal production in hot districts feeds local heat and gang Federal files.

## 0.86.4

- **Tiered Equipment 3D Models (PR 280)**:
  - Circuit Shack and SupplyNet 98 equipment now looks distinct at each tier, from patched budget machines with analog gauges and salvaged switches to sleek industrial cabinets. Computers progress from bulky CRTs to flat panels and curved silver workstations.
- **City Detective Personality Dialogue Voices** ([detectiveflavor.ts](file:///c:/Games/Justle-Gemini/src/sim/detectiveflavor.ts), [detective.ts](file:///c:/Games/Justle-Gemini/src/sim/detective.ts), [ui/detective.ts](file:///c:/Games/Justle-Gemini/src/ui/detective.ts)):
  - **On the take**: Alonzo (*Training Day*) — charismatic, street-smart, sinister cop with a smooth smile and violence underneath.
  - **Crusader**: Clean-cut, college-educated, lawful-good Captain America — articulate, principled, strictly by the book.
  - **Climber**: Axel Foley × Tony Stark — flashy, cocky, witty playboy chasing headlines and cameras.
  - **Runs their own crew**: Dirty Harry / militant anti-hero — gruff, clipped, no-nonsense military command style.

## 0.86.3

- **City Detective ↔ Rival Gang Integration** ([detective.ts](file:///c:/Games/Justle-Gemini/src/sim/detective.ts), [ui/detective.ts](file:///c:/Games/Justle-Gemini/src/ui/detective.ts)):
  - **Climber & Crusader Arrests**: Giving a Climber or Crusader detective real intel (a gang's safehouse lair or active rackets) via `Tell them about...` now triggers an actual **arrest** of that gang's Boss or operations leader—directly kicking off the **Acting Boss → Principle Shift → Exiled Boss** loop.
  - **Snitch Stings**: You can now **Hand over your flipped informant** inside a rival gang to a Crusader or Climber detective to trigger a major sting (locking up their Boss + ops staff, spiking their Fed file, and clearing detective pressure on you).
  - **Crusader Beat Focus**: Crusader & Climber detectives split their attention toward loud hard-drug gangs or outfits with police snitches—easing pressure on you while actively pinching rival members.
  - **Crooked Detectives on Gang Payroll**: Rich `Clean fronts` and `Old-school` gangs can put `On the take` / `Runs their own crew` detectives on payroll. Hitting that gang causes their detective to lean harder on you, and you can **Outbid the gang (\$600)** to break their protection and gain hard proof.

## 0.86.2

- **Personality-Driven Gang Dialogue Flavor** ([gangflavor.ts](file:///c:/Games/Justle-Gemini/src/sim/gangflavor.ts)):
  - Added tailored dialogue lines based on **Principle** (`Old-school`, `Money talks`, `Clean fronts`, `Keep the block`), **Temper** (`Hothead`, `Greedy`, `Careful`, `Proud`), and **Weakness** (`Greedy`, `Coward`, disgruntled high-friction insider) across exiled Boss/Underboss street pitches, comeback replies, sell-out responses, informant flipping, daily snitch tips, and Boss sit-down table quotes.

## 0.86.1

- **Boss vs. Underboss Friction & Internal Power Struggles**:
  - Each gang tracks internal **Friction (`0–100%`)** driven by clashing Boss/Underboss principles, stalled supply chains, and high Federal heat.
  - At `40%+` (*Grumbling*), turning the Underboss becomes 35% cheaper with `+20%` higher odds; at `70%+` (*Power struggle*), operations lose efficiency and the gang can erupt into an **autonomous Underboss coup** or a **paranoid Boss exiling the Underboss**.
- **Arrested Boss → Acting Boss → Exiled Boss / Underboss Splinter Crews**:
  - When a Boss is jailed, their Right Hand steps up as **Acting Boss** and shifts the gang's active rackets to their own Principle.
  - When the Boss returns from jail, a clashing Acting Boss refuses to step down and **exiles the Old Boss**—who organically spawns a **new splinter Corner Crew** in the city. Paranoid Bosses can likewise exile their Underboss into a splinter crew.
  - On the **Murder Board**, you can **Back their comeback (\$1,200)** to restore them as Boss and earn their loyalty, or **Sell them out (+\$800)** to win goodwill with the current Boss.
- **Rival Gang & Crew Snitches**:
  - Vulnerable rival members (`greedy`, `coward`, jailed, or in high-friction gangs) can flip into **police/Fed snitches** (spiking their gang's Federal file until caught and executed) or be **flipped as your informant** directly from the Murder Board—uncovering their lair, codes, rackets, and feeding live intel.
  - Symmetric crew snitch weighting: low-trust, injured, or recently arrested crew members are now far more likely to flip to the Feds.

## 0.86.0

- **Boss & Underboss Principles (Code of Conduct)**:
  - Every gang's Boss and Right Hand (Underboss) now carry an independent **Principle** (`Old-school`, `Money talks`, `Clean fronts`, `Keep the block`) governing which rackets they will run and what lines they refuse to cross.
  - When a Boss falls and the Right Hand takes over, the gang's active principles and production chains pivot to match the new Boss's code.
- **Autonomous Gang Production Chains & Operations Roles**:
  - Rival gangs now autonomously invest `gangCash` into real production chains (`Weed grow`, `Moonshine still`, `Counterfeit clothes`, `Burner phones`, `Printed bills`, `Brick cutting`, `Sparkle lab`), produce stock daily, move real inventory into their controlled storefronts and safehouses, and earn revenue from selling it.
  - Added 3 new operations roles to the **Murder Board** ([board.ts](file:///c:/Games/Justle-Gemini/src/ui/board.ts)): **Manager** (efficiency), **Operator** (runs production), and **Runner** (distributes stock to shops & corners). Taking out any of these roles directly stalls or chokes the rival gang's economy.
  - Added a **Racket & Code** intel section on the Murder Board and Rivals cards showing each gang's Boss/Underboss principles, active rackets, and live operations status once uncovered.

## 0.85.3

- **Symmetric Crime Scenes & Forensic Escalation for Rival Gangs & Corner Crews**:
  - **Rival Gangs**: Gang-on-gang storefront clashes, fatal hits, violent corner oustings, and raids on your shops now mark the target building as an **active crime scene** (posting investigating officers outside), drop physical **blood & casing traces**, raise **local district heat** for the block, and spike that rival gang's **Federal file (`gangFiles`)**—without falsely blaming the player's detective or Federal case.
  - **Corner Crews**: Dispatched corner-crew hits, robberies, bust-ups, and loud scores now mark active crime scenes, drop physical traces, raise local heat and City Detective pressure, and feed a discounted buffer weight into your 3-day Federal `violence` / `damage` window when loud or traced back to you.

## 0.85.2

- **Tiered Forensic Escalation (Local Heat -> City Detective -> Strict Federal Thresholds)**:
  - Routine break-in forensics (uncleaned fingerprints and single unwiped shop CCTV DVRs) no longer add directly to the Federal file. Instead, they raise **local district heat**, post **crime-scene police officers**, and feed pressure directly into the **City Detective** covering that district.
  - **Strict Federal Escalation (3-day rolling window)**: Federal agents now only step in when serious federal-grade patterns spike within a short 3-day window—**murders / shootings / blood & casings**, **severe multi-site property destruction sprees**, or **heavy contraband volume / seizures**—without waiting for district heat to reach 100.
  - Downed targets (non-muggers) now drop physical **blood traces** at the scene and count toward the rolling violence window; smashed shop fixtures and outdoor contraband confiscations feed the rolling property-damage and contraband windows instead of adding instant Fed points.

## 0.85.1

- **Crate Covers (`tarp`) for Concealing Contraband**:
  - Added pocketable **Crate covers** ($18 at Corner stores & Garden supply) that you can drape over a carried crate or hand-truck crate (from Pockets or the `Cover` button on the Me screen).
  - Covered crates render as plain wrapped cartons, are hidden from police drones and Fed surveillance cameras, and dramatically reduce patrol cop detection (officers only have a small close-range inspection chance instead of instant suspicion).
- **Active Crime Scene Police Presence**:
  - Alarms, loud breaker/DVR smashes, and overnight forensics now mark the building as an active crime scene for 10–12 hours, posting **2 investigating police officers** outside the entrance.
  - Returning to an active crime scene draws warnings from the officers; lingering, trespassing back inside, or showing up masked / carrying uncovered contraband escalates straight into a police response.
- **Physical Pocketable Tactical Gear**: masks, bulletproof vests, and gloves now work identically to jewelry—taking them off puts them in your pockets so you can stash them on racks or inside safes.

## 0.85.0

- **Physical Building Breakers & *Circuit Bypass* Mini-Game** (SS13 Milestone Part 1):
  - Added physical **Main Breaker Panels** in every building's basement utility/electrical room (or shop backroom) with **4 difficulty tiers** matching lockpicking (`Old fuse panel`, `Building breaker`, `Commercial switchgear`, `High-security distribution panel`).
  - **Stealth approach**: open the breaker (`E`) and play **Circuit Bypass**—flip each switch off when its load drops into the green safe zone to cut power silently for 8 hours.
  - **Loud approach**: smash the breaker with a **crowbar, bat, or firearm** to blow it out in a shower of sparks—instantly cutting power for 5 hours with no mini-game, at the cost of alerting nearby witnesses/police.
  - Cutting a building's breaker physically takes shop cameras, laser beams, alarm keypads, and key-fob door readers/lifts offline.
- **Forensics, Gloves & Backroom CCTV DVRs with *Tape Degausser* Mini-Game** (SS13 Milestone Part 2):
  - Added a new **`Gloves`** clothing slot (`Work gloves` $25 at Corner/Garden, `Tactical gloves` $120 under the counter at trusted Pawn shops with +15% mini-game steadiness) that prevents leaving fingerprint traces on locks, breakers, and DVRs.
  - Added physical **Backroom CCTV DVRs** in camera-equipped businesses with **4 difficulty tiers** (`VHS tape deck`, `Dual-reel CCTV recorder`, `Digital DVR unit`, `Encrypted security server`). Wipe them silently via the new **Tape Degausser** mini-game (`E`) or smash them loudly with a crowbar/bat to destroy recorded footage.
  - Physical crime-scene traces (fingerprints, spent casings, blood drops) appear in 3D space and can be picked up/wiped (`E`) before overnight forensics feeds them into the Federal case file and district heat.

## 0.84.11

- **Bulletproof Vests (`Armor` slot) & Under-the-Counter Tactical Gear**:
  - Added two bulletproof vests that reduce incoming melee & gunshot damage (stacking with meal buffs), rendered on the Me screen silhouette with a live HUD indicator: **Concealed vest** ($420, `-28%` damage, requires 5+ pawn trust) and **Heavy tactical vest** ($980, `-48%` damage, requires 15+ pawn trust).
  - Moved tactical gear (**Ski mask**, **Tactical balaclava**, **Concealed vest**, and **Heavy tactical vest**) off public shop racks into the **Under the counter** backroom menu at trusted Pawn Shops (alongside guns & ammo), leaving only the basic **Bandana** on normal Streetwear/Pawn racks.

## 0.84.10

- **Stealth Facegear (`Mask` clothing slot)**: added three equippable facemasks sold at Streetwear and Pawn shops (toggleable on/off from the Me screen, rendered on the character silhouette and HUD):
  - **Bandana ($35)**: extends police alarm, witness call, camera spotting, and bank heist response timers by **+25%**.
  - **Ski mask ($95)**: **+45%** police alert/alarm delay, **hides your ID from shop cameras** (no shopkeeper trust penalty), and `-10%` alarm heat.
  - **Tactical balaclava ($240)**: **+65%** police alert/alarm delay, hides ID from cameras, and **-25%** alarm heat.
- **Bank-Only Online Orders**: computer orders across SupplyNet, Circuit Shack, and Seers & Buck (including the camera drone) now charge bank money instead of pocket cash.
- **PSX Web Store Polish**: unified Circuit Shack and Seers & Buck to match SupplyNet's readable PSX pixel font and pinned-header layout, and made the 3-brand logo bars on SupplyNet and Circuit Shack clickable storewide brand switchers.

## 0.84.9

- **SupplyNet 98 Manufacturers & Full Equipment Tier System**: added three distinct industrial/craft brands with pixel-art logos, per-product tier pickers, real simulation scaling, and distinct 3D materials/accents across all SupplyNet production machines, storage racks, safes, safeguards, gambling tables, club gear, and pool hall equipment:
  - **ThriftCraft (Tier 1 · Surplus · 0.7× price)**: cheaper early entry (`0.8×` speed/stakes, `0.75×` rack/safe/safeguard capacity, `+25%` flaw/fire risk) with weathered pale wood, tan surplus steel, and amber lamps.
  - **IronLine (Tier 2 · Commercial · 1.0× price)**: classic shop-grade baseline (default for existing saves).
  - **Sovereign Pro (Tier 3 · Industrial · 2.2× price)**: `1.45×` production speed & venue stakes/draw, `1.5×` rack/safe/club/safeguard capacity (up to 90-unit racks and $30k/45-good safes), `-35%` flaw/fire risk, `-15%` kW draw, with dark walnut/obsidian steel, brass/gold trim, and cyan/emerald indicators.
- Expanded **Circuit Shack**'s 3-tier brands (**ValueByte**, **GateWayz**, **Apex Silicon**) to cover all remaining placeable tech gear (`camera`, `fobdoor`, `scanner`, `duplicator`, `simcheck`, `gamedesk`, `arcade`) with matching 3D tier styling.

## 0.84.8

- **Circuit Shack & 3-Tier Tech Manufacturers**: renamed the tech superstore computer app to **Circuit Shack · BYOPC 99** and added three hardware manufacturers with pixel-art brand logos and per-product tier pickers across all core tech hardware (`computer`, `netrack`, `drives`, `server`, `rig`, `node`, `phonewall`, `burner`, `cooler`):
  - **ValueByte (Budget · 0.7× price)**: 0.75× output/capacity, 8 computer slots, hotter running & higher hack exposure, with yellowed 90s beige 3D models.
  - **GateWayz (Standard · 1.0× price)**: classic baseline stats, 12 computer slots, and classic office grey/beige 3D models (default for existing saves).
  - **Apex Silicon (Pro · 2.2× price)**: 1.55× output, 1.5× cooler/rack/drive capacity, 18 computer slots, -15% kW draw, cooler running & -30% hack exposure, with matte-black anodized 3D workstations, dual LCDs, 3-fan rigs, and cyan/gold LEDs.
- Grow House studio apartment starts now spawn with the compact Twin Oak Bed (`twinbed`) instead of the full-sized bed.

## 0.84.7

- **Macro Center · BYOPC 99**: added a new Micro Center-inspired computer & tech superstore app on the desktop computer, moving all computers, server racks, hard drives, Ledger AI, mining rigs, render nodes, phone walls, disc towers, AI cameras, key fob locks, signal scanners, camera drones, duplicators, SIM checkers, room coolers, LAN desks, and arcade cabinets out of SupplyNet into Macro Center.
- Added ten new placeable 1990s New York apartment furnishings (from PR 279) to Seers & Buck: Denim 3-Seat Sofa, Suede Recliner, Oval Coffee Table, VHS & TV Console (watch the news), Hi-Fi Stereo Rack, Chrome Dinette Table, Jade Vinyl Chair, Torchiere Floor Lamp, Telephone Stand, and Woven Diamond Rug.

## 0.84.6

- **Seers & Buck · HomeDirect 99**: added a new 90s department-store home furnishings app to the desktop computer, complete with satirical Sears-style blue sidebar departments, a `15%* OFF NOTHING` ("ends Thursday") hero banner, and a flaming `DEAL OF THE DAY` box.
- Added eight new placeable apartment furniture pieces (from PR 278), sold through Seers & Buck: Twin Bed (sleepable), Solid-Wood Nightstand, Rail Sofa & Matching Armchair, Channel-Tufted Sofa & Armchair, Ceramic Table Lamp, and Three-Shade Tree Floor Lamp.
- Delayed the city detective's arrival to Day 7+ (earliest pressure Day 9+) so early runs have more breathing room, and randomized radio station selection across interiors, boomboxes, shows, and jukeboxes.

## 0.84.5

- Smaller Found inventory & wearable Backpacks: base `Found` capacity is now 12 (smaller than base `Pockets` 24). Added wearable `Bag` clothing pieces sold at Streetwear and Pawn shops — Canvas backpack (+8 Pockets / +6 Found), Street sling pack (+12 / +10), and Designer backpack (+18 / +16) — shown on the Me screen with straps on the character silhouette.
- Persisted unlocked doors across save reloads: lockpicked, crowbarred, or fob-scanned doors (including basement lockups) now stay unlocked for 3 days in save data instead of relocking on reload.
- Four new procedural music stations: Velvet 99.5 (Late-90s R&B), Pulse 138 (Warehouse Techno), Coastline 104 (Easy Rock), and Blue Note (Smooth Jazz), tunable on car radios and playing in matching shops across the city.
- Business-specific shop owner banter: added trade-specific dialogue lines across all 26 business types (garden supply, diner, bar, barber, pawn, garage, chop shop, gym, tattoo, records, arcade, streetwear, jewelry, print, laundry, corner store, liquor, cycles, gallery, phones, video, clicks, miner, render, gas, check cashing).

## 0.84.4

- Cellar club fixes: NPC clubs and speakeasies now stay closed & locked during daytime hours (no daytime crowd/music) and open in evening/night hours (6 PM–4 AM) with full club ambience, and partitioned cellar club washrooms now have real swinging interior doors.
- District fog of war: `Money` (district wealth) on the map now stays hidden (`Unknown`) until you physically visit or own a place in that district, and `Sells best` (top black-market demand) stays hidden until you sell product there or ask a local ped/shopkeeper (`"What's selling well around here?"`).

## 0.84.3

- Tightened detective intel & leverage: asking shopkeepers about a city detective now requires 20+ trust in that detective's own district (once per day, with odds rather than 100% guarantee unless they know the precinct officer), street rumors cap at 2 of the 3 proof pieces so exposing a crooked detective requires at least 1 piece of hard proof (a payoff, rival detective tip, or Tier 2 Information Broker dossier), and selling rival gang word to a detective now has a 6-day cooldown, smaller pressure drop (-20), and steeper gang hostility (+12).
- Strict district heat fog of war: standing in or owning/renting a place in a district no longer reveals exact police heat—you must meet the precinct officer, get word from a trusted contact, or pay an information broker.
- Grow House & utility polish: basement utility/boiler/laundry/staff sinks and apartment kitchen sinks can now fill empty bottles with tap water (with synthesized faucet/gurgle SFX and water splash/drip particles, also used in the watering mini-game), and yard dirt digging now requires holding a Shovel ($35 at Corner Stores & Garden Supply) with an 8-energy cost.

## 0.84.2

- Emergent breaking, backroom stock & bust-up overhaul: any non-cash crate, shop fixture (with material durability), security camera/alarm, NPC club DJ rig/bar, and placed gambling or club furniture can now be physically smashed. Business backroom stock racks let you pull real stock crates to steal or wreck. Bust-up jobs now track a dollar damage target across fixtures, backroom stock, security devices, and club gear, include NPC clubs and rival-protected shops as targets, and hothead NPCs offer them much sooner and more often.
- Realistic street contraband rules: patrol cops who spot unattended contraband outdoors confiscate it and bump district heat without auto-blaming you (while repeated finds near your property raise Fed attention); ditching contraband right in front of a cop who just saw you carrying it still flags you; loose crates left outdoors risk street theft after 2 hours and are cleared overnight at dawn.
- Early-game Grow House alternatives & fix: fill empty bottles with tap water at apartment bathroom sinks (drains >2× faster, -5% yield and +10% dry weed per pour; pouring bottled water returns empty bottles), clip buds during trimming to trade bonus weed for seed packets (2 clipped buds = 1 seed packet), scoop free yard dirt from parks/fields/woods (-20% yield, higher mold risk), or replant into depleted soil in harvested planters (-25% yield, +18h). Also cleared the old ground-floor "Your place" storefront sign & interior when starting in a studio apartment unit.
- Building entry security & crowbar prying: residential street-side lobby doors are now key-fobbed in nicer neighborhoods (requiring a building fob or fob scanner) or key-locked in other districts, and most back doors are locked from the outside (always open from inside). A crowbar can now force open non-fobbed locked doors instantly at high noise risk (nearby officers hear it immediately and witnesses call police).

## 0.84.1

- Open-ended car sales & private warehouse auctions: generated car lots are no longer bought as a fixed minigame—instead, you can park and list cars for public sale (Fair, +15%, +30%) in any garage, chop shop, or warehouse you own, assign normal crew (runners/managers sell faster, operators repair parked cars, guards protect them), or hold private warehouse auctions (10–35% above market, every 2 days).
- Car lot salesmen (junk lot, used lot, and dealership) now have trust-building interactions (chatting, tipping, and daily supply jobs) that drive haggling discounts instead of relying mainly on style/flash. Damaging a car on a test drive now bills you for repairs at the used lot and dealership—and wrecking a dealership car also freezes you from buying or test-driving there for 7 days and resets dealership trust.
- Test tour: fixed `[gang-protection]` so it always places you inside an open, smashable street-level shop with a register, and updated `[lot-flip]` for the current beater fixup and phone UI.
- Grow House scenarios (The Debt, New Blood, and War For The City) now start you in a small studio apartment unit instead of a full ground-floor storefront, with your planter, bagging table, shelf, bed, TV, and starting soil crate inside, and your hand truck and bicycle outside the building.

## 0.84.0

- Four Information Brokers: work your way up from a street broker (diner by day, bar by night, jacket & flatcap) to a city broker (upstairs office, tailored suit, armed with a pistol, $1,500 cash retainer) to a high-roller broker (supper club at night, pinstripe suit, flanked by two armed security guards, Flash 45+, $10,000 clean bank buy-in), plus a 4th computer-only Black-Hat Hacker broker on WireChat 98 paid strictly in crypto coins (15-coin buy-in, 3-day cooldown) selling ATM alarm/dye bypasses, 5-day zero-day cyber shields, police dispatch feeds, bank foreclosure scans, and digital footprint scrubs. Killing a physical broker sours the others for a week, drops your retainer/buy-in, and leaves that tier empty for 15, 30 or 60 days before a replacement arrives.
- Fog of war now covers what brokers sell: the Map matches World → City by hiding remote district heat until you visit, own a place, know the precinct officer, or get word from a trusted contact or broker; ward polling and detailed Federal case files (exact file score, watched property, informant status, and rival gang cases) stay hidden until uncovered.
- Trusted contacts now have a chance to share word on police heat in an unknown district once a day when asked in conversation, keeping it visible on your map for 3 days.

## 0.83.0

- People have even more to say: about 1,680 new lines across replies, work talk, what they think of you, and overheard street chatter.
- Cash machines: every bank and a handful of shop fronts have one. Press E and the machine fills the view, a late nineties screen with keys down its sides and a keypad. Pay in and take out on the spot, with the same daily limit as the counter. A crowbar breaks one open and a core drill opens it cleanly. A silent alarm may go off unless you carry a signal jammer, smashing one can set off dye, and a robbed machine is out of order for four days.
- Traffic lights: every crossroads in town has them, with stop lines. Cars, bicycles and taxis stop on red and queue, and people on foot wait at the kerb to cross with the green. Your own driving is up to you.
- Weather: most days are clear or overcast, some bring rain or a downpour with thunder, and some mornings are foggy. In rain, fewer people walk about, corners sell a little less and wet roads are slicker. In rain and fog, police and passers-by can't make you out as far. The clock shows the sky, and each morning a message says what the day will bring.
- Sergeants who share a station house are spread through it: front desk, squad room, captain's office and interrogation room. The menu says where to look.
- The water moves. The river, the harbor and the county's river and lake drift and swell, shade from shallow to deep, wash foam against banks and piles, take the color of the sky and throw back lamps at night. The harbor runs rougher than the river.
- Walking into a firm's office with no business there now gets noticed: somebody asks what you are doing, and everybody there trusts you a little less (once a day each). Nobody calls the police. Friends, pest jobs, viewings and somebody you are doing a job for are unaffected.
- Fixed the floating frame on small shop safes. The solid door now swings open when cracked, revealing a shelf and the remaining valuables.

## 0.82.0

- There is a city detective now, in plain clothes, with one of four motives: on the take, a crusader, a climber after headlines, or one who runs their own crew. They come to meet you, and come round after a break-in.
- Run clean and the detective traces stolen money, takes up complaints about gangs, warns you, and pays for what you know. Make trouble and they warn you, then watch one of your places and ask around, then make their move.
- You can take a detective out: send a crew or your own people, do it yourself, or end a crooked one's career with proof and no shooting. Violence brings the whole city down on you. A replacement arrives two weeks later.
- New games can have two or three detectives, and the City page on your phone changes it at any time. They work together or against each other, and you can play them off.
- Precinct sergeants now work inside the police station houses, at any hour. Deals, trust and favors are unchanged.
- New graffiti, sprayed by code: quick tags, bubble-letter throw-ups, full pieces, stencils and roller names, with drips, flares, older work showing underneath and patches painted over it. Every small wall has its own. Half of the big painted end walls in the projects carry a piece and a rolled name; the others keep their painted hills.
- Banks and check cashers are now the biggest scores. The Heist page and board are gone: plan the job, hire a lookout or packer and mark it on the map from Scores on your phone. Jobs already under way in old saves carry on.
- Scores: people who trust you now tip you about money somebody is sitting on: a gang's cash, what a shopkeeper has put by, a card game, a bag a gang leaves out, or a container of goods by the docks. Ask in conversation, or wait for a friend to send word. Watch the place or pay to have it watched, then take it yourself, or send your own people or a corner crew. Choose quiet or loud, now or after dark, and what to lend them. They ring you from the spot and you say what they do. Whoever tipped you wants a cut, and whoever you robbed may work out who it was. Scores are under Jobs on the phone.
- Sabotage: when a gang or crew sells what you sell near one of your corners, you can cut their batch, yourself or through a crew. Their buyers stop trusting them and come to you, faster if you charge more and send them over to try it. A sore rival may do the same to you: put a lookout on the corner or test your product. It is under Scores on the phone.

## 0.81.1

- The clock runs slower: a day is 12 minutes, up from 8, in new games and in saved games that were on 8. Settings on the phone now has Length of a day (8, 12 or 18 minutes), and you can change it at any time.

## 0.81.0

- Each gang has a new street look in its own colors, built from the new outfits, with its signature piece on every member.
- Women around town can wear 16 new street outfits, and every new outfit, men's and women's, comes in four color sets.
- Fixing up a beater is now four jobs: dents, paint, glass and wheels, and the engine. The hammer only does the dents. A car sells for more with each job done, its windshield says what it sells for now, and the lots take one of your cars a day.
- Your car lot pays its way: repairs count when a sale is capped, the mechanic fixes more at a bigger lot, and a car can be held back from the salesman until it is fixed.
- Fixed: paint and parts were lost on a car put up on your lot, and a salesman let go before morning went unpaid.
- Cars need registration. Beaters from the junk lot, cars from a body shop's forecourt and cars won in races come without it; the used lot, the dealership and crew vehicles are registered, and so is every car you already had unless it is stolen. City Hall registers one for $100 ($60 for a motorcycle), never a stolen one.
- An unregistered car left in the street is warned about after three hours and can be towed after six. Keep it in a parking garage, on a car lot or at your own garage, chop shop or warehouse door. Get a towed one back at the police station within three days. The days stop while you have nowhere to keep the car you are driving.
- A few body shop and chop shop owners can give a stolen car new papers, if they trust you. Ask around. A lesser hand can be caught out by a police scan. Selling one counts against the same daily limit as selling a fixed-up beater, and never pays better.
- Cars can be sold. A lot takes one when you talk to its staff, and a private buyer from the Empire page. Fix a beater first and there is a little money in it; sell it straight back and you lose.
- You can buy the junk lot and build it up into a used car lot, then a dealership. Stock it, set prices, hire a salesman, a mechanic and a night guard, fit protection against night thieves, wash some cash through the books, or put false papers on a stolen car at your own risk.
- Men around town can wear 16 more street outfits, including oversized tees, layered jerseys, loose denim and two-tone shells.
- Grassy banks now join hilltop homes to the wooded slopes outside town. Signed guardrails mark road ends.
- People have far more to say: about 900 new lines for hellos, their temper and friends, the time of day, and what is going on around town.
- Scenarios are now plain files, one each, with a guide (SCENARIOS.md) so new ones can be made without writing code. The Debt, New Blood and War For The City play as before. A scenario can have timed events that change prices, police, shop hours, laws and more for a while.
- Rolling hills around town and the county now have wooded slopes, wild ground cover and level ground beneath hillside homes.
- Big money travels in black duffel bags, unzipped halfway with the bills showing. You carry, drop, load and drive them like crates. A duffel holds up to $5,000, and takes at least $500 to pack. Bank bundles come in duffels too.
- Storage racks no longer take cash. Lock it in a safe or bank it. Anything your save had stacked on racks is in duffels on the floor of the same place.
- The storage rack has a new screen: your hands and pockets on the left, what is on the rack on the right. Move 1, 5, 10 or all, split a stack, drag things across, filter the goods, and see which machines and runners are short.

## 0.80.0

- The bosses can call a meeting. Work on their votes beforehand, then go to the warehouse or large club and sit down at the long table with them. You can end up heading the table without killing anybody. It can also be a trap, and shooting in that room starts a war with every gang.
- The newer clubs come in medium and large, and a large one has its whole floor, with a bigger crowd and a lounge of its own. The phone list says which are large.
- The newer clubs have their own furniture: a stage, piano and chandeliers in a supper club, a lighting rig, speaker stacks and a pallet bar in a warehouse, and a coat check and ropes at street level.
- Three new kinds of club, in new games: clubs at street level in the parts of town with shops, warehouse clubs, and supper clubs high up in tall buildings. You can buy and run them like a cellar club.
- Clubs go on your map once you know of them: hear the music at night, walk in, read a flyer near one, or ask somebody on the street. The phone's Map page lists them. This works in older saves too, for their cellar clubs.
- Talking to people is now a conversation. A column at the right shows what both of you say and keeps it, with the person's name and how they feel about you on top, up to five numbered replies underneath, and everything else on tabs beside it. The street stays in view. Keys 1 to 5 reply, Space finishes a line, Esc closes a tab and then leaves.
- People talk about what is going on with them: how they feel about you and what they remember, their nature, friends and family, being tired, the hour, police heat, the news, their shop's money and stock, rats and dirt, injuries, raids, and how you look. Ask anyone what's new to hear more. Some of it shows over their heads in the street too.
- They answer whatever you press in their own words, and say why when it is a no. Their face is at the top of the conversation.
- Tenants, elections, parties, race nights, your gambling houses, new and closed places, the county outfits, the war, new laws, the federal case and payday all come up in talk. People remember what they have told you, so somebody you see every day finds something else to say.
- People also talk about their own day, being hurt or visited at home, the shops around them, places the police shut, what your crew would change and, late on, one drink too many. The same town talk stops after two people in a day.
- The pillow stuffer talks in the new conversation window, with a way of talking all their own.
- What is in a storage unit now looks like what it is: cartons, newspapers, tool chests, lumber, records, jewelry cases and more, each with its own shape.
- A case of handguns or a footlocker of jars stands nearest the unit's door, where you can see it.
- Loft penthouses are furnished with the new upscale furniture: leather sofas and lounge sets, a home bar, chandeliers, paintings, sculptures and more. Homes you own are left as they are.
- The salt contact now has a corner of their own at the far end of their cellar club: a leather sofa and armchairs, a marble table, a painting, a drinks cart and a lamp, where the booths and roped platform stood.
- Car lots, the first business outdoors. Every new city has a junk lot (cash, mostly $300 to $900, more for a van or pickup), a used car lot (cash or bank, about $900 to $3,500) and a dealership (bank money only, and it expects some style). Walk up to a car to see its price, condition, faults, style and speed. Test drive it with the salesman beside you, haggle, or trade your own car in. Beaters look worn and drive worse until fixed. The lots are built from modelled pieces: a sliding gate, chain and corrugated fence, a trailer and a sales office, pennant strings, lit signs, a glass showroom with a turning platform, and a price card on every windshield. The low rider, minivan, hearse and trail SUV turn up on the cheaper lots, and the sports compact, grand tourer and luxury SUV up to the dealership.
- Body shops no longer sell from a list in a game with all three lots. Some have one or two tired cars out front, for cash. Motorcycles, crew vehicles and the nicer cars are sold at the lots. Repairs, parts and custom work are unchanged, and so are chop shops.
- Games you already have get lots on open ground, with no building renumbered. A city with no room for all three keeps its body shops selling.
- Having a car you bought used repaired and brought round now costs more than $40, by how damaged it is.
- Test tour: new checks for the three lots and the body shop cars.

## 0.79.0

- Eleven new vehicles are on the streets, parked and in traffic: tow and box trucks around industry, grand tourers and luxury SUVs downtown and in the suburbs, lowriders, minivans, trail SUVs, sports compacts and a hearse in the neighbourhoods, and now and then an ambulance or an armored cash truck. There are no more cars than before. Garages sell the lowrider, sports compact, luxury SUV and grand tourer, and in new games two racers drive the new sports cars.
- Working on your own car at a shop now shows it inside the garage, like a customer's car: the workshop, spraying, tuning, hammering dents and a wheel put on there. A spare wheel changed out in the street is still done where the car stands.
- Taking a car apart: every mistake now spoils a crate of parts, shows what it cost and is totted up under the list. A clean job pays what it did before.
- At a race meet only one car plays music, and elsewhere you hear one parked car's speakers at a time, never two.
- The Brick supplier now works out of a back room, open day and night. An order is no longer left on the pavement: it is hidden in a shop's back room, an empty unit, a basement lock-up, the trunk of a car up in a parking garage or a dumpster, and you take it a crate at a time.
- The salt contact now holds court at the back of a cellar club in a good part of town, with two armed guards. Keep your weapon away and they leave you be. Draw it or lay a hand on anyone there and they shoot, and the contact won't sell to you for four days, then charges more.
- Salts wait in a shipping container on the docks that you open, or in duffel bags that a concierge hands you in their lobby.
- Seven more vehicles are built: a lowrider, a sports compact, a grand tourer, a minivan, a hearse and two SUVs. They drive like the others, but they are not on the streets yet.
- **Gangs notice collections.** A collection job on a gang's corner says so and pays more. Word of it can reach them, sooner and harder the rougher it got: a warning, their end of what you collected, or people at the door. A pass, a cut or a truce keeps them off.
- **Shops on gang corners have backing.** Most pay the gang. Protection, debts, threats, takings and crews all go by one rule there: harder to push, likelier to ring, and heard by the gang. Ask at the counter who looks after a place, and win it over with real trust or force.
- **Not everybody pays for the asking.** Somebody who doesn't trust you may stall, refuse, ring the police or the gang, or come at you. You can lean on them, once, or take it out in valuables.
- Rivals who sell the same thing a corner or two away react to your price. A discount takes their buyers: first they tell you to stop, then they move in on your corner or go for your seller, then they come for you. A high price sends buyers their way and calms them. A corner's card says who is near and how they are taking it.
- Gangs now notice when you sell by hand on their corners. One of theirs who sees it speaks up at once, and a buyer may talk later. It goes from a warning, to wanting a share, to coming for you. You can pay for a pass, give them a cut, hold a truce, or keep a nervous buyer quiet.
- Food trucks now wear six distinct made-up street-food wraps (tacos, fried chicken, halal plates, coffee and donuts, burgers, and noodles) with painted side, rear and windshield-brow art, printed awnings, readable menus, glowing night lights and menu boards, worn steel counters, grease, scuffs, stickers and road dirt.
- Jarring weed by hand is a bit harder: a jar has to end closer to the line to count in full.
- The war for the city is rebuilt. There is no start button and no time limit: it begins when you go after a gang, and the city is yours when no boss left will stand against you.
- Five ways to finish a gang: wipe them out, starve them, lock their leaders up with a sergeant's help, make their boss work for you, or turn one of their lieutenants.
- Every boss has an opinion of you with the reasons listed, and can be scared of you. When you hit a gang, each of the others decides for themselves what to do about it.
- Bosses can owe you a favor, spent once: have them stay out, back you, end a war, or tell you another boss's secret. A secret held over a boss keeps them from moving against you until it gets out.
- Unhappy bosses can quietly team up against you, never all of them. You hear of it, and you can break it up before they move.
- Turning a lieutenant takes five days, and you can bring in help that makes it likelier to work and likelier to get out.
- A small gang you raised can be set on any one gang. A war already under way in an older save carries on under the new rules.
- Set what each of your corners charges: high price, standard or discount, on the corner's card. A high price earns more on each sale but fewer people buy, and a discount brings a bigger crowd and moves stock faster. Where money is tight a discount pays best, and where people are well off a high price holds up.
- Self storage, in new games: a building of numbered roll-up units with a manager at the desk.
- Storage auctions: look in from the doorway, outbid three regulars, keep what is inside and clear it within two days. Some units are a loss, and some bring the owner or the police after you.
- Rent a unit by the month, or break into somebody else's past the cameras and the guard.
- Test tour: a storage auction and a storage break-in.
- Lock picks run out. Picking any lock takes a pick in your pockets: doors, safes, display cases, strongboxes and the caretaker's key cabinet. Each slip breaks one, so a clean job costs none.
- Picks are sold under the table at $15, only to somebody they trust: pawn shop and chop shop owners, your cousin, and some crooked people in the street. Now and then they turn up in drawers, lockers and behind a counter.
- A new game and an older save start with 5. Each one takes up pocket room like other small things. Prompts say how many are left, and with none a locked door says so and names another way in where there is one. Police who search you may keep them, and an arrest takes them.
- Test tour: a new check for lock picks.
- Fixed the phone not opening (staged early as 0.78.1). In a game from before 0.78.0, the Map page could crash on the price of raw slabs, which are no longer in the game, and Tab showed nothing from then on. The same leftover could freeze a taxi ride.
- The phone keeps your popup messages. Under World, News, a Notifications filter lists everything that popped up at the top of the screen, with the day and time, green for good and red for bad. Repeats fold into one line, the count of new ones shows on the folder, and the newest 15 show first. The classic phone has them on its News page.
- One broken phone page can no longer stop the phone from opening.

## 0.78.0

- Moonshine pays properly when runners sell it: liquor sells for more, and its price falls much more slowly as you sell.
- Choose how much of each still run is bottled as top shelf, aged in oak or sold plain. Find it on the phone under Empire.
- People indoors are no longer invisible when the streets around are busy. Only so many people can be drawn at once, and the nearest now get those places.
- The drag race window and the car view in a garage no longer freeze the game.
- A block on Brick now runs down further. Streets near it are walled off with concrete barriers, and shops pull down roll-up gates, more of both as more Brick sells. Traffic, taxis, vans and your route line go round. Shops you own, know or have a job with stay open, and each closed street leaves a gap you can squeeze out through.
- A block on vapes has more of a party: salsa, Charleston and twist dancing, people on milk crates and folding chairs round a boombox, cards and drinks behind the buildings, food trucks at the kerb, and after dark a DJ with a crowd in the biggest open space.
- A block on weed has food trucks in its bigger lots.
- Guitarists hold their guitars now, with a hand on the neck and a hand on the strings.
- Dry weed can be bagged at the bagging table. Nobody in the street takes it loose any more, and bagged dry weed sells for about half what good bags do. Corner sellers sell the bags, not the loose stuff. Shops that took it loose take it bagged too.
- Somebody who stuffs sleep pillows now and then asks for your dry weed, but only while you are holding 20 or more. They wait near home for 3 days, pay $4 each and take up to 60.
- Test tour: new checks for bagging dry weed and for the pillow stuffer.
- Bridges have caged footways along their outer sides: hoops, chain link, hand rails and tagged concrete, and people walk across them. Games you already have get them too.
- Motorcycles: the wheels no longer wobble as they turn. The three models were posed leaning on their stands, so their wheels sat tilted; the bikes now stand straight when ridden, and the red 80s bike's side stand is on the side it leans to when parked.
- Leaving the country: the last stretch is now played from above. Slip across the pier, the hangar apron or the terminal hall past federal agents who walk rounds. You can see what each one can see, cover hides you, and you have one bottle to throw.
- Federal prison: the sentence now plays out slowly in pictures, from the court to the gate, with a picture for every year and the news from outside. Skipping it takes two presses.
- The equipment you can smash in shops has its own look for each kind: drinks coolers, display cases with the shop's goods, a copier, coffee machine, washers, barber and tattoo chairs, a treadmill and the garage machines. Cracks show on each of them.
- Bagging and jarring weed by hand take quicker reflexes: the buds speed up much faster while you hold the button, so let go early and tap the last ones in. Bags now take a few big buds each. You get the same goods for the same work, and crew results are unchanged.
- Test tour: the bagging check is updated, and there is a new one for jarring.
- People's clothes: cloth folds are drawn a new way, to get rid of the thin lines over them. Vests, sleeves, tank tops, collars and cuffs fit better, long hair hangs as one piece, and motorcycle riders wear full-face helmets.
- Brick is now bought from its own cartel. Once you hold some, or somebody sells on your corner and you have earned $2,500, a supplier waits for you in a garage. Brick starts at $80, falls to $65 as you pay for orders, comes in bigger loads each time, and can be taken on two days' credit. This cartel is loud: it asks to borrow a guard or to leave a package, and collects its debts.
- Homemade Brick is gone, with ember clay, raw slabs, the clay kneader and the block kiln. A save that had any gets the price back in cash, and Brick still in a kiln lands on your racks.
- Stick-up crews go after a big stash of Brick, ten or more in one place with five chips counting as one. A guard holds most of them off, and a hidden room keeps it out of sight.
- Moonshine is its own business, slower and riskier. Ferment sugar and water in a mash barrel for two days, then run the still with propane and empty bottles for 16 bottles.
- Pour off the bad first jar by hand, or let a worker do it. Skip it and the batch can come out rough.
- Age a batch in an oak barrel for five days and sell it for about three times as much.
- A still fire can spread to whatever stands nearby. Vents and extinguishers help.
- Fake top shelf now needs printed labels, and upscale places can spot it. Bars buy more liquor at weekends.
- A still already running in an older save finishes its batch.
- Test tour: a new Moonshine run.
- Sparkle is now a nightlife chain. Glint salts are no longer sold in shops: a cartel contact approaches once you are worth their while, sells in bulk at about $40, fronts salts on a deadline and asks for favors.
- Crystal tanks give one harvest a night. They need an air conditioner, blackout curtains and a testing kit, and lamps spoil them. Tanks you already had keep what was growing.
- Sell inhalers by hand in bars and cellar clubs at night. Sell enough at one place and its promoter offers to make you the house supplier on Thursdays, Fridays and Saturdays.
- Sparkle inhalers are worth $90, and shops buy fewer of them.

## 0.77.0

- The rest of the shops look better too: each of the other 25 kinds has its own new fittings, from bank teller trays and barber mirrors to bar taps, garage cabinets and laundry drums.
- Phone, World, Rivals: once there is a way out, each one shows as a card of its own at the top of the page.
- Workers' fingers close round the handle of every tool they hold.
- Looking straight ahead, you now see your whole mop or broom, head and all. Wiping with level eyes reaches further out, a little to the right of where you look.
- Taking a plea asks you to confirm, and says how many years you would serve and what you would lose.
- Fixed: after a plea, the Released screen waited until you closed the phone. The phone now closes and it shows right away.
- Phone, Map: you can search the shops by name or by what they sell, and the wholesalers show on the map once you can buy from them.
- Phone, Me: one page with you drawn in the middle. What you wear is on the left, weapons, what is in your hands and your pockets are on the right, and your car's trunk sits beside it once you have a car. Cash bundles, food to go, things found on people, your closet and your gear show up there once you have some, and you are drawn in what you wear. Help, settings and quitting are behind "Settings & Quit" at the bottom of the phone.
- Phone, World: folders down the left with a short status each, and what you know as cards with tags and eight-step bars for gang anger, the federal file, district heat and shipments. People and News can be filtered. The card you pick has its buttons along the bottom, and one more button opens the full old page.

## 0.76.0

- Shops look better. Diner stools are padded stools on steel posts, and registers are 1990s tills. Delis, mini-marts, grocers and liquor stores have trimmed counters, framed signs and lights, lipped shelves and drink coolers, and delis have a food warmer and a coffee brewer.
- Cleaning is done by hand. Press B to take out your mop or broom and hold the left button: grime comes away where the head passes, on floors, up walls and in the webby corners, with suds, litter flying, a shine as each patch goes and a damp streak that dries. Both hands wrap round the handle and stay on it. The right button lights up what you missed.
- Fixed: dusty air, floating specks and smudges stayed in your apartment building after cleaning. They now clear as you wipe and stay gone after a reload.
- Pest spray is a sprayer you hold. Fog the area and everything in the cloud hops, rolls over and shrivels. One can still does a whole place.
- Your workers look and sound like they are working. Each repair goes through the same steps as its mini-game, with the right tool held in closed fingers: hammering, sawing, prying, turning screws and valves, troweling, rolling paint, pumping, mopping and sweeping. You hear each stroke fade with distance, chips, sparks, dust and drips fly, a toolbox and work lamp stand beside them, a bar shows how far the job is, and they give a wave when it is done. People with nothing to repair are now seen cleaning the halls and basement.
- Damage in run-down buildings looks and sounds the part. A dead boiler is split and scorched, a blown fuse box hangs open and throws sparks, lamps go out or stutter, loose wires swing, a burst pipe floods the basement with ripples and floating junk, and holes, stairs, doors, storage cages and vents are properly wrecked. Broken things are silent until you fix them. How well a repair was done now shows: a clean job looks clean, and a bad one leaves crooked boards, lumpy plaster, a taped pipe that hisses or a door that hangs wrong, and stays that way in your save.
- The Order screen is gone from the phone, in both menu designs. You buy on a computer now, from SupplyNet, a shop site on its old desktop. There is a computer at home in every game, and saves without one are given one. Taxis and the wholesalers are on the phone's Map.
- Coin, Clicks, Contracts and anti-virus arrive on your computers only once you have a use for them, such as a first mining rig, phone wall or render node. Nobody can hack you before then.
- The new phone's Jobs page is rebuilt. Jobs are listed with the most urgent first, and the one you pick shows its stage, its numbers and only the choices for that stage. Bust up jobs can be handed to a corner crew, finished ones can be collected, and a bigger job's reward picked, all from the phone. Heists have a planner at the top of the list: pick the target, the approach and the help, then mark the way. The old heist notes are one click from it.

## 0.75.0

- You can leave the country. In the days after the war for the city, "Leave the country" is on the phone under Rivals: take a commuter flight or a private jet from the county airfield, or a berth on a freighter from the end of the pier. Pay your way, have papers made, choose who comes and how much cash goes in the bag, then set out. The police are looking, federal agents wait by the way out, and the last stretch is on foot: walk while they look away and stand still when they look. Getting through ends the game on a screen with the money, places, crew, corners, the war and who left with you or stayed, and you can go back to before you set out. Getting away plays out first: the city falls behind your boat or plane, the days cross the sea, and you come in to a tropical island.
- New on the test tour: an "After the war" scenario.
- Grow house now comes in three lengths, picked on the first step of New game. Quick: sell $5,000 of weed (it was $3,000). Medium: then raise a street crew into a small gang. Full: then win the war for the city, or force a settlement. The goal on screen says what to do next, and finishing opens a screen with what you did, where you can keep playing the city. Games already begun keep their $3,000 goal.
- You can leave the game to somebody in your crew. After the war for the city, Rivals on the phone lists who on your payroll could take over, with their loyalty and skill, and asks twice. A short scene passes the torch, and you carry on as them. The federal file drops to half or less, along with the heat in the streets. Somebody ready for it keeps most of your standing. A poor choice costs cash, goodwill, what you had learned and part of the crew, and makes the gangs bolder. Empire shows who runs it now and who did before.
- Federal prison. If the federal agents arrest you for something serious (bank jobs, a war for the city, hurting an agent or an officer, Brick or Sparkle by weight), you serve 1 to 10 years. The calendar jumps, the court takes part of your bank and whoever you picked looks after things. You come out to a town where businesses have closed, places have changed sides and some faces are gone. After a war you can also take a plea for less time. The cell door slams, the sentence lands in red and the years run past on a time-lapse before you walk out. Smaller arrests are as before. Being sent away in the middle of the war for the city loses it.
- Each length of Grow house is its own story, told in short calls with closing words on the last screen. The Debt: your cousin owes a loan shark. New Blood: the gang that ran your neighborhood was locked up overnight. War For The City: your cousin was talking to federal agents and it gets them killed, the agents put you in their place, and one of them, Kroll, takes a share of your cash until you put them down during the war.
- The new phone's Empire page puts your places and crew on one screen. Drag somebody onto a machine, the racks, a computer, the tables or the door to give them that job, onto Auto-tend to have them look after any five machines, or onto another place to move them. A badge shows who is where, and a click on it takes them off.
- The Crew section is now All Crew at the top of Empire, with shorter cards. Job, shift and vehicle change with one click on a row, and Auto-assign puts spare hands to work. "Everything else" opens the full card.
- An operator you pick from a row, or move to another place, waits until you put them on something.

## 0.74.0

- A new phone design to try, with sections down the left side. Alerts lists what needs you and takes you to it. Places shows each place as a floor of stations, worst first, with its money and power at the top and what you can do about the station you pick. Crew keeps the list beside the card, so you can fix one person and click the next. Jobs lists your work and marks it on the map. Order, World and Me hold the other pages. Esc goes back a screen, M goes to the map and number keys pick a section. The classic phone is one click away, at the bottom of the phone or under Help, Settings.
- Fixed: opening the Order page could do nothing in a game where no shopkeeper had vouched for you to the wholesalers yet.
- Taking a stolen car apart is a new game. The car stands in a garage, and its hood, engine, doors, seats, stereo, exhaust, trunk lid and wheels come off the real model and pile up on the floor until a bare shell is left. Each part has its own work by hand: bolts, battery clamps, a saw, an engine hoist, wires to cut and wheel nuts in a star. A list shows what is off, what is left and what each is worth. The pay is about what it was.
- A wanted car in a tower now stands in a real garage. The roller door has slats, tracks, handles and grime, it rolls up once you have the code, and you walk in and drive the car out yourself.
- Stripping a car and doing customers' jobs now happen in a garage with a lift, tool chests, a workbench, tire racks, hanging lights and oil stains, instead of out on the street.
- A night at the races is louder and livelier: a crowd that builds from a murmur to a roar, horns, a roar off the line, jumping and waving fans, flashing lamps, camera flashes and hazards, more tire smoke and shake, confetti, and a photo finish when it is close. A soft crowd can be heard at the meet in the street.
- The paving in the Exporter's lot on the quay no longer flickers. The same fault is fixed behind police stations, on the square at City Hall and on the parking decks.
- You can keep cars now. Warehouses with a big door, and garages or chop shops of your own, each take a few, standing on the floor where you can see them. A car you win at the races can be sent straight there, so you no longer have to swap or sell it. Phone, Empire, Your cars: put your own away, have one brought round (yours goes back in its place) or sell it. A crew member drives it, or somebody does for $40.
- The cars up in parking garages are real ones now, not colored blocks. Break in, open the doors and trunk, and drive them down the ramps and out. The spaces across the way to the ramps are left empty, so there is room to get through. You can drive up too, and a car you leave up there is still there after loading.

## 0.73.0

- The county airfield has a real terminal: a ticket hall, security with a walk-through detector and baggage claim with its carousel. You go through it to reach the hangars, and the clerk, security and baggage handler work inside.
- A detailed private jet with boarding steps stands in the hangar.
- The field is busier: a second jet, a fuel truck, baggage carts, a stair truck, windsocks, travelers, and airport staff and pilots in their own uniforms.
- Carjackers no longer just put you out of the car. When they reach it, a window says they have the drop on you and asks what you do: get out swinging, show them a gun, stamp on the gas, pay them off or hand it over.
- The police bait car now brings its van: it pulls up behind you and plain clothes detectives jump out, while police nearby still come.
- Finding a tracker has a large countdown that drains, turns red, shakes and ticks faster as it runs out.
- Smashing a place up: if somebody has to ring the police, you now get about 25 seconds, counted down above your health, and leaving in time loses them. An officer who sees it still comes at once. On a bust up job, an orange arrow hops over each thing to wreck.
- The blocks round a corner now change with what sells there most, a step a day. Brick runs a block down, with rusted cars, tents, barrel fires, trash and strays. Vapes turn it into a party, with a park jam, a boombox, graffiti and tuner cars. Weed sets up a street market of CDs, clothes racks, a perfume oil stand, performers and dog walkers. It fades when selling stops and changes looks only.
- Cars that lock by key fob now take two steps: copy the fob with the scanner, then work the wires and catch the revs.
- Key fob locks go on walls. They snap to the nearest one as you place them, and ones already standing move to a wall.
- A corner in trouble shows red in the phone's lists, and says what is wrong: rivals pushed in, a police sweep, money looking light or nothing left to sell.
- Run-down apartment buildings now have real damage, different in each: holes in the walls, broken doors, boarded windows, broken stairs, a dead boiler, blown fuses, a flooded basement, a leaking roof and more. The price comes down with it, and you can borrow the keys and walk round before you buy.
- It matters. A flat with a broken door or a building with no power cannot be let, no heat or a leak lowers rent, floodwater ruins what you leave in the basement, and a roof left leaking comes through the top floor. Nothing ever shuts you in or out.
- Fix any of it by hand in a repair game of its own: pry boards off without cracking the glass, set the boiler and light the pilot, swap fuses and match wires, hang a door, stop a leak and pump out the basement, patch walls. A clean job holds longer, and a botched try only spoils a little material.
- Put operators and your superintendent on the building. They walk from job to job and you can watch them, one job each, in the order you choose, and they carry on while you are away. Experience and a tool belt make them faster and tidier. With nobody posted you can hire labor for a fee.
- A Building page (Empire, once you own one) lists every flat, the halls, the basement and the roof with what is broken, who is on it and what is next, with one button to fix everything in order.
- Buildings you already own keep as they were.
- A run-down building you buy now comes with filthy halls and a filthy basement, and the rats and roaches that go with them. Mop and spray them yourself, or your people on the building will when they have no repair to do, and a superintendent does a round each morning. Left dirty, tenants complain and pay less.
- You can't buy weapons for a guard from their card any more. Get a bat or gun yourself, at a pawn shop for instance, and hand it to them.
- Bills only fly when money comes to you. A sale by your seller, a gang's or anybody else's still gets a nod and a quiet till.
- A small sale in the street draws much less police. Fewer bystanders ring it in, you get 30 seconds to leave, an officer has to be closer to see it, and no extra officers are sent after you over it.
- Messages about a corner crew now say what changed and by how much, such as your loyalty with them or the boss's trust, including when they handle a gang without you. Their card shows loyalty as a number too.
- Grow house is now a game you can start from New game. The first step asks what kind of game you want: an open city, or Grow house, with one planter, $800, quiet rival gangs and a goal of selling $3,000 of weed. Nothing is locked away, it saves like any game, and you carry on playing after the goal.
- The war for the city. A crew you raised into a strong small gang can take on every other gang. Start it yourself from Rivals (Tab), or advise them to start it. The game asks you to confirm, because there is no calling it off.
- Gangs pick sides, corners and shops change hands, shops shut at 7 PM and police fill the streets. Fight at the day's flashpoint, buy your side guns, send guards, buy a gang off or broker a peace at a sit-down.
- It is won, lost or settled within a week, and then you are at the top of the federal list with 4 days before a warrant. Pay a lawyer or burn their file in those days to stop it. A new scenario, The war for the city, starts just before it.
- The county is overgrown: grass, weeds, ferns, wildflowers, bushes and reeds in the woods, round the lake, along the fences and verges and at the foot of the trees. Roads, fields, yards' paths and drives and doorways stay clear. Saved games with a county get it too.
- County barns are real barns inside: one open floor of dirt or boards under a high roof with posts and beams, wide doors, stalls and a hayloft up a flight of steps. There is still floor for racks, planters and equipment. In a game already under way, a barn where you have something keeps its old rooms; the others change.
- The motorcycle club dresses like one: patched leather and denim vests, jeans, boots, bandanas, beards and ink. There are four of them by the roadhouse.
- The county sheriff's people wear tan and brown, a wide hat and a star.
- The road out of town now suits the city. Where river or sea lies past the edge it crosses a long bridge, and where hills ring the city it still goes through the tunnel. Driving, walking, taxis (the $20 is a toll on a bridge) and crew vans all use it, the police shut it the same way, with a barrier and flashing patrol cars across a bridge, and the county end matches. Games you have already started get the right one.

## 0.72.0

- Dirt and cleaning: every place you own or rent now builds up dirt (0 to 100) from running machines, foot traffic and waste, while empty idle places barely change. Old saves start clean.
- As dirt rises, stains appear near doors and busy machines, cobwebs grow in corners, and brown dust hangs in the air. Clean places stay pest-free; neglected places draw rats and roaches once dirt gets high, and they stay until sprayed (returning after spray wears off if the place is still dirty). A filthy shop loses a few customers.
- Corner stores and garden supplies sell a cheap broom ($10) and mop ($18). Look at a dirty spot and press E for a couple of seconds to clear it with dust puffs and a clean shine, or tell a crew member on their card to keep the place they are posted at clean (they improve with experience).
- Test tour: "Dirt, stains and cleaning" check, and a short "Clean house" scenario where a filthy shop draws pests and cleaning fixes it.
- Weed packaging. A new bagging table turns 8 weed into 8 bags in an hour, by you or your operators. Bags pay more than loose bud and people on the street buy them; loose bud is mostly turned down.
- Every weed product now says how showy it is: loose and dry weed are Low key, bags and cured jars Noticed, edibles Flashy. You see it where you carry and sell them. Edibles draw more buyers and more police, and come in loud foil pouches.
- A weed corner's markup is lower, so a corner selling bags earns a little more than one selling loose weed did.
- Cured jars and edibles can be sold by hand in the street. Corners sell bags first, then jars and edibles, and loose weed only when there is nothing else.
- Bagging by hand: buds bounce in, each bag wobbles, and a heat sealer claps it shut.
- Shops that make things now use up their supplies and get deliveries overnight: bicycle, clothing, jewelry and print shops, tattoo parlors, diners, click farms and garages. They sell you only what they can spare, so what is on offer changes from day to day. When one runs short it buys from you at list price, and what you sell it goes on its shelves.
- Two wholesalers supply those shops, and will sell to you by the crate for less than shop prices once you have a shop of your own or a shopkeeper puts in a word. Phone, Order page, shows the way.
- A shopkeeper who put in a word minds if you sell shops the goods their wholesaler carries. Each takes it their own way: some want a share, some don't care, some will shut you out. What they say when you ask gives it away, and you can tell them up front or keep quiet.
- Hold a wholesaler up and its shops run short and pay more for a few days.

## 0.71.1

- Lock-ups and warehouse space in your apartment building come with it: no rent, no price, no upkeep. A game already under way gets them on loading, and the deposit on one you rented comes back.

## 0.71.0

- Flash. What you wear and the car beside you now show how showy you are: Low key, Noticed, Flashy or Loud. It is on the You page (Tab) once you turn a head, and in the corner of the screen. Looking the part makes people keener to deal and to work for you, pays a little better, gets you more conversation at evenings out and earns respect on your corners.
- It draws trouble too, and how much depends on where you are. Downtown takes a lot of showing off; the projects take very little. Muggers and carjackers go by it, and police may stop you and go through your pockets.
- Dress down and change back with one button, lock your jewelry away, or look at one of your guards and press X to have them walk with you. A better guard puts robbers off more.
- A new scenario, Dressed to be seen.
- A small airfield in the county, in new games: security that keeps your guns and searches your bag, a baggage handler who gets goods past it and flies them out, and a freight agent who sends stolen cars abroad. Nobody sells a way out of the country yet.
- Life out in the county: a motorcycle club and a liquor family to pay, sell to or be robbed by, a sheriff who notices strangers, a room to lie low in at the roadhouse, and city heat that fades three times as fast while you are out of town. Barns hide bigger grows.
- There is a county outside town, in new games. A tunnel at the edge of the city leads to it: drive, ride or walk in, and you come out among farms, barns, woods, a lake, a gas station, a roadhouse and a few shops. It takes 20 minutes by car, 45 by bicycle and an hour and a half on foot. The police shut the tunnel while they are after you.
- The suburbs are out there now, and more of the city stands where they were. If you start as somebody from the suburbs, you still have them in town. Games you have already started keep their city.
- The county is on the map beside the city, with directions through the tunnel. It has its own police heat and a sheriff, and few people and cars.
- Taxis go out to the county and back. The tunnel is $20 on top of the fare and takes 20 minutes. To get home, call one from the phone; it takes a while to come out.
- Crew vans on a route go out to the county and back through the tunnel.
- The county is only drawn up the first time you go there, so the city loads faster.
- Body shops and chop shops have warehouses of their own now, two floors high, with nobody living over them. Shops that were under flats have moved to the industrial part of town and the docks, taking their owners and stock with them. In a game you already have, a shop you own or have things in stays where it was.
- The blocky cars indoors are gone. Cars on the hoists, the stripped shells in chop shops and the car on your own lift are the same models that drive around town. On your lift it loses its wheels, then its doors, as the stripping goes.
- You can buy a run-down apartment building with money in the bank (Empire, once you have $3,000 there). Each flat needs repairs with lumber, bricks and pipes, done like a renovation: by your hand at the ladder or by a superintendent from your crew.
- People ask after an empty flat. What they say is a hint; $40 tells you who pays on time, who is late, who breaks things and who wants to grow weed in there. A higher offer is usually the warning.
- Rent comes into the bank each morning, less upkeep. Ask late payers at their door, take what is theirs against what they owe, or give them notice. Pipes burst, pests cut the rent until you spray, and insurance is there if you want it.
- A new scenario, Landlord.

## 0.70.3

- Bust up jobs now take a relationship. Somebody offers one only after you have collected three debts for them and they trust you (20). Friendly shopkeepers ask you to collect more often until you have. Jobs you already accepted stay.
- Shopkeepers who keep it clean no longer ask for anything crooked. No weed orders, parcels, debt collecting, bust up jobs or stolen cars from them. They still ask for legal goods, a loan, or help guarding the shop.
- Fixed: spraying a plant with fertilizer is now your choice. It has its own key (Z), says whether the can is yours or off the racks, and backing out before misting uses nothing.

## 0.70.2

- People standing about no longer walk on the spot while they talk or argue. Their arms and head still gesture; their feet stay put.

## 0.70.1

- Shops are searched now, the way homes are. The loose things lying about them are gone. Behind the counter are the register, a drawer and a safe; jewelers, pawnshops and phone shops have a display case, and laundromats a coin box. Furniture in the shop can be gone through too. Goods on the shelves are still there to take.
- The safe and the display case are locked: pick them first. Shops downtown hold more, and shops in the projects less.
- A search in a business takes a couple of seconds, and walking off drops it. Debts paid in goods are waiting in the register and the drawer.
- Searching answers back: rustling and scraps of paper, what you found popping up, money flying to you and a small jolt of the view. Homes get the same when you find something.

## 0.70.0

- Drag racing. Most nights people with cars meet up somewhere in town, in a different place each time. Garages, chop shops, gas stations and street crews hear where. Once people there know you, you are told by 6 PM.
- A race is a quarter mile in its own window, with your own car as you made it. Hold the revs in the green, go on the light, change up at each green band and use the boost once. Better parts help, but bad shifting still loses. Going early loses too, and so does an engine left in the red. Motorcycles race each other.
- Race for respect, for cash or car against car. You see what they drive and how good they are first, and the game warns you plainly before you put up your own car. Win a car and you keep it or sell it on the spot. There is only so much to win in one night.
- Bet on the other races and watch them, or take the bets yourself once people know you.
- A gang that trusts you, or a crew you back, may ask you to drive for them. They bring the car and the money. Win and you get a share and more trust. Lose and you owe them. Drive for one gang too often and you count as theirs. Somebody may pay you to lose, and that can come out.
- Things go wrong at a meet now and then: police, somebody who won't pay, a car that was tampered with, or a race that was sold. Look your car over before you race it, and listen to the crowd.
- Test tour: "A night at the races", "A race for a car" and "Drive for a gang", and a scenario, "Quarter mile".
- The Exporter: somebody on the quay who ships cars overseas and wants a few exact ones. Prove yourself with ordinary stolen cars, and a chop shop owner who trusts you or a gang boss at the table will put in a word. Every four days there is a new list on your phone with a model, a color, a deadline and a price.
- Wanted cars are really out there: at the curb or in a driveway in a better area, behind a tower's garage door, or driven by an owner with habits. A perfect one pays $1,500 or more. A chase, a scratch or too much heat cuts the price.
- Three ways to finish a stolen car. Deliver it, take it apart, or give it a new identity: two days in your own garage for $220, and the Exporter buys any car with new papers.
- Take a car apart yourself, in the right order, for parts. A careful job on a better car saves one good part to fit to your own. An experienced operator in your garage can do it for you.
- Better cars may carry a tracker that brings police wherever you stop. Find it with the fob scanner before it calls home, or pay a chop shop to look.
- Look a car over from the front before you take it. Some are left out by the police, and one now and then belongs to a gang boss, who gives you a few hours to put it back.
- A very showy car of your own can draw carjackers when you stop. Drive off, or go and get it back from where they leave it.
- Customers bring cars to a garage you own for paint, rims, dents and tuning. It is honest money, paid into the bank.
- A new scenario on the test tour, "Made to order": find, take and deliver one listed car clean.
- Bust up jobs. People who trust you a little may pay you to wreck a business: smash its two pieces of equipment and go back for the money. Hurt somebody in there and you get half.
- Every business has equipment you can break, with your hands, a weapon or a gun, job or no job. The owner loses a great deal of trust in you, and police come if anybody sees.
- A wrecked shop shuts for the day, does less trade while things are broken, and pays for new ones out of its till. A poor shop stays broken longer, and may go under.
- Corner crews can be sent to bust a place up, or to collect a debt you are owed or were asked to collect. You get most of the money.
- Smashing up a shop that refused to pay you protection now leaves its equipment broken too.
- Test tour: "Bust up a place".
- A debt you can't get out of somebody in person can be made up in goods. Whatever you take of value from a debtor's business or home counts against what they owe. A collection job is done and paid the moment it is covered. For somebody who owes your gambling house, you get the money and their debt goes down. Businesses that have closed down can come up for collection jobs too, and there are always enough valuables inside. Breaking in still counts as breaking in.
- Test tour: "A debt at a place that closed down".
- Bicycles: the step between walking and your first car. Pedal with W, sprint with Shift, hop curbs with Space, ring the bell with H. Ride in the street, on the sidewalk or across a park. People jump out of the way and complain, but the police don't mind.
- A bicycle store in every city, older saves included. It sells a used bicycle for about $120, a city bicycle for $260 and a road racer for $520, in 16 colors.
- Make it yours: frame, fork, rims, tires, saddle and spoke lights, a basket for 1 crate, a lock, better gears and brakes, knobby tires, mudguards, axle pegs and cards in the spokes. You see it on your bicycle before you pay.
- Bicycles stand at racks and other people ride them. You can steal one, with bolt cutters if it is chained, and yours can be stolen. A lock makes that rare, and so does wheeling it inside.
- Run your own bicycle shop. Weld frames on a jig, build bicycles on an assembly stand, true the wheels and put them on a rack. Buyers come in by day and ride off on them. Work on your own bicycle there at half price, take one apart, or sell one to somebody in the street.
- Test tour: "Riding a bicycle", "The bicycle store", "Taking one, and losing one" and "Your own bicycle shop". The Grow house game starts with an old bicycle outside.
- Taxis you can ride. Wave down one with a lit roof sign, or call one from the Order page on the phone. One always comes, and fewer are about late at night.
- Pick a building on the map, your marker, a job or one of your places, and see the fare before you agree. Ride along and look around, ask to stop early, or skip ahead while the clock moves on.
- Drivers talk about the ward you are in, and now and then pass on a rumor. They won't take crates, a loaded hand truck, or anybody the police are after. If they notice something illegal on you, a good tip keeps them quiet.
- You can run off without paying or take the driver's money. A robbed driver stays home for two days.
- Test tour: "Waving down a taxi", "Calling a taxi at night", "Skipping the ride" and "What a driver notices". The Grow house scenario has a taxi task.
- Work on the car or motorcycle you bought. Park it outside a garage or chop shop and pick "Work on your car" when you talk to the owner. The view swings round it while you choose paint, a gloss, matte or pearl finish, stripes, rims and window tint, and you see it all before you pay.
- Faster engines, better tires and brakes, and lower suspension, one step at a time. You feel them at the wheel. Neon and the race engine come from chop shops only.
- Spray the paint yourself for less: even sweeps come out clean, and staying in one spot makes it run, which everybody can see. Tune the engine yourself by locking each cylinder where it runs smoothly, and it can end up better than the mechanic's.
- A good looking car adds to your style, and part of the work counts when you trade the car in.
- Test tour: "Work on your own car".
- More for the car you bought: a sound system that plays on when you step out and is heard down the street, a hidden compartment in the trunk, armor, tires that never come off and a police scanner that marks officers on your map while you drive. T by the car turns the music on and off. Late at night in quiet neighborhoods, loud music gets the police called.
- Police who arrest you in or beside your car now search the trunk too, and take what they would take off you. What is in a hidden compartment stays there, the most illegal crates first.
- Fix a car with your own hands. Every car has a spare wheel: tighten the nuts across from each other and stop in the green. At a garage or chop shop you can hammer the dents out by swinging as the ring meets the dent, on a stolen car as well where they don't ask for papers.
- Test tour: "A loud car with something to hide" and "Fix a car with your own hands".
- There is a small police station house too. A city with no room for the full one gets it as Central Booking, so no new city keeps police in a lobby.
- Bigger cities get branch stations in other districts, one in a Medium city and two in a Large one, older saves included where there is room. In a branch's district an extra officer walks the beat, police answer alarms a quarter sooner, and crimes draw 10% more heat.
- Fixed: the back door of the police station now shows in the wall where it opens.
- Guards are only as good as their experience and what they carry, and are paid to match. A new, unarmed one costs far less than before and stops part of the trouble. Hand one your bat or pistol, or buy them one, from their card. The card and the hiring line show how good they are first.
- As a corner lookout a better guard spots more police sweeps and puts rivals off more. Sweeps and rivals hit harder than before, and a sweep nobody spots takes half the day's money off your seller too. Corners pay more a sale to go with it.
- The estimate on a corner now counts the custom that comes as the corner gets known.
- Test tour: "Cheap muscle and good muscle".
- You can get behind a crew and help it grow. A corner crew becomes a known crew with a name, a color and more corners, and then a small gang with a seat when gangs sit down. It takes weeks of looking after them, and they decide for themselves.
- What you give a crew shapes it. Guns make them feared, goods make them rich, advice makes them last. You get a cut you set yourself, and they can buy from one of your places every morning.
- Gangs lean on crews you back. Send guards or money, or go there and tell the gang to leave.
- Crews can turn on you, over a big cut, a broken promise, help that never came, business with their enemy or a better offer. They pay late first, then stop answering, then are seen with another gang. After that they quit, attack, talk to police or change sides. Lower the cut, sit down with them, back a new boss, cut them off or go to war.
- Treat a crew well and it turns up when you are in a fight, helps hold your places in a raid, and gets you home when you go down.
- Hustle crews grow in clients. Computers and phone parts make hackers, printers and cards make forgers, phones and SIM cards make hype sellers.
- Test tour: "A crew on its way up", "A gang leaning on your crew", "A crew that has had enough" and "What a hustle crew becomes". The Scenarios tab has a new game, "From one corner".
- People walk with steadier, grounded feet when starting, stopping, turning and switching pace, and use layered upper-body gestures (talking, waving, drinking) while standing, walking or seated.
- Nearby people now vary their walks, stances and habits by person, turn on the spot, step back when backing off and stagger when hit.
- Test tour: "People animation".
- Changing a place's walls and floors is now a renovation job. It takes paint, tile, lumber, bricks or marble: buy them, have them sent round, or lift them off a building site. Then do it yourself, one wall at a time and the floor last, or post crew there. The place takes no customers until it is done. A look bought before needs no materials.
- Garden supply stores sell paint and tiles. The steward at the longshoremen's hall sells marble.
- Test tour: "Renovate a place", and a second scenario, "Fixer-upper".
- A corner can sell two products side by side. It buys no more in all, but each price falls more slowly and the corner turns both ways. The Brick crowd scares the others off.
- You can see what a corner has become. Relaxed and trendy ones fill up with posters, rough ones with torn paper and boarded windows, and the crowd round the seller grows.
- Police sweep corners where heat is high, and take goods or your seller. Post one of your guards there as a lookout: they whistle, and your seller is gone in time. One lookout also covers the corners next door.
- Gangs push in on corners near their own places, set up a seller beside yours and take part of the trade. Post a guard, knock their seller down, or sit down with them and make a deal.
- Sellers who don't trust you may keep some of the money. When it looks light, check the count on the corner's card, then warn them or let them go.
- Gangs sell on corners of their own, each gang its own product, and turn them relaxed, trendy or rough. Rivals on the phone says what they sell.
- Stand near a deal and you catch the nods, the bills and the quiet cash.
- Test tour: "Corners that have changed", "A corner in trouble" and "A corner a gang sells on". The Scenarios tab has a new game, "Two corners".

## 0.69.5

- A debt you can't get out of somebody in person can be made up in goods. Whatever you take of value from a debtor's business or home counts against what they owe. A collection job is done and paid the moment it is covered. For somebody who owes your gambling house, you get the money and their debt goes down. Businesses that have closed down can come up for collection jobs too, and there are always enough valuables inside. Breaking in still counts as breaking in.
- Test tour: "A debt at a place that closed down".
- Bust up jobs. People who trust you a little may pay you to wreck a business: smash its two pieces of equipment and go back for the money. Hurt somebody in there and you get half.
- Every business has equipment you can break, with your hands, a weapon or a gun, job or no job. The owner loses a great deal of trust in you, and police come if anybody sees.
- A wrecked shop shuts for the day, does less trade while things are broken, and pays for new ones out of its till. A poor shop stays broken longer, and may go under.
- Corner crews can be sent to bust a place up, or to collect a debt you are owed or were asked to collect. You get most of the money.
- Smashing up a shop that refused to pay you protection now leaves its equipment broken too.
- Test tour: "Bust up a place".

## 0.69.4

- Stolen cars no longer stay yours. They get hotter by the hour: officers who see one may run the plates, and one left standing gets towed with what is in its trunk, sooner from outside your own places. A line above your health bar says how hot it is.
- Chop shops and garages pay most for a car you bring straight in. Parked at their door it is out of sight and its heat stops rising. They can respray it once for $150, which only buys time. Garages that aren't yours refuse a car the police are looking for.
- Taking several cars in one district brings an extra officer and alarms on the cars there for a few days.
- Test tour: "A stolen car that will not stay yours".
- Fertilizer spray for weed, $20 a can at the garden supply. Pump the bottle and mist the leaves: an even pass takes up to 8 hours off a crop, once a day a plant. A second spray that day, or lingering on one spot, burns leaves, and sprayed plants with no fan can catch mold. Operators use sprays off the racks only if you switch it on from their card.

## 0.69.3

- You can knock on the door of any home. Whoever is in comes to the door and talks, so you can reach people, hire them included, without breaking in. "Can I come in?" gets you asked inside once they know you a little. Walk in without being asked and they call the police.
- Everybody on the street now has one home of their own, and is there when they are not out. A contact who names somebody gives you the address and the door, and that person waits in for a day and a half.
- A door nobody answers tells you when they are usually back. Late at night, or with the police after you, people keep the door shut. The lock, renting and buying are on X.
- Test tour: "Knocking on a door".

## 0.69.2

- Hand trucks: $60 at a garden supply, garage or pawn shop. One moves up to four crates on foot, stacked where you can see them, and what you buy in a shop lands straight on it. Boxed furniture takes two spaces.
- You push it at less than walking pace, slower the more is on it and slowest on stairs and curbs. It goes through doors and into elevators. You can't fight with your hands on it, but one click or G lets go.
- Park it anywhere and it keeps its load. Leave it loaded in the street for more than half a day and crates start to go missing. With nothing on it, it folds into a car trunk.
- The Grow house scenario starts with a hand truck in the room. Test tour: "Hand truck".
- Shopkeeper jobs are no longer taken just by asking. You see the job, the pay, the time you have and what missing it costs, then say yes or no. Saying no costs nothing.

## 0.69.1

- Selling to somebody in the street no longer brings a wanted star every time. The offer shows the risk and why. Somebody watching may call the police, and you have about 20 seconds to get clear. Only an officer who sees the sale wants you at once.

## 0.69.0

- The test tour has a Scenarios tab with bite-sized games. The first, Grow house, has you turn one planter into $3,000 of weed sales, ticking off tasks as you go and keeping count of days, money and losses. It has its own saved game.
- The weed chain has more feel to it. Soil, water, leaves and steam fly as you work, the hand-work picture shakes on a slip and stamps your result, and a street sale ends with a nod, flying bills and cash that rings longer the bigger the deal.
- Moldy plants give off glowing sick-green motes, so you can spot them across a room.
- The longshoremen's hall is now a big warehouse with a high roof and a street door, with an office where the hall steward works and a break room. It takes over a whole ground floor near the pier. A saved game moves there with everything you have done with the hall.
- Central Booking is a police station of its own now, on an open block near home: brick, blue lamps, and police cars in a fenced lot behind it.
- Inside are a front desk and holding cell, a squad room, the captain's office, an interrogation room and a locker room with a door out to the cars. The armory is in the basement. Officers are on duty.
- An arrest leaves you at the front desk, facing the door.
- Older saves get the station too. Nothing you own moves or changes. Where no block is open (mostly Small cities), it goes in the Memorial park, beside the obelisk. A city with room for neither keeps the old lobby station.
- Test tour: "The police station house".
- Motorcycles turn more gently and no longer slide their back wheel out. Crash one and you are thrown over the bars, land in the road and get up, while the bike drops where it hit.
- Grow lights glow pink, and circulation fans spin with a soft sound of moving air.
- You can name the places you rent or own: Empire on the phone, under Your places. A name goes when the place does.
- Cutting a chain now takes bolt cutters, held in your hand (press 2). Garden supply stores sell them for $75.
- A place with its power cut, or one you are locked out of, is dark inside.
- An order left outside for more than 12 game hours can be stolen. You get a warning first, and nobody takes it while you are close by or a guard is posted there.
- Redecorate the places you own or rent. On the phone, under Empire, "Walls and floors" gives each one a choice of nine wall and floor pairs, the three club looks among them. Each costs cash once for each place (more for a bigger one), and going back is free.
- Test tour: "New walls and floors".
- The title screen's logo follows the mockup's lean and size, drawn sharp in the game: brick and graffiti with deep block sides, banded gold and a chain. It shines, swings and pulses softly on the beat.
- Cellar clubs have a walled washroom by the way in, with two stalls and a basin.
- Some of the roomier cellar clubs now go down two storeys, with a balcony, a stair up to it and VIP rooms. The widest one-storey clubs have a walled VIP room.
- Cellar clubs have a long bar, a roped VIP platform, sofas and tables, and each comes in one of three looks: neon dive, gold art deco or industrial rave.
- A cellar club puts on one of four things: a DJ and dance floor, a live band, a cabaret with a grand piano and a singer, or a card room with gaming tables, slot machines and a cashier cage.
- A cellar club you already own, or have things in, keeps its size. It gets the washroom if nothing of yours is in that corner.
- Test tour: "Washrooms, balconies and VIP rooms".
- Skyscrapers, and about half of the other buildings of nine floors or more, have fob readers. Some lock every floor above the ground, the rest the top half. The lift does not stop at a locked floor, and the stair door there only opens from the floor side. It cannot be picked.
- Get the building's fob by paying the caretaker from the lift panel, by picking the caretaker's key cabinet in the basement, or with house keys lifted from somebody who lives there.
- You need no fob where you live, own, rent or keep things, or on a floor where a job, a meeting or a call is waiting for you.
- Test tour: "Fobs for tall buildings".
- Eating has a sound, a quick crunchy chew.
- Q eats whatever food you carry: snacks first, then a candy bar or gum, then a meal to go.
- You can punch a punching bag of yours. Five punches warm you up, and your hits land 15% harder for 8 hours.
- A corner crew spends most evenings at your pool hall, from 6 PM. Walk up to them to meet them.
- Sewing machines have their own steady stitching sound.
- Abandoned cars are now the rusted car model.
- Muscle cars, off-roaders, limousines and sport bikes now lock by key fob. No slim jim or hot-wiring: you need a fob scanner, $900 at a phone shop or chop shop, and copy the code off the dial. Dragging the driver out of one in traffic still works.
- Key fob lock, a new piece under Protect on the phone ($650). Where one stands, burglars get in about a third as often, and a gang raid takes longer to get there and is more likely to fail.
- Test tour: "Cars with key fobs" and "Fob locks on your places".
- Corners. Put a runner on a corner you hold and pick what they sell: weed, vapes or Brick (as chips). Look under Empire on the phone once a corner is yours, or on a runner's card.
- Each product draws its own crowd, in the districts and hours that suit it. Weed is steady, vapes follow the trend from day to day, and Brick brings in the most cash but costs the most to stock and draws the most police.
- A corner only buys so much in a day, and selling there brings the price down in its district. The estimate on the phone counts that, and what police take, over the week to come.
- Selling changes the corner over some days. Weed makes it relaxed, which helps corner stores, diners, gas stations and liquor stores. Vapes make it trendy, which helps electronics, records, clothes, video stores and arcades. Brick makes it rough, which hurts every shop there but makes property cheaper. It wears off slowly once you stop, roughness slowest.
- Your seller stands on the corner during their hours, with customers coming and going.
- Test tour: "Selling on a corner".

## 0.68.0

- Weed takes 3 days to grow instead of 16 hours, through seedling, leafy and flowering stages, and gives 26 instead of 20. A new game's plant starts half grown.
- Water plants every day. Let one go dry and it grows slowly and gives less, and past most of a day dry it comes out as dry weed, which sells for less and can't be used in machines.
- Each planter has a grow light that draws power and costs $8 a day while something is growing.
- One worker looks after 5 machines. An oven makes 6 edibles a batch instead of 10.
- Mold spreads between crowded plants without circulation fans (a new item, one for every 6 plants). Pests eat the crop until the place is sprayed. A carbon filter now covers about 4 plants or machines.
- More than 8 lights in one place gets noticed by police and then federal agents. Thieves go for farms of 3 or more planters close to harvest; a camera and guards put them off.
- Old saves: whatever was already growing or baking finishes under the old rules.
- Test tour: "Growing takes three days".
- The game is now called Justle World, on the title screen, the window and the app. Your saves stay where they are.
- A new title screen. "Justle" is painted in graffiti on brick, "World" shimmers in gold with a Cuban link chain swinging from it, and an original 90s rap beat plays until you start. The Sound option turns it off.
- Motorcycles. Three of them, a street bike, a sport bike and a steam bike, stand at kerbs and ride in traffic. Steal one with no door to force, or drag the rider off.
- You can see yourself riding. A bike leans into bends, and a hard crash throws you off it. Parked bikes rest on their stands.
- Garages sell motorcycles too. Each comes in three paint colors, and chop shops pay less for one than for a car. A bike has no trunk, so your loaded car stays yours while you ride.
- Test tour: "Motorcycles".

## 0.67.0

- Art galleries. One or two shops in every city are galleries now, in old saves too. Buy one like any other business and use it to launder money: pay cash for paintings, hang them, and offer them to collectors who pay clean money into your bank, less 15%.
- Guests pay at the door of your gallery (free, $10, $25 or $50), and a house bar brings more of them and sells them drinks.
- Some paintings offered to you are forged, unless you pay an appraiser. Cameras and guards stop thieves walking off with them.
- You can now be invited to openings at other galleries in the city.
- Test tour: a new check, "Your own art gallery".
- Rats and roaches indoors, far more often in poor districts than in well-off ones.
- Pest spray, sold at corner stores and garden supplies. Look at a rat or roach and press E to clear the whole place for some days.
- Pest control for pay: calls come in under Empire on the phone, and shopkeepers pay if you spray their place while it is open.
- Crew can be sent to spray, or kept on pest control from their card.
- Test tour: "Rats, roaches and pest control".
- Two sewing machines (order them from the phone, under Machines). The denim sewing machine makes knockoff denim from denim cloth and heavy thread, and the bag sewing machine makes knockoff bags from faux leather and bag hardware. The streetwear shop sells the supplies.
- Sewn goods can come out with crooked seams. A stitching lamp, a new piece under Protect, makes that rare.
- The knockoff clothes from the DTG printer are now called bootleg t-shirts. The ones you already have are kept.
- Two new rare imports from the longshoremen's hall: designer bags and designer glasses.
- Test tour: "Sewing knockoff denim and bags" and "Designer bags and glasses".
- Meals can be bought to go. Pick "To go" under "Eat something" in any diner, bar or corner store, carry up to 4, and eat them from the Bag page. They keep until eaten.
- At a food cart, X takes a snack with you in your pockets (Q eats it).
- Test tour: new check "Food to go".
- Furniture can be searched: drawers, wardrobes, kitchen cupboards, fridges, bookcases and lockers in other people's homes, offices and back rooms. Each gives up what is in it once, until it is restocked days later, and anybody who sees you going through their things reacts.
- Racks in stockrooms, warehouses, storage cages and plant rooms hold different amounts of goods, taken one at a time. Every warehouse has at least one.
- Stray stacks of cartons are gone from lobbies, hallways and boiler rooms. They stay where goods are stored or delivered.
- Test tour: "Searching furniture and racks".
- Construction sites turn into brand new buildings: the first after six days, then one every four. Downtown they are offices over a shop, in industrial districts warehouses with lofts above, and elsewhere homes. Each gets its own street number and nothing else moves.
- A new building stands bare at first. Over the next days the shop opens, firms and warehouses move in, and neighbors take up the homes. A place you buy or rent first is left to you.
- Test tour: "Sites become buildings".
- Every business has its own brand: a logo, colors, lettering and a slogan, different in every city. Branches of a chain and offices of a corporation look the same wherever they are.
- More kinds of signs: painted boards, neon, light boxes, raised letters, hand-made signs, signs that stick out over the pavement, printed awnings, and lettering, hours and notes on shop windows. They fit the district, its money and the trade.
- New games give independent shops more varied names. Saved games keep the names they have.
- Billboards, bus stops and posters advertise products, films, radio stations and shops made up for your city. A shop's advert gives its real address, and the supplies you buy show who makes them.
- Adverts follow the game: council candidates before a vote and thanks after it, new laws, police notices where it is hot, your own places, and "This space to let" when an advertised shop closes for good.
- Signs show their age: faded paint, rust, dead neon letters, torn posters, graffiti, and old painted adverts on high brick walls.
- Houses in the suburbs are rebuilt inside. A single family house has one front door, a back door from the kitchen to a fenced yard, and bedrooms upstairs. A duplex has two front doors, left and right, with the house split down the middle. A house costs $2,400 to buy and a duplex half $1,600.
- Penthouses in buildings of five floors or more can now have loft ceilings two floors high: brick and timber lofts ($13,000) or open-plan ones with a kitchen island ($16,000). Some keep the old layout.
- A house or penthouse you already own or have things in stays as it was.
- Test tour: a new check, "Loft penthouses", and "The suburbs" is rewritten.
- People's clothes, hair, shoes and tattoos no longer sparkle with light and dark specks on some graphics cards. Fine cloth grain fades out before it gets smaller than a pixel, and satin, leather, shoes and hair shine less.

## 0.66.0

- Fixed: people in the alleys between blocks sat in mid-air. Their tables and chairs were there all along but were never drawn, and neither were the stalls, planters, tents and strings of lights around them. You see them all now, and can't walk through them.
- Phone booths, news boxes and mailboxes face the pavement instead of the road.
- Barrel fires burn with moving flames, sparks and smoke, and light up the ground at night.
- Steam hisses out of street vents and some manholes now and then, for a few seconds at a time.
- Back doors on most buildings. They lead through the staff room to the hall, so you can slip in or out the back.
- New games only: chain link fences split up the yards behind buildings, and the narrow alleys into them have gates. Some gates are locked, but there is always another way through.
- Fixed: the police sometimes couldn't find their way through a narrow alley to somebody hiding behind the buildings.
- Test tour: a new group of checks, "New 11: streets and back alleys".

## 0.65.0

- A new machine, the cutting table (order it from the phone, under Machines). It takes 2 Brick and turns out 10 Brick chips in two hours, and works like a drying rack: crew can run it, or you can cut the batch yourself for a bigger one by drawing the blade down the scored lines. It can draw smell complaints, which a carbon filter stops.
- Brick is now cut into chips only at the cutting table. V and the storage rack no longer break it by hand.
- Fixed: in the games for working a batch by hand, the key hints no longer stack into wide bars that push the title off the screen.
- Test tour: a new check, "The cutting table", and "Brick chips for small deals" is now about selling them.

## 0.64.0

- Floating markers in the world show where you have something to do: gold to collect, green to hand something over, blue to meet somebody, red for trouble, and white for your own map marker. They cover jobs, parcels, dead drops, sit-downs, raids, places chained over unpaid bills, parties, hotel orders, goods owed, crates left for you or landed by train and boat, and envelopes nearby.
- The lines people say over their heads are bigger.

## 0.63.0

- Spaces can be rented as well as bought: a deposit of two days' rent, then rent from your bank each morning. You can pay what is owed, buy the place or give up the lease from Empire on the phone.
- Unpaid bills give you three days. A rented place is then chained up. An owned one loses power and water until you pay, and is foreclosed if you owe more than ten days of upkeep.
- A chain can be cut with bolt cutters. Two days after it goes on, the place is emptied and whatever is still inside is lost. A foreclosed place pays you back half its price less the debt.

## 0.62.0

- Your own pool hall and gaming den: a new Order shelf, Pool & games, sells a pool table, punching bag, arcade cabinet and LAN desk. Any place you own with them takes table money, which is left there as cash at closing.
- People looking for work turn up: muscle at your hall, hustlers and hackers at your den. Watch them for a few nights or stand them a game to learn how good they are and whether something is wrong with them, then sign them on.
- Pool tables and arcade cabinets share a room with gambling tables or a club, and bring those more players.
- Test tour: "Your own pool hall" and "Your own gaming den".
- Goods no longer change hands with a gang at a shop's front door. One or two of theirs wait with a car in the yard behind a building near their shops, to take what you promised or to stand by the crate you are owed.
- A deal at a sit-down is final. The boss says it is done, gets up, and walks out to the car, and can't be talked into another.

## 0.61.0

- Six more import-only goods off the longshoremen's hall: mountain coffee, unreleased sneakers, prototype processors, raw silk, French perfume and import pressings. Each ship now brings three kinds, one crate of each, and shops of many kinds across the city buy them, including liquor stores, gas stations, gyms, tattoo parlors, record stores and arcades.

## 0.60.2

- A loading bar on the title screen. The buttons come up once everything is ready, the people included, so nobody appears late during play.

## 0.60.1

- Fixed: after the 0.59.0 update the game could sit on the title screen for most of a minute without its buttons. The buttons now come up right away. The first time, people appear a few seconds later.

## 0.60.0

- Loaders in the street now carry their boxes in their arms as they walk, instead of the box hanging in the air in front of them.
- Everybody carrying a crate, your crew too, holds it with elbows bent and both palms flat underneath.

## 0.59.0

- People look far more varied: new faces, builds, heights, skin tones, 28 hairstyles, nine kinds of beard, freckles, scars, tattoos, makeup and dyed hair. Everybody is still a grown adult.
- 38 tops, 17 kinds of trousers and skirts, ten kinds of shoes and 20 hats, with patterns, lettering, leather, denim, fur and knitwear. Bags, tool belts, ties, scarves, chains, watches, gloves, headphones and earrings.
- Clothes fit the place and the hour. Offices and money downtown, party clothes there after dark, artists in old town, streetwear in the projects, dock hands and mechanics in the industrial district. People at work dress for their trade, from cooks and barbers to hackers and tattooists.
- People busy in the street dress for it, each in their own way: ball players in jerseys, builders in hard hats, food vendors, anglers, muralists, street preachers, marchers and yoga classes. The suburbs and the new shops have their own looks too.
- Rival gangs are told apart by how they dress instead of a color. Each has one signature piece and its own style, every member wears it their own way, and bosses stand out. Corner crews have their own look.
- Police, federal agents and security guards have several uniforms each, and are still easy to spot.
- Hands look right: fingers curl toward the palm instead of bending backward, thumbs sit beside the hand, and fists close.
- People stand and walk on straight legs with their feet flat on the ground, and shoes have flat soles and rounded toes instead of points.
- Clothes hang like clothes. Trousers have a cut, from tapered and straight to baggy and flared, and fall to the shoe instead of following the leg. Shirts and jackets drop straight from the chest, and sleeves are open tubes with a proper end. Hems and cuffs are cut clean, and a long coat spreads out on the seat when somebody sits down.
- Arms keep clear of big bodies and thick coats, and long coats and skirts move around the legs instead of letting them through.
- Test tour: a new group of checks, "New 10: how people look".

## 0.58.0

- A livelier city, in new games only. Saves you already have keep the city they were made with.
- Suburbs: a new kind of district, with houses, porches, pitched roofs, lawns, hedges and yards.
- Every kind of district has its own architecture: gables and shutters in the old town, bay windows on row houses, balconies and murals on the projects, saw-tooth roofs and stacks on factories, fins and lit canopies downtown.
- Skyscrapers. A Large city grows several of 20 to 34 floors, each with its own top, a medium one gets a few lower ones, and you can take the lift up them.
- New landmarks you can go inside: a theater, a museum, a capitol, a textile mill, a market hall and an observatory. There is also a big wheel that turns, a city gate, a fountain and a water tower. Each type of city and each map has its own.
- Gas stations with pumps and a shop, parking garages with ramps, strip malls and building sites.
- Six new businesses: gas station, liquor store, gym, tattoo parlor, record store and arcade.
- Nine fast food chains, seven clothing chains and three gas brands, each with its own colors, sign, fittings and names for what it sells. Prices and effects are the same as before.
- People have things to do: food carts, buskers, chess, basketball, cookouts, yoga, a card hustle, fishing, dog walking, gardening, building work and more, by day and by night. You can buy a snack, tip a busker or bet on the red card.
- Cats and dogs you can pet, pigeons, gulls, sparrows and crows that fly up when you come close, and rats after dark. They make sounds too.
- Fixed: drivers on a route paced back and forth outside a shop that was closed for the hour. They now go to its door and back.
- Fixed: now and then the table at a sit-down was set right inside the door, so you couldn't get to your chair.
- Test tour: a new group of checks, "New 9: a livelier city".

## 0.57.0

- Sparkle is made like a crystal drug now. Glint salts grow into raw Sparkle in a crystal tank, and an inhaler press loads it into blank inhalers. The corner store sells the inhalers. The salts are at the garden supply now, not the electronics shop.
- Two new jobs by hand: lift each crystal from the tank when it is full grown, and drop doses into a turning inhaler cartridge. They replace catching light and the bells.
- Old saves keep their machines and goods under the new names. Glass stones left in a press become blank inhalers.

## 0.56.0

- A firm with several floors now has each floor to itself: one open space behind double doors, with reception, rows of cubicles, manager offices along the windows and a conference room.
- Let offices vary more. Some have a manager office and a meeting room walled off, and some are double size, with two hallway doors into one space. Empty offices for sale are as they were.

## 0.55.0

- Brick chips, for small deals. Press V while carrying Brick to break one into 5 chips in your pockets, or use the button on the storage rack. Offer chips to people in the street, or sell them at corner stores, barbers, laundromats and garages.
- Test tour: new check "Brick chips for small deals".

## 0.54.0

- Corner crews have a pool hall. They stand on their corner from 8 AM to 6 PM and spend the evening at the hall until 2 AM, with pool tables, a bar and a jukebox.
- Hustle crews: three small crews that work on screens and benches, not corners. Send one to run a hustle online, lose a paper trail, dig up a gang or run off a batch of copied goods. Like corner crews they fail often, do better with what you lend them (burner phones, phone parts, blank discs, a car), and can join you or leave town.
- They sit in a gaming den from noon to 4 AM. You find them on the local board (the new Board program on your computer, or the phone's Online page), or by walking into the den. Nobody on the street will tell you about them.
- Both rooms are marked from the Rivals tab once you know somebody who goes there. Saves from before get them.
- Test tour: new checks "The pool hall", "The gaming den and hustle crews" and "The local board".

## 0.53.0

- Gangs come to you too. If you have a guard at a place, a manager or a captain, a gang that wants to talk tells them, and they tell you. Before you answer you can have it looked into, send money ahead, or take that person with you, or turn it down.
- An angry gang may mean to jump you at the table. Going alone into that is a fight.
- Test tour: new check "A gang asks for you".
- The police help when you are attacked and have done nothing: an officer who sees or hears it comes over, or a bystander calls. Attackers run or are put on the ground. Hit or rob them first, or have a weapon out, and you are on your own.
- Test tour: new check "Police step in when you are attacked".

## 0.52.0

- A trade at a sit-down now works both ways. What you get waits outside one of the gang's shops for you to collect. What you offer, you have two days to bring them, and you can promise goods you don't have yet. Hand it in at their shop door or to any of their people.
- Come late and they grumble. Never come and your word drops, any deal between you breaks into war, and without one they get angry and may come for one of your fronts. A gang on good terms with you waits longer.
- Test tour: new check "Keeping your side of a trade".

## 0.51.0

- Rare imports. Once the longshoremen's hall knows you, the steward sells a crate of vintage cognac, red saffron or raw emeralds off each ship, every third day. Nobody in the city can make them. Bars and barbers, diners and corner stores, pawn shops and jewelers pay well for them, a few at a time.
- Test tour: new check "Rare imports".

## 0.50.0

- Your workers carry what they move. Operators take crates between their machines and the racks, runners leave with one, and drivers carry them between the van and each stop.
- Test tour: new check "Workers carrying crates".

## 0.49.0

- Standing orders. With three or more crew, Empire on the phone has a page where you say once how they are looked after: meals or coffee, when to get a night off, what to answer when they want more pay, and washing. It can cover everybody or one line of work, and has a daily spending limit.
- "Wants a word" is now red, and that person's row is marked.
- Test tour: new check "Standing orders".
- Test tour: "A bigger gambling house and its bar" is now set in a warehouse hall you rent, with the tables spread out and room to walk between them.

## 0.48.0

- People say things. Short lines pop up over their heads: small talk, a word and an answer between two who are close, what a worker is off to do, and shouts when a fight or a scare starts. Options turns them off.
- People no longer walk through walls, fences or posts. It happened most after somebody had run off, and when a worker finished a shift.
- Test tour: new check "Street chatter".

## 0.47.0

- City Hall is now a building of its own: a stone hall with columns and a copper dome on a square near the middle of town. Inside are an entrance hall with the clerk's counter, the council chamber, a records office and the mayor's office.
- Each council member has an office in their ward and is there from 9 AM to 9 PM instead of on the pavement. The City page marks it on your map. Challengers still campaign in the street.
- Saves from before get both. A few small cities have no room for the square and keep their council where it was.
- Test tour: new checks "The new City Hall" and "Council offices".

## 0.46.0

- Bigger jobs that carry goods now start with a pickup: a dead drop by the bins, the trunk of a parked car, a basement lock-up or a shop's back room. Then you take them where they go.
- A new kind of bigger job: fetch somebody's package and bring it to them.
- A bigger job no longer points you at a locked door. Where a shop will be shut, or shuts while you are on the way, you leave the parcel at a dead drop.
- Test tour: new checks "A package in a basement", "Parcels in a car trunk" and "Drop-offs after dark".

## 0.45.1

- You can pack up a stocked club bar. The club menu has a new "Take the stock out" button that sets everything down in crates.

## 0.45.0

- You choose how long to sleep or rest. A bed or sofa now opens a small menu that shows when you will get up, and your energy and health by then.
- A bed gives 25 energy an hour and a sofa 20, so a short nap in bed no longer fills you up.
- Test tour: new check "Choosing how long to sleep".

## 0.44.0

- Exclusive deals: ask a shopkeeper who trusts you to buy only from you. It lasts ten days, and you can renew it in the last two.
- While it lasts the shop wants 50% more, pays 8% more, and no gang can sell there or move in. A gang that holds the corner won't like it.
- They may say no, and you see roughly how likely a yes is before you ask. You only pay if they agree. It costs $150 to $700, and less if somebody on your crew is family or a friend of theirs.
- A hotel can be asked too, once you have filled two of its orders. Its next orders are 40% bigger.
- The Empire page lists your deals and how long each has left.
- New legacy goal: be the only supplier of a hotel. New trophy for having nine deals at once: a brass beer tap.
- Test tour: new check "An exclusive deal with a shop".

## 0.43.0

- The longshoremen's hall: the dock union has a hall near the pier. They sell nothing and buy only the best: imported whisky, top shelf, cigars and cured jars, by the full barrel, at 30% over street price. There is room for four barrels, and they finish one a day.
- They deal with nobody they haven't been introduced to. A friend who owes you a favor can do it, or the dockmaster for free once you are in business together.
- The smuggling contacts work indoors now. The dockmaster is in the hall and the station master has a freight office near the station. Both doors are always open, and the Smuggling page marks them on your map. Your standing with them carries over from older saves.
- After you pay the station patrol, their 45 seconds start when you reach the platform. You have three minutes to get there.
- New legacy goal: sell to the hall while you hold its corner.
- Test tour: new check "The longshoremen's hall", and "Smuggling by rail and river" now starts in the freight office.

## 0.42.0

- Corner crews are a cheap, risky way to get things done early on. They can go after somebody in a gang, rob a gang's shop, hold a corner in your name for five days, or find you a crate of something.
- Their chances are low to begin with, and differ from crew to crew. They ask for what they are short of. Lend them a gun, something to swing, a car or burner phones, and the odds go up. You see roughly how good the chance is before you pay.
- If it works, you get your things back. If not, they are gone, and the crew may be hurt, picked up by the police, or off with your money. A gang may find out who paid.
- Crews get better with practice, and when they trust you.
- You find crews by running into them or through people who trust you: ask who does odd jobs, or wait for a friend to bring it up.
- Going after a gang costs $500 now instead of $1,000, and works far less often unless you equip them.
- Test tour: new check "Hearing about a corner crew".

## 0.41.0

- Planning a delivery route now happens on the full-screen map. Drag and zoom it, see the shop pictures, and use Filters to find a kind of shop.
- Click a building to add a stop, or click a stop's number to set its orders. The route's driver, cash and schedule are in the column beside the map.
- Test tour: new check "Planning a round on the full map".

## 0.40.0

- Bosses no longer stand outside shops. They stay in their safehouse, and the only ways to see one are to find it or to be invited.
- To get a sit-down you work your way up. Become a face their people know, have one of them pass a message, settle with a lieutenant, and leave a deposit with the right hand. Then the boss gets in touch, and you agree to meet from your phone. The Rivals page shows where you stand and who to see next.
- You get the deposit back when you sit down. Don't answer or don't turn up, and it is gone. Once you have met a boss, one message is enough.
- Gang members don't trust strangers. Hang around their shop and they come at you in about half a minute, while somebody they trust can stand there all day. They give no names and buy nothing in bulk until they know you.
- Talk to them, buy drinks, or ask a shopkeeper nearby who owes you a favor to put in a word. Hurting one of them sets you back.
- Saves from before this remember the gangs you have dealt with.
- Test tour: new checks "Gang members who don't trust you" and "The way up to a boss".

## 0.39.1

- Attack a boss at a sit-down and they no longer vanish when you step back. Badly hurt, they run to a car at the kerb and drive off, from a park bench or a back room.
- A captain in jail: the two ways out are side by side on their card, bail or the sergeant, with what each costs and whether it stays on their record. You only need one.
- Waking up at the clinic or Central Booking, what happened is one line to a sentence and stays up longer.

## 0.39.0

- A sit-down is a real trade now. Both sides put things on the table: deals, cash, goods, a front, where another gang sleeps, or a cut paid every day for ten days.
- The boss opens with what they want for a deal, and it is rarely just cash. Only the greedy ones take cash for everything. Every gang is short of some goods and pays more for them.
- How even it has to be depends on how you stand. An angry gang wants more than its side is worth, a friendly one lets things go, and one that is losing a war pays you.
- Too many bad offers and they walk out. Offer more than is fair and they are less angry with you.
- Miss a day of a cut you promised, and your deal is broken.
- Test tour: new check "Trading at a sit-down".

## 0.38.1

- The game does less drawing work each frame: doors and windows that are far off or behind you are skipped, and closed shops' lights cost less.

## 0.38.0

- People have needs like yours now: energy, meals and style.
- Crew who work days or nights sleep between shifts and stay fresh. Somebody who works around the clock is tired after about three days. They work slower, spoil part of a batch, fight worse and draw more heat, and may ask you for more pay.
- To help, put a bed or sofa where they work, give them a night off, or bring them coffee. One bed is enough for one person.
- Buy your crew a meal, and it does for them what it does for you: noodles for steady hands, a burger for a fight, steak to take less damage.
- Send a runner for a wash and a haircut and they get slightly better prices. Somebody who never goes home ends up filthy and gets worse ones.
- Everybody else gets tired and dresses their own way too. You can read it when you talk to them. Buy them a coffee once a day, and it means more to somebody who is tired.
- Test tour: new check "Tired crew".

## 0.37.0

- Your crew work shifts now. Each worker's card has Days (8 AM to 8 PM), Nights (8 PM to 8 AM) and Around the clock. Half a day costs about 60% of the pay and takes up half a place on your payroll, so two people can split a day at one place.
- New people start on days. Crew in a game you already have stay around the clock until you change them.
- Workers walk in when their shift starts, have a smoke outside or go for something to eat halfway through, and walk home at the end.
- Night work draws less heat, but runners can only sell to shops that are open. A place with nobody there at night is easier to break into, and anybody on shift helps when it is raided. Guards only guard during their shift. Managers work nights, when tables and clubs are open.
- A driver whose shift ends finishes the round, then rests until the next shift.
- The rest of the city keeps hours too. Shopkeepers and gang lookouts walk home at closing time instead of vanishing, offices empty in the evening, homes empty by day, and streets and roads get quieter through the night. Muggers prefer the dark.
- Your phone says when the people you know are usually out.
- Test tour: new check "Shifts for crew".

## 0.36.0

- Tracers now start at the tip of the gun in your hands, and at the gun of whoever is shooting at you.
- Every shot has a flash, a curl of smoke and, from a pistol or submachine gun, a casing.
- Walls, pavements and shop windows keep bullet holes for a minute, with dust, chips and sparks as they are made. Cars throw sparks, and people bleed.

## 0.35.1

- A runner or anybody else driving a route is no longer also walking around somewhere else.
- At each stop near you, the driver gets out of the car or van, walks to the rack, counter, contact or door, and comes back. The van waits for them and then drives on.
- Test tour: "Delivery routes and vans" is updated, so it asks to be tested again.

## 0.35.0

- Envelopes left lying at your safehouse can now be stolen. A break-in takes the ones that have sat there overnight, along with loose cash. A camera or a guard makes it rarer, and money locked in a safe stays.
- Test tour: new check "Envelopes can be stolen".

## 0.34.1

- Reduced flickering on road markings, shop floors, signs, car textures, and building details, and steadied moving shadows.

## 0.34.0

- Each place on the Empire page shows what it makes and sells a day: a pair of bars for each good, how much is on the racks, and which machines have stopped with three batches waiting.
- "An ordinary day" now counts sales from your places, your own sales, and cash your machines made.
- Sales by runners, hotel runners and clubs count for the place the goods left. What you sell by hand, and what vans sell, is not tied to a place.
- Older saves start with no history. Test tour: new check "What each place makes and sells".

## 0.33.0

- A police sergeant who trusts you can lose the case on a captain who is in jail. It takes cash and a favor. The captain walks out at once with a clean record, which also makes their next arrest shorter and cheaper.
- It has to be the sergeant of the precinct that has them. The captain's card says which one that is, and marks the sergeant on your map if you know them.
- Bail for a captain costs three times what it did, because the police know who they have. Bail for everybody else is the same.
- Test tour: new check "A captain in jail".

## 0.32.0

- Gambling houses come in three sizes: a den, a card club and a casino. Build one up from the house page. A card club needs three tables and a manager, a casino five tables, a seasoned manager and a house bar. Bigger houses draw more players who bet more, keep more regulars, pay staff every night and are noticed by the police sooner.
- New: the house bar ($650), with a bartender. Players stay and bet more, and more of them have too much.
- Test tour: new check "A bigger gambling house and its bar".

## 0.31.0

- New table for gambling houses: the dice table ($750), with room for six and a dealer of its own. Everybody at it rides the same rolls, so it wins and loses in bigger steps than the others. A cheat there slips in loaded dice and the whole table gets lucky until a camera or guard catches them.
- Test tour: new check "The dice table".

## 0.30.0

- City rankings, at the top of the Rivals tab: how you compare with every gang you know of in money, sales over the last seven days, corners and people. What gangs have and sell is what the street says, so those figures are rough.
- You hear about it when you pass a gang in money, or one passes you.
- Gangs you have not come across are left out.
- Test tour: new check "City rankings".

## 0.29.0

- The people in rival gangs are individuals now. Each has a job, something they are good at and a weak spot: a recruiter, an enforcer, somebody who drinks, somebody who can be bought. Taking one out costs the gang what they did for it.
- New item, the corkboard (Order, Room, $80). Put it down in any of your places and it becomes a murder board: photos of everybody you know of in each gang, with string between them and what you have found out. Pick somebody to go after, and their usual spot is marked on your map.
- Nobody is on the board until you know their gang. After that it fills in as you get a look at people, talk to them, fight them or search them, and when shopkeepers near their turf who trust you hear something. You can also ask for a favor, pay a corner crew, or pay one of their own.
- Somebody you leave for dead in the street may live. They come back tougher, with a scar, a new name and a grudge. Search them and you can make sure they stay down. Whoever puts you down makes a name for themselves.
- Without a right hand ready to take over, a gang does not go to war over its dead boss.
- Gang sit-downs in a park or square are on a park bench now, side by side, instead of at a table on the grass.
- Test tour: "A sit-down in the open" is changed, so test it again. New checks "The murder board", "Getting to know a gang" and "An enemy who came back".

## 0.28.0

- Gang sit-downs are held at a table. The boss waits in the back room of a shop or in a warehouse, or now and then in a park or a square, and somebody stands guard. Where is picked at random each time, and it is never the pavement or a doorway.
- The door is open for you while they wait, and the marker leads to the building and then to the table. Take the empty chair to talk, and you get up again when you are done.
- A sit-down arranged in a saved game moves indoors by itself.
- Test tour: new checks "A sit-down in a back room" and "A sit-down in the open". "Four rival gangs" is updated, so test it again.

## 0.27.0

- Cars stop bullets, yours and everyone else's, so you can take cover behind one. Crouch to get your head down.
- Shooting a car damages it: dents, windows that crack and then smash and let rounds through, tires that come off, alarms on parked cars, and now and then a fire in one that is badly shot up.
- Test tour: new check "Cars as cover".

## 0.26.0

- Hold the right button to aim down the sights of any gun. The view closes in, your walk slows, and shots go much straighter than from the hip, where moving now spreads them further. The hunting rifle has a scope.
- Bullets are real things now, for you and for everybody who shoots back. They take a moment to arrive, drop over distance, lose some force at the end of their reach, and stop at walls and doors. A streak shows where each one goes.
- Somebody shooting at you can be beaten by moving: sprint across them, change direction or step behind a wall.
- Test tour: new check "Aiming and bullets".

## 0.25.0

- Larger firms fill several floors of the taller office buildings, every suite on each, from the second floor up. The board by the door gives them one line with their floors.
- Test tour: new check "Firms on several floors".

## 0.24.0

- Office floors are divided into suites, with up to three firms on a floor. Some shops downtown and in the old town now have a floor or two of offices above them, with homes over that.
- Firms rent most of the offices. A board by the street door lists who is in which suite, and the map and the lift list them too. A business upstairs that shares a building with them is on the board and has no sign of its own on the front.
- A firm's door is open from 9 to 5 and locked otherwise. Offices a firm rents are not for sale. The empty ones still are.
- A saved game keeps a building as it was if you own something in it, or anything in the game points at a room in it.
- Test tour: new check "Offices and their tenants".

## 0.23.0

- Crew in trouble stand out on the phone: red in jail, orange too hurt to work, yellow hurt but working. The People page lists them first, and tapping one opens their card.
- A running scheme shows a progress bar, and a second one for the step under way.
- Test tour: "Charts of your places" says which bars and blocks to point at and what should happen.

## 0.22.1

- Goods and small things in shops and homes no longer float. They now sit flat on a counter, table, machine top or the floor, with nothing poking through them. Before, some hung in the air over chairs and other furniture.

## 0.22.0

- Every building has a street address, shown on a plate over its street door. Numbers run along each street, a hundred to a block, odd on one side and even on the other. Saved games have them too.
- The top of the screen shows the address of the building you are at, and the map shows it when you point at any building, not only shops.
- Jobs, markers, lifts and your place cards say the address. A building with no name is now called by its address, not by its nearest corner.
- Test tour: new check "Street addresses".

## 0.21.0

- Panels on the phone (Tab) appear once there is something in them: protection money once somebody pays, crew once you hire, routes once you have a vehicle, and so on through Empire, Online, Bag, You, Heist and Tables.
- Gangs appear on Rivals and on the map only after you have been on their turf or dealt with them. Corner crews appear once you pass them, and a precinct sergeant once you meet them or run into their officers. A message tells you when you find one. Flying the drone scouts too.
- Saved games start knowing what they have done, and the gangs and sergeants near their own places.

## 0.20.0

- The city has its own sound. Traffic, wind in the trees, water, the power station, buzzing lamps and signs, shops, bars, the elevated train, other people's footsteps, church bells and far-off ships are each heard from where they are.
- Sound fades with distance and loses its high notes on the way. Something far away arrives late, and cars and trains change pitch as they pass.
- Walls block sound. Thin ones let a dull version through, thick ones almost nothing, and an open door or a corner lets it round. Shut the door on a loud room and hear the difference.
- Rooms echo by their size and what is in them: a bedroom is dead, a warehouse rings, a church rings for seconds. Outdoors, shots come back off the buildings.
- Sound comes from the left or right. Gunshots, doors, guards, raids and car horns follow the same rules as everything else.
- Streets change over the day: busy at rush hour, bars at night, quiet before dawn.
- Machines sound more like what they are, and more of them make a sound.
- Fixed the sound of breaking glass, which could fail to play.
- Test tour: new check "The sound of the city". "Computer and machine sounds" is updated, so test it again.

## 0.19.0

- Territory on the map now follows the blocks. Held ground is lightly tinted and edged, its buildings are coloured more strongly, and streets, water and shop pictures stay clear. Rival ground keeps a faint pattern of its own. The small map matches.
- Pointing at a business now shows a card: its picture, coloured tags for who runs it, whether it is open, trading, protection, envelopes, raids and jobs, then hours, owner, trust and turf. The district's figures sit under their own heading.

## 0.18.0

- Phone (Tab) pages now open as you earn them. A new game starts with Map, Bag, Empire, Order, Help and You. People, News, Online, Heist, Rivals, Smuggling, City, Tables and Feds appear when you have what they need, with a message saying so. The "locked" button at the end of the row, or Help then Unlocks, says how to open each one. Saved games start with the pages they have already earned, and a page that has opened stays open.
- Test tour: new check "Phone pages you earn". Other checks open every page.

## 0.17.0

- Lookouts lose patience. The more you hang about a guarded shop, the sooner they come over and shove you, and if you keep at it they attack. Walking off for a few minutes lets them cool down.
- A mugger you chase down and beat drops everything they took.
- A guard at your gambling house comes in through the door when the night starts and walks out to the pavement when it ends.
- Your runners walk off down the street and walk back, instead of vanishing by the door.
- A garage or chop shop takes a stolen car only from somebody it trusts a lot (22).
- Cash on a rack shows as bundles on the shelves, and a safe shows its total in large figures.
- Laundering through your own businesses now loses 13% instead of 10%.

## 0.16.0

- Crashes show on cars where they happened: metal is pushed in, paint scrapes off and lamps go out. The cars you hit take damage too.
- Glass cracks, and smashes at the next hard hit on that side.
- Hits near a wheel work its tire loose until it comes off and rolls away. The car sits low on that corner, throws sparks, is slower, grips less and pulls to that side.
- Past about 70% damage the engine can catch fire. You have 20 seconds to get out and save what is in the trunk. Staying in hurts, and a burned-out shell does not drive.
- Garages list what they see on a car you bring them, with what each fault takes off the price. The list matches the damage on the car. Your own car in part exchange and the crew's vehicles get the same list, and a repair puts everything right.
- Cars from older saves keep their damage and get dents to match.
- Test tour: new check "Dents, glass, tires and engine fires". "Cargo in a battered car" and "Selling a stolen car" are updated, so test both again.

## 0.15.0

- The map fills the screen (M, or Map on the phone). Drag or use WASD to move, scroll to zoom, and jump back to the whole city or to yourself.
- Every business has a picture in place of its two letters. Point at one for its name, hours, owner and district; names appear as you zoom in.
- Right-click to save a pin. Pins stay in your saved game and on the small map, and a click in the list takes the marker there.
- Switch turf, rivals, police, jobs, people or names off, or pick kinds of shop to make only those stand out. The key and the block of text under the old map are gone.

## 0.14.0

- The phone (Tab) has much less to read. Numbers are shown as bars, chips and tiles, and explanations sit behind a "?" beside each heading or appear when you point at a thing.
- Order is split into shelves (Machines, Computers, Protect, Room, Gambling, Clubs, Gadgets), each item a tile that shows what it takes, the power it draws and what can go wrong. Protection tiles say what they stop.
- Help is split into Keys, Making, Risks and Settings.
- The Map page is not changed.

## 0.13.0

- The Empire page on the phone (Tab) now charts your places: totals for power, rack space, cash and risks, what an ordinary day brings in and costs, and a card for each place with bars for power (and what draws it), rack space, cash by where it is, crew against what the place can hide, and each risk covered or not. Click a place's name to mark it on the map.
- Test tour remembers which version you marked a check on. Older marks show as needing a retest, in the list and in Copy report. Your notes are kept.

## 0.12.0

- Every computer now shows its chance of a hack each day. The more its machines make, the higher it is (5% with nothing on it, up to 25%).
- Anti-virus is a subscription in three levels, $10 a day each. Every level halves the risk, and it never reaches zero. A computer that had anti-virus bought outright keeps it as a free first level.
- New crew job, Cyber: each one posted at a place makes a hack there 35% less likely. A second helps again.
- Computers hum and tick, click and chime. Carbon filters hum, stills bubble, disc towers spin and DTG printers whine while they work.
- A vent hood held near a still snaps into place over it.
- A DTG printer shows its four ink cartridges on top, with a red strip when it is running low.
- Racks now take supplies from your pockets, all at once or a few at a time. Food stays with you. A full-pockets message says how many things you are carrying.

## 0.11.0

- Cash drawers slide open, and the bills fly out of them to you.
- Gold sits on a tray in the strongroom, up to three bars, taken one at a time.
- A bank guard walks over if you stand behind the counter, and asks you to leave. Say you will, make an excuse, slip them $100 or tell them to make you. No police unless it ends with the guard drawing. Crouching keeps you out of their sight.
- A check casher's safe can be cracked by ear on its dial (quiet) or drilled (quick, sometimes heard). Its door swings open and it works like a rack for 12 hours: take bundles out or put money back.
- When your health runs out you fall before coming round at the clinic.

## 0.10.1

- Test tour: new checks for everything that came from GitHub, in groups marked "New" at the top of the list. Marks and notes you already made stay.

## 0.10.0

The work from GitHub and the 0.9.0 work are now one game.

- From GitHub: crew who level up, get hurt, go to jail and become captains; schemes the captains run; four rival gangs with bosses, safehouses, treaties, weapons and corner crews.
- From GitHub: fronts that grow corner by corner and protection envelopes; delivery routes and crew vans; smuggling by rail and river; clubs; sergeants, elections and city laws.
- From GitHub: trust, favors and missions; building upgrades and goods shops make on the side; Brick and Sparkle; city types, a home neighborhood, a past, legacy goals and trophies; more shop sizes, upstairs suites and warehouse halls.
- New game asks who you are and what kind of city you want, as well as the map and difficulty.
- The jobs you give crew (which machines an operator looks after, and so on) work as before. Operators, runners and managers are seen walking their rounds.
- Brick's kneader and kiln can catch fire (vent hood or extinguisher). Sparkle's trap and dome can turn out defective pieces (jeweler's scope). All four take power.
- Crew keep trading outside a shop's opening hours. Damage still stops them.
- "Kit" is now soil, seeds and water everywhere.

## 0.9.0

- Every production line now has a random risk and a way to protect against it. Protection is equipment in the same room, ordered on the phone under Protection:
  - Weed (planter, drying rack, oven, vape bench): smell complaints, stopped by a carbon filter.
  - Still and bottling table: fire, stopped by a vent hood or a fire extinguisher.
  - Bills and IDs: a bad batch gets traced, stopped by a UV checker.
  - Disc towers: some discs fail to burn, stopped by a disc duplicator on the computer running them.
  - Phone lab: some phones brick on bad SIM cards, far fewer with a SIM checker.
  - Gold crucible and jeweler's bench: defective pieces, far fewer with a jeweler's scope.
  - Car lift: a tracker in the car brings police, found by a signal scanner.
  - Laundering: audits freeze half of what is in the books, passed with an accountant's desk.
  - Safehouse and backrooms: burglars, made rare by a camera and an assigned guard. Safes keep what is in them.
- The shirt press is now a DTG printer making knockoff clothes. It runs on garment ink (new, sold by streetwear and print shops) and misprints more as its 4-cartridge tank runs down.
- Disc towers take 3 slots on a computer. Towers you already had keep working without one.
- Bigger machines take power, and every place supplies only so much. The Order page and your places show what is free. Places that already held more keep it.
- Flats are now called backrooms.
- Mining pays a little more (2.15 coins a day a rig).

## 0.8.0

- Computers can be used. Press E at one for a late-90s desktop: coin with a price chart, clicks, render contracts, the machines hooked to it, and anti-virus. X boxes it up. The phone's Online page is still there as a quick view.
- Each computer has 12 slots of its own: a mining rig or render node takes 3, a phone wall 4. Render nodes now take slots too, on top of their server rack and drives. Machines you already had before hardware keep working with nothing extra.
- Computers without anti-virus can be hacked, each about a 10% chance a day. Hackers take some coin (20 to 40%), clicks (25 to 50%) or frames off the render in progress (25 to 50%).
- Anti-virus costs $150 for each computer and stops it completely. It stays on the computer when you move it.
- Render contracts pay 20% more, to make up for the computers a render farm now needs.

## 0.7.0

- Online machines now need hardware in the same room: a computer for mining rigs and phone walls, and a server rack and hard drives for render nodes. Order them on the phone. Machines you already had keep working with nothing extra.
- Diners, bars and corner stores serve dishes, and each gives its own boost for a few hours: harder hits, steadier hands, a faster sprint, less damage or faster trust.
- Look sharp while alone on foot and away from your corners, and a mugger may come for your jewelry.
- Jewelry you take off or find goes in your pocket as a real item. It can be stored, worn again or sold.
- Crates fall out of the trunk of a badly damaged car, and a wreck destroys its load.
- Garages pay more for stolen cars, less for dents and for cars seen being taken, and nothing while police are after you.
- Some shopkeepers never deal in anything illegal, however much they trust you. Shops you have already sold to are not among them.

## 0.6.0

- New cities have more places with money: a small branch bank with fewer boxes, and check cashers with cash drawers and a small safe. Games already saved keep their one bank.
- Cash drawers behind bank counters and check cashers' counters. By day, standing up at one gets you seen.
- Small cashbox drawers in strongrooms, with loose cash and now and then a ring, watch or necklace.
- Richer banks sometimes keep gold bars in the strongroom. A jeweler or pawn shop that trusts you buys them.
- Some banks have an armed guard, more often the rich ones and the main bank.
- An arrest now leaves you in the lobby of Central Booking, and being knocked out in a clinic waiting room. Both are on the full map, in saved games too.

## 0.5.0

- Gang lookouts come after you if you show a weapon near them or inside their shop, if the shopkeeper is upset enough to call them, or if they see you start trouble.
- Hang about outside a guarded shop and a lookout walks over, then starts shoving.
- Attack lookouts and some grab a bat, and now and then a pistol.
- Rival raids now arrive by car. They get out, hit the shop, and the last one standing runs back and drives off.

## 0.4.0

- Shops have their goods out on shelves, and you can shoplift them one at a time. Fewer odds and ends lie loose.
- Alarms give you a minute at the keypad, cameras take longer to spot you, and police arrive about 45 seconds after an alarm. Be gone by then and they miss you.
- Closed businesses have their lights off, and nobody stands about in them until opening time.
- Give each operator a whole production line, or pick the machines and racks that are theirs.
- Crew are there to see: operators walk their machines and work at them, runners load up and head out of the door, managers walk the tables.
- Each place can only hide so many of your people. More on duty than that draws federal attention. Crew with the day off do not count.

## 0.3.0

- Water is water now: you fall in, swim, and climb out with Space beside a bank.
- On Cutler Heights and Three Forks, wooded hills ring the city instead of standing among the streets. Games saved before this keep their old layout.
- The police search area shows on both maps, and getting outside it shakes them sooner.
- Police drones are slower, need a clear view of you, and give up once they have lost you.
- Punches are thrown where you can see them, can be stepped away from, and shove whoever they land on.
- The full map marks every business and names it when you point at it.
- The rail by the rooftop door no longer stands in the way.
- Stills and ovens give off smoke while they work.
- Jarring by hand speeds up the longer you hold the button.
- Fronts and the Empire page show what protection money comes in.
- Big money is now physical. Gambling house takings pile up as crates of cash in the house, which you carry, drive, stack on racks or lock in a new safe. Pockets take up to $5,000 from crates.
- Laundering uses cash kept at the shop, carried in or in your pockets. The Ledger AI only washes what is kept in its shop.
- People who trust you a lot will wash cash through their own books for a 30% cut.
- Carrying or driving large parcels of cash draws federal attention.
- Some regulars are thieves or cheats. Cameras and posted guards catch them, and caught ones give you new choices.
- Regulars can get drunk, especially if you pour freely. Cut them off, call a cab or let them sleep it off.

## 0.2.0

- New main menu with Continue, New game, Options, How to play and Quit.
- New game setup: map, city size, seed with a preview, starting cash and bank money, rival gangs, police, arrests, day length, and how much turf wins.
- Six maps: Harbor Grid, Port Ashby, Bellmont, Three Forks, The Narrows and Cutler Heights.
- Turf goals follow the size of the city and the target you choose.
- Growing now takes potting soil, a seed packet and water, takes 16 hours and gives 20 weed. Soil stays wet longer. Grow kits in older saves become plantings.
- The map shows a route along the streets to your marker.
- Test tour: a checklist of the game's features for playtesting, saved apart from your game.
- A "Save and go to title" button on the Tab menu.
- A full-screen Windows app.
- The version number on the main menu.
- Businesses keep opening hours and lock up when shut. Bars and chop shops open in the early evening and close in the early morning. Your own places are always open to you.
- Loose things in shops and homes belong to somebody. Taking one is noticed if a person or a camera sees you.
- Closed businesses have harder locks, and some have cameras, alarm keypads and laser beams.

## 0.1.0

The game as first built, before versions were tracked.

- A first-person city generated from a seed, with avenues, a waterfront, a rail line and landmarks, lit by sun, sky and street lamps, with dirt and litter by district.
- Every building can be entered, from basement to roof, including the landmarks.
- A living economy: shops, trust, favors, fronts, buying businesses, crew, turf, two rival gangs, police and heat.
- Production chains, with growing and crafting you can do by hand.
- Online work: coin mining, clicks and render contracts.
- Gambling houses, bank heists, federal agents, pickpocketing and mugging.
- Energy, style and a choice of how hard an arrest hits.
- Cars you can steal, hot-wire and drive, lock picking, climbing and a camera drone.
- Real human bodies and first-person hands, synthesised sound and car radio.
