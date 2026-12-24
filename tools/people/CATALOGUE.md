# CMU Motion Capture Catalogue

Shortlist of adult human takes screened from Bruce Hahne's BVH conversion of the [CMU Motion Capture Database](https://github.com/una-dinosauria/cmu-mocap) (15 fps after `step=8` in `motion.py`). Existing clips already in `clips.py` are marked `(existing)`.

All selected takes use adults only. Youth, child, animal, and novelty takes are excluded.

## Existing clips

| Clip | Take | What happens | Scope | Type | Notes |
| --- | --- | --- | --- | --- | --- |
| `walk` | `07_01` | Standard steady walk | lower / full | loop | 1.37 m/s natural speed |
| `stroll` | `35_01` | Relaxed slower walk | lower / full | loop | 1.17 m/s natural speed |
| `swagger` | `91_23` | Confident swaying walk | lower / full | loop | 0.84 m/s natural speed |
| `run` | `09_06` | Steady run | lower / full | loop | 3.35 m/s natural speed |
| `idle` | `77_02` | Neutral standing idle | full | loop | 7.5 fps packed |
| `idleLady` | `137_37` | Poised standing wait | full | loop | 7.5 fps packed |
| `idleTough` | `137_41` | Broad-shouldered tough wait | full | loop | 7.5 fps packed |
| `wait` | `137_28` | Casual standing wait | full | loop | 7.5 fps packed |
| `fidget` | `111_28` | Subtle weight-shifting idle | full | loop | 7.5 fps packed |
| `talk` | `19_08` | Conversational explaining with gestures | upper / full | loop | Subject B |
| `argue` | `18_10` | Animated angry argument gestures | upper / full | loop | Subject A |
| `phone` | `79_36` | Holding phone to ear | upper | loop | Right arm + head overlay |
| `scared` | `142_16` | Cowering / frightened recoil | full | loop | Low crouch-shield |
| `box` | `13_17` | Boxing stance & footwork | full | loop | Also supplies `punch` |
| `dance` | `55_02` | Casual dance loop | full | loop | Club dancers |
| `fall` | `90_18` | Knockdown fall to floor | full | once | Limp arm settle on landing |

## Selected new takes

| Clip | Take | What happens | Scope | Type | Window (15 fps) | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| `talk2` | `18_08` | Explaining with hand gestures (Subject A) | upper | loop | 20–160 | Clean (`max` 34.5°/f), calm torso |
| `talk3` | `18_09` | Gesturing while walking (Subject A) | upper | loop | 0–28 | Short, low-jitter (`max` 26.7°/f); pairs with walks |
| `point` | `14_24` | Directing traffic, pointing out ahead | upper | once | 100–220 (peak) | Cleaner than `13_27`/`13_28` (`max` 52.3°/f vs 78°/100°) |
| `shrug` | `113_16` | Clear shoulder shrug | upper | once | 15–55 | Very smooth (`p95` 5.3°, `max` 19.8°), flat feet |
| `wave` | `113_27` | Friendly one-hand wave | upper | once | 8–42 | Clean (`max` 62.5°); avoids `141_16` spike |
| `crossArms` | `137_23` | Composed waiting hold, hands brought close | upper | loop | 60–320 | Very smooth (`p95` 6.8°, `max` 28.5°), steady feet |
| `drink` | `79_38` | Raising cup/glass to mouth and sipping | upper | once | 10–56 | Hand reaches head (`rhHdMin` 5.4 dm), smooth (`max` 30.3°) |
| `handOver` | `22_13` | Passing an item forward to someone | upper | once | 12–62 | Subject A passes soda; smooth (`p95` 7.6°, `max` 33.8°) |
| `walkBrisk` | `91_22` | Casual quick walk | lower | loop | 20–240 | Cleaner than `07_12`/`82_12`; brisk adult pace |
| `walkCasual` | `82_08` | Easy, relaxed casual walk | lower | loop | 30–200 | Very smooth (`p95` 11.0°, `max` 30.4°), flat feet |
| `turnSpot` | `69_39` | Turning in place | lower | loop | 80–260 | Far cleaner than `102_29`/`78_31` (`p95` 12.5° vs 31.7°) |
| `stepBack` | `113_01` | Stepping backwards steadily | lower | loop | 15–95 | Clean backward velocity (`-0.53 m/s`), `max` 29.9° |
| `crouchTend` | `69_70` | Squatting/crouching low to work with hands | full | loop | 35–105 | Deep hip drop, clean curve (`max` 24.6°) |
| `leanTable` | `22_18` | Leaning forward with hands on high stool/counter | full | loop | 8–64 | Very smooth (`max` 21.9°); auto-grounded by `solve()` |
| `leanWall` | `40_10` | Casual leaning / waiting posture | full | loop | 100–350 | Smooth idle lean (`p95` 9.9°, `max` 41.0°), flat feet |
| `stagger` | `22_12` | Stumbling / knocked off balance | full | once | 0–34 | Crisp stumble recoil (`max` 37.8°); hit visual only |

## Backup good takes (not packed yet)

- `07_04` — Slow walk (`p95` 16.4°, `max` 25.6°, clean feet)
- `13_09` — Drink soda (`p95` 5.6°, `max` 15.4°; alternative to `79_38`)
- `79_39` / `79_41` — Sipping drink / coffee (`p95` 3.7°–5.0°, very smooth)
- `111_01` — Walk backwards (`p95` 10.1°, `-0.37 m/s`; slower alternative to `113_01`)
- `111_25` — Shrug (`p95` 14.4°, slightly quicker than `113_16`)
- `111_37` — Wave (`p95` 18.1°, `max` 61.8°)
- `19_10` — Angry quarrel gestures, Subject B
- `23_13` — Receiving passed item (`p95` 8.2°, `max` 22.5°)
- `23_19` — Leaning on high stool, Subject B (`p95` 7.8°, `max` 32.7°)
- `40_11` — Wait for bus (`p95` 10.1°, `max` 41.5°)
- `69_71` / `69_75` — Alternate squat-and-pick-up takes
- `76_09` — Walking backwards slowly (`p95` 6.5°, `max` 17.0°)
- `142_13` / `142_15` — Relaxed / downcast standing idle (`max` 31°–35°)

## Ruled-out takes

| Take | Reason |
| --- | --- |
| `07_12` | Tracking spike (`max` 98.8°/f, hand height jumps to 1.00 m) |
| `93_07`, `103_07` | Severe duplicate spikes (`p95` 55.7°, `max` 130.6°/f) |
| `82_12` | Severe tracking spike (`max` 122.2°/f) |
| `141_16` | Tracking spike (`p95` 34.2°, `max` 123.4°/f) |
| `141_20` | Severe spike (`156.3°/f`) and floor sink (`-0.12 m`) |
| `141_31` | Tracking spike (`max` 72.9°/f) |
| `143_25` | High jitter (`p95` 34.1°, `max` 66.1°/f) |
| `13_27`, `13_28` | Spikes (`78.3°`, `99.9°/f`); `14_24` is cleaner |
| `137_15` | Tracking spike (`90.6°/f`) and drunk-sway feet |
| `102_29`, `78_31` | Duplicate high-jitter pivots (`p95` 31.7°); `69_39` is cleaner |
| `142_02`, `142_03` | High jitter (`max` 61°–72°/f) and clumsy floor dips |
| `79_16`, `79_27` | Wrist/hand spikes (`64.6°`, `66.9°/f`) |
| `137_19`, `142_01`, `22_10`, `22_11`, `23_10`, `23_11` | Youth/child-themed takes (excluded: adults only) |
