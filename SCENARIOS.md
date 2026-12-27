# Scenario Authoring Guide (`SCENARIOS.md`)

Anyone — human or agent — can add a full playable scenario to Justle by writing **one JSON file** in `src/scenarios/`. No game code is required.

- **Format version:** `1`
- **Schema for editor autocomplete:** [src/scenarios/scenario.schema.json](src/scenarios/scenario.schema.json)
- **Commented template:** [src/scenarios/examples/template.jsonc](src/scenarios/examples/template.jsonc)
- **Example scenario (with Events):** [src/scenarios/examples/example.json](src/scenarios/examples/example.json)
- **Checker command:** `npm run check:scenarios`

---

## Step-by-Step: Creating a New Scenario

1. **Copy the template** from `src/scenarios/examples/template.jsonc` to `src/scenarios/<your-id>.json` and remove the `//` comments.
2. **Pick a unique lowercase `id`** (e.g. `"midnight-run"`), and write `title`, `note`, `blurb`, `brief`, `kit`, and `parDays`.
3. **Configure `start`** (cash, bank, rival level, starting hour, items, weapons, furniture, vehicles, shops that buy, street crew ready to hire, and street placement/waypoint).
4. **Add optional `cityChanges`** (one-shot effects that run before Day 1 begins, such as locking up a gang or picking a target gang).
5. **Define `goals` in order** (at least 1). Each goal has `id`, `text`, `when` (a Condition), `progress`, and optional `onComplete` effects.
6. **Add optional `loseWhen` rules**, **`beats`** (story calls/scenes), **`events`** (temporary or repeating world changes), and **`closing`** paragraphs for the end screen.
7. **Validate and test**:
   ```powershell
   npm run check:scenarios
   npm test
   ```
8. **Play it**: any valid `.json` file in `src/scenarios/` (unless `"listed": false`) appears automatically in **New game > What kind of game**.

> **Content rules:** No youth themes, no real-world brands, no code or expressions inside JSON, and no external URLs. Everything loads locally from the game's own files.

---

## Top-Level Fields

| Field | Required | Description |
| --- | --- | --- |
| `$schema` | No | `"./scenario.schema.json"` for editor autocomplete. |
| `formatVersion` | Yes | Must be `1`. |
| `id` | Yes | Unique lowercase slug (`a-z`, `0-9`, `-`). |
| `title` | Yes | Story/scenario title shown in New game, HUD messages, and the end screen. |
| `note` | Yes | Short one-line subtitle on the New game card. |
| `blurb` | Yes | Story hook shown before starting. |
| `brief` | Yes | Overview of how the run plays (remind players the city stays open after winning). |
| `kit` | Yes | Plain-English summary of what the player starts with. |
| `parDays` | Yes | Positive number: expected days for a good run (informational). |
| `group` | No | `{ id, name, note }`: groups multiple length files under one New game card (used by Grow house). |
| `length` | No | `"quick"` \| `"medium"` \| `"full"` (used when `group` is set). |
| `listed` | No | Default `true`. Set `false` to keep a scenario out of New game steps. |
| `legacy` | No | `{ id, length, firstGoalWas? }`: maps pre-JSON saves to this file. |
| `start` | Yes | Starting resources, items, furniture, vehicles, shops, people, and placement. |
| `cityChanges` | No | Array of one-shot effects run once at setup before the street is built. |
| `goals` | Yes | Non-empty ordered list of goals. Completing the last goal wins the run. |
| `loseWhen` | No | Array of `{ when, say, endLine }` loss conditions. |
| `beats` | No | Ordered story calls/scenes (`{ id, from, text, when?, prepare?, then? }`). Each fires once. |
| `events` | No | Temporary or repeating world events (see [Events](#events)). |
| `closing` | Yes | Non-empty list of end-screen paragraphs: strings or `{ when?, text }`. |

---

## `start` Reference

- `cash` (number, required): starting dirty cash in pocket.
- `bank` (number, optional): starting clean bank balance (default `0`).
- `rivals` (`0 | 1 | 2`, optional): `0` Quiet, `1` Normal, `2` Ruthless.
- `hour` (number `0`–`23`, optional): starting time of day.
- `pestsClearDays` (number, optional): days home starts pest-free.
- `items`: `{ bag?: { [item]: count }, home?: { [item]: count } }` — item IDs must exist in `src/sim/data.ts` (`ITEMS`).
- `weapons`: `[{ id, ammo? }]` — valid IDs: `bat`, `crowbar`, `cutters`, `blade`, `baton`, `pistol`, `snub`, `shotgun`, `smg`, `rifle`.
- `furniture`: `[{ kind, at?: "home" | "ownedShop", done?, left? }]` — valid `FurnKind` from `src/sim/data.ts` (`FURN`).
- `vehicles`: `[{ kind: "handtruck" | "bicycle" | "car", at?: "homeDoor" | "homeKerb", grade?: 0|1|2, fit?: {...}, carKind?: "hatch" }]`.
- `shops`: `[{ count, kinds: BizKind[], near?: "home", trust?: "deal" | "front", excludeStraight?: boolean, owned?: boolean }]`.
- `people`: `[{ count, role: "street", near?: "home", trust?: "hire", assign?: Role }]`.
- `place`: `{ at: "home", face?: FurnKind, waypoint?: { shopKind: BizKind, label: string } }`.

---

## Conditions

Combine any conditions with:
- `{ "all": [ ... ] }` — every condition must be true
- `{ "any": [ ... ] }` — at least one condition must be true
- `{ "not": { ... } }` — negates the inner condition

| Type | Example | Meaning |
| --- | --- | --- |
| `statAtLeast` | `{ "type": "statAtLeast", "stat": "weedCash", "value": 5000 }` | `sim.state.stats[stat] >= value` (common stats: `weedCash`, `shineCash`, `cornerCash`, `rentIn`, `earned`, `racing`, `exportPay`). |
| `daysPassed` | `{ "type": "daysPassed", "days": 5 }` | At least `days` full days since scenario start. |
| `daysSinceBeat` | `{ "type": "daysSinceBeat", "beat": "open", "days": 3 }` | Beat `beat` was told and at least `days` have passed. |
| `goalsReached` | `{ "type": "goalsReached", "count": 1 }` | At least `count` goals completed so far. |
| `cashAtLeast` | `{ "type": "cashAtLeast", "amount": 2000, "includeBank": true }` | Pocket cash (or cash + bank) `>= amount`. |
| `hasItem` | `{ "type": "hasItem", "item": "baggies", "count": 10, "where": "any" }` | Carries (`"bag"`), stores (`"home"`), or combined (`"any"`) `>= count`. |
| `hasWeapon` | `{ "type": "hasWeapon", "weapon": "pistol" }` | Player owns the weapon. |
| `ownsFurniture` | `{ "type": "ownsFurniture", "kind": "planter", "count": 4, "at": "any" }` | Player owns `>= count` pieces of `kind` (`"home"` or `"any"`). |
| `ownsPlaces` | `{ "type": "ownsPlaces", "count": 2 }` | Player owns `>= count` places (including home). |
| `crewCount` | `{ "type": "crewCount", "count": 2, "role": "guard" }` | Player has `>= count` hired crew (optional `role`). |
| `hasBackedCrew` | `{ "type": "hasBackedCrew", "minStage": 2, "standing": "with" }` | Player backs a street crew at stage `0` (corner), `1` (known), or `2` (small gang). |
| `gangGone` | `{ "type": "gangGone", "gang": "target" }` | Gang (saved key or `1`–`4`) is gone. |
| `gangOpinionAtLeast` | `{ "type": "gangOpinionAtLeast", "gang": "any", "value": 20 }` | Boss opinion (`-100` to `100`) is `>= value` (`gang` can be saved key, `1`–`4`, or `"any"`). |
| `gangOpinionAtMost` | `{ "type": "gangOpinionAtMost", "gang": 1, "value": -20 }` | Boss opinion is `<= value`. |
| `gangHostilityAtLeast` | `{ "type": "gangHostilityAtLeast", "gang": "any", "value": 60 }` | Gang hostility (`0` to `100`) is `>= value`. |
| `bossDeed` | `{ "type": "bossDeed", "gang": "any", "deed": "walkedOut" }` | Boss remembers a specific deed (e.g. `"stoodUp"` for standing up a one-on-one boss sit-down, `"spurned"` for ignoring a peace request, `"walkedOut"` / `"sided"` / `"threatened"` from the bosses' meeting, `"broke"`, `"kept"`, `"killed"`). Note: skipping the big meeting altogether records no deed. |
| `cornersHeldAtLeast` | `{ "type": "cornersHeldAtLeast", "count": 4 }` | Player controls at least `count` corners. |
| `warActive` | `{ "type": "warActive", "minDays": 1 }` | City war is active (optionally for at least `minDays`). |
| `warEnded` | `{ "type": "warEnded" }` | City war has ended (`aftermath` exists). |
| `warOutcome` | `{ "type": "warOutcome", "outcomes": ["won", "settled"] }` | City war ended with one of `"won"`, `"settled"`, `"lost"`. |
| `heatAtLeast` | `{ "type": "heatAtLeast", "value": 50, "where": "home" }` | Police heat in `"home"` district or `"max"` across city `>= value`. |
| `fedsFileAtLeast` | `{ "type": "fedsFileAtLeast", "value": 40 }` | Federal file (0–100) `>= value`. |
| `encounterDown` | `{ "type": "encounterDown", "id": "agent" }` | Placed street encounter `id` has been put down. |
| `flagSet` | `{ "type": "flagSet", "flag": "metContact" }` | Scenario boolean flag is true. |
| `eventActive` | `{ "type": "eventActive", "event": "dock-strike" }` | Named event is currently active. |
| `eventEnded` | `{ "type": "eventEnded", "event": "dock-strike" }` | Named event has ended at least once. |
| `eventCountAtLeast` | `{ "type": "eventCountAtLeast", "event": "dock-strike", "count": 2 }` | Named event has started at least `count` times. |
| `runLost` | `{ "type": "runLost" }` | Scenario run ended in a loss (useful in `closing`). |

---

## One-Shot Effects

Allowed in `cityChanges`, goal `onComplete`, beat `prepare` / `then`, and event `effects` / `endEffects`.

| Type | Example | What it does |
| --- | --- | --- |
| `giveCash` | `{ "type": "giveCash", "amount": 500, "bank": false }` | Adds/subtracts cash (or bank if `bank: true`). |
| `giveItem` | `{ "type": "giveItem", "item": "weed", "count": 10, "where": "bag" }` | Adds/removes items in `"bag"` or `"home"` rack. |
| `giveWeapon` | `{ "type": "giveWeapon", "weapon": "pistol", "ammo": 24 }` | Gives a weapon and optional rounds. |
| `changeTrust` | `{ "type": "changeTrust", "who": "cousin", "delta": 5 }` | Adjusts trust with `"cousin"`, `"nearestShop"`, or `"nearestStreet"`. |
| `changeHeat` | `{ "type": "changeHeat", "delta": 15, "where": "home" }` | Changes district heat (`"home"`, `"all"`, or `"scope"`). |
| `pressFedsFile` | `{ "type": "pressFedsFile", "delta": 15, "reason": "Tip-off" }` | Raises the federal file with a log entry. |
| `lockUpGang` | `{ "type": "lockUpGang", "which": "nearestHome", "saveAs": "locked" }` | Removes a gang, frees its shops, saves its key. |
| `pickGang` | `{ "type": "pickGang", "which": "strongest", "saveAs": "target", "mustFall": true }` | Saves a gang key; `mustFall` requires bringing them down in a city war. |
| `replaceCousin` | `{ "type": "replaceCousin", "first": "Dolores", "last": "Vance", "keepDealing": true }` | Replaces the cousin at the bar while keeping the bar dealing. |
| `placeEncounter` | `{ "type": "placeEncounter", "id": "agent", "name": "Agent Kroll", "where": "farBar", "hp": 130, "arms": "pistol" }` | Places a street encounter at a bar/shop; saves `{place.<id>}`. |
| `startRecurring` | `{ "type": "startRecurring", "id": "leash", "kind": "cashShare", "everyDays": 3, "share": 0.1, "max": 400, "message": "Share taken: {amount}" }` | Starts a repeating daily cash cut or heat bump until `stopWhen` or `stopRecurring`. |
| `stopRecurring` | `{ "type": "stopRecurring", "id": "leash" }` | Stops a repeating daily effect. |
| `addWaypoint` | `{ "type": "addWaypoint", "target": "nearestCrew", "label": "A corner crew", "onlyIfNoBackedCrew": true }` | Sets a map marker (`"shopKind"`, `"nearestCrew"`, or `"place"`). |
| `setFlag` | `{ "type": "setFlag", "flag": "warned", "value": true }` | Sets/clears a scenario flag. |
| `say` | `{ "type": "say", "text": "Word is spreading.", "tone": "good" }` | Posts a toast and writes to `World > News > Notifications`. |
| `triggerRaid` | `{ "type": "triggerRaid", "gang": "target" }` | Triggers a gang raid on one of the player's places. |
| `offerJob` | `{ "type": "offerJob", "kind": "deliver", "item": "weed", "count": 4, "pay": 250 }` | Adds a job to `sim.state.jobs`. |

---

## Events

Events change the city temporarily (or for the rest of the run) and **revert automatically** when they end — including across save/load.

### Event Fields
- `id`, `title`
- `start`:
  - `{ "type": "dayHour", "day": 3, "hour": 8, "onlyIf"?: Condition }`
  - `{ "type": "randomDay", "minDay": 3, "maxDay": 6, "hour": 9, "onlyIf"?: Condition }`
  - `{ "type": "onGoal", "goalId": "sell-weed", "afterDays"?: 1, "afterHours"?: 0, "onlyIf"?: Condition }`
  - `{ "type": "afterEvent", "event": "dock-strike", "after": "start" | "end", "afterHours"?: 12, "onlyIf"?: Condition }`
  - `{ "type": "when", "condition": Condition, "onlyIf"?: Condition }`
- `warn` (optional): `{ hoursBefore?, daysBefore?, headline?, notice?: { text, tone? }, call?: { from, text } }`
- `duration`: `once` | `{ type: "hours", hours }` | `{ type: "days", days }` | `{ type: "until", condition }` | `{ type: "forever" }`
- `repeat` (optional): `{ everyDays?, everyHours?, maxTimes?, stopWhen? }`
- `scope` (optional, default `city`): `{ type: "city" }` | `{ type: "district", district: "home" | DistrictKind | number }` | `{ type: "exceptDistrict", district: "home" | DistrictKind | number }` | `{ type: "gangTurf", gang }` | `{ type: "shop", shop: "cousin" | "nearestHome" | BizKind }`
- `effects`: ongoing modifiers (active while the event runs) and/or one-shot effects (run when it starts). Active events always expire and revert when their duration ends, even after the scenario is won or lost.
- `endEffects` (optional): one-shot effects run when the event ends.
- `onStart` / `onEnd` (optional): `{ headline?, notice?: { text, tone? }, call?: { from, text } }`. Headlines appear in **World > News**, notices appear in **World > News > Notifications**, and calls pop up as story scenes.

### Ongoing Event Effects

| Type | Example | What it changes while active |
| --- | --- | --- |
| `modifyPrice` | `{ "type": "modifyPrice", "items": ["weed"], "multiplier": 1.35, "side": "sell" }` | Scales sell prices across shops (including runners), corners (`cornerPrice`), hand-to-hand street sales (`sellStreet`), Sparkle hand sales & residencies, hotel bulk orders, rail exports, and air shipments (city-wide), and/or shop supply purchase prices (`side: "buy"` or `"both"`), within scope. |
| `modifyDemand` | `{ "type": "modifyDemand", "items": ["weed"], "multiplier": 1.4 }` | Scales daily shop demand in scope. |
| `supplyShortage` | `{ "type": "supplyShortage", "items": ["soil", "seeds"], "costMultiplier": 1.4 }` | Blocks shop/wholesaler restocking for `items` in scope and optionally raises shelf prices. |
| `extraPolice` | `{ "type": "extraPolice", "cops": 2, "heatMultiplier": 1.25, "heatPerDay": 4 }` | Adds extra officers in scope, scales crime heat gain, and applies optional daily heat drift across all districts in scope. |
| `tempLaw` | `{ "type": "tempLaw", "legal": ["weed"], "banned": ["hooch"], "rules": { "heat": 0.8 } }` | Temporarily overlays city laws without mutating permanent laws. |
| `shopHours` | `{ "type": "shopHours", "shutFrom": 19, "openAt": 8, "kinds": ["bar", "diner"] }` | Applies a temporary curfew or forces shops `closed: true` in scope. |
| `gangMood` | `{ "type": "gangMood", "gang": "all", "opinionDelta": -10, "hostilityPerDay": 5, "raidsPaused": false, "raidChanceMultiplier": 2 }` | Shifts temporary boss opinion, daily hostility, or pauses/scales gang raids. |
| `crowdPresence` | `{ "type": "crowdPresence", "footfallMultiplier": 1.25, "nightlifeMultiplier": 1.3 }` | Scales shop footfall and club/gambling nightlife in scope. |
| `jobPay` | `{ "type": "jobPay", "multiplier": 1.5 }` | Scales pay for odd jobs. |
| `modifyGoal` | `{ "type": "modifyGoal", "goalId": "sell-weed", "targetMultiplier": 1.2, "overrideText": "..." }` | Temporarily adjusts an active goal's target or text/hint. |

### Stacking Rules (Multiple Active Events)
- **Multipliers** (`modifyPrice`, `modifyDemand`, `supplyShortage.costMultiplier`, `extraPolice.heatMultiplier`, `crowdPresence`, `jobPay`, `gangMood.raidChanceMultiplier`, `tempLaw.rules` numeric values): **multiply together**, clamped to `[0.1, 5.0]`.
- **Additive values** (`extraPolice.cops`, `extraPolice.heatPerDay`, `gangMood.opinionDelta`, `gangMood.hostilityPerDay`, `modifyGoal.targetDelta`): **sum together**.
- **Booleans & restrictions** (`shopHours.closed`, curfews, `supplyShortage`, `gangMood.raidsPaused`, `tempLaw` booleans): **OR / union** (applies if any active event enforces it).
- **Temporary laws (`legal` vs `banned`)**: union of legalized items, union of banned items; **ban wins** if two active events conflict on the same item.
- **Goal text/hint overrides**: **most recently started** active event wins.

---

## Text Tokens

Use `{token}` inside beat `from`/`text`, `closing` lines, goal `endLine`, and event messages:
- `{cousin}`, `{cousin.full}`, `{cousin.shop}` — your cousin's first name (preserved even if replaced), full name, and bar name.
- `{gang.<key>}`, `{gang.<key>.cap}` — saved gang name (e.g. `{gang.locked}` -> `the Red Dogs`, `{gang.target.cap}` -> `The Red Dogs`).
- `{boss.<key>}`, `{boss.<key>.cap}` — that gang's boss name.
- `{place.<key>}` — lot name saved by `placeEncounter` (e.g. `{place.agent}`).
- `{goal.want}`, `{day}`, `{title}`, `{amount}`, `{scope}`.

---

## Writing Style

- **Short, grounded, dry.** Calls sound like real people on a payphone or behind a bar, not exposition dumps.
- **Keep beats brief** — two to four sentences per call.
- **Plain-English `kit`** — tell the player honestly what is in their pocket, at home, and outside the door.
- **No youth themes, no real brands, no modern smartphones** — the game is set in 1999.

---

## Testing Your Scenario

1. Run the static checker:
   ```powershell
   npm run check:scenarios
   ```
   It reports exact file, line/field, what is wrong, and what values are allowed (unknown blocks, misspelled items/furniture/weapons/shops, impossible goals, unreachable beats, event cycles, and bad tokens).
2. Run the automated test suite:
   ```powershell
   npm test
   ```
   `test/scenarioFiles.test.ts` automatically checks every JSON file in `src/scenarios/` and `src/scenarios/examples/`.
3. Start the dev server (`npm run dev`), open **New game**, select your scenario, and verify the start kit, HUD goal, story beats, and end screen.

---

## Moving Test Tour Scenarios (`src/tour/scenarios.ts`) Over Later

The test tour scenarios (`src/tour/scenarios.ts`) remain untouched so existing QA checklists keep working. When ready to migrate them to JSON:
1. Add an optional `tourTasks` array to the schema (`[{ id, title, todo, expect, done: Condition }]`) and `numbers` stat-row descriptors.
2. Add a few tour-specific start/condition blocks (e.g. `ownCorner`, `pushInGang`, `setDirty`, `raceNight`, `afterTheWar`) to `src/sim/scenarioBlocks.ts`.
3. Mark tour-only scenarios with `"listed": false` (or `"mode": "tour"`) so they appear in the Test Tour drawer rather than New game.
