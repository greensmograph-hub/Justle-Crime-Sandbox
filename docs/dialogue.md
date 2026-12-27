# Writing lines

Everything people say in conversation and over their heads lives in `src/dialogue/`, as plain text. Add lines there. No code is needed.

## Format

```
# When this group is said.
# Blanks: {place}
[shut]
{place} went under. Shame.
{place} has been boarded up. Who’s next?
```

- One line of speech per line. No quote marks around it. `#` starts a note.
- **Add new lines at the end of a group.** Leave the first line and the `[heading]` as they are: the game remembers what somebody has said by them.
- Read the note above each group. It says when the group is said and who says it.
- A `{blank}` is filled in by the game. Use only the blanks listed for that group, spelled the same.
- Don't add or rename headings. The code decides which groups exist.
- Use the curly apostrophe (’), as the other lines do.

## Rules

- **Brogreen's standing rule: "I don't want any elements of youth in the game."** No kids, teens, students or schools, and nobody young in people, customers, places or stories. Everybody speaking is an adult. The check also rejects words like boy, girl, baby and college.
- No line may repeat another, anywhere in the folder.
- A line is at most 120 characters. In `overheard.txt` it is at most 48.
- Short lines travel further: in most files, a line of 48 characters or fewer that is about something (not idle small talk) can also show over somebody's head in the street.
- Grow groups of the same sort evenly. The game picks among lines, so a group with twenty lines crowds out one with two.
- Plain, dry, city voice, like the lines already there.

## Check your work

```
npx vitest run test/dialogue.test.ts
```

It reports bad blanks, repeated lines, mistyped headings, youth words and lines that are too long.

## The files

| File | What is in it |
| --- | --- |
| `greetings.txt` | Hellos, by who is speaking and how they feel about you. |
| `smalltalk.txt` | Idle talk, the hour, being tired, their daily routine, clubs and tables. |
| `personality.txt` | Temper, friends and family, what they remember about you. |
| `about-you.txt` | How you look, your tenants, your gambling regulars, debts, visiting or hurting people. |
| `work.txt` | Shop owners, your own people, the police on your block, the dock buyer. |
| `city.txt` | Police heat, news, gang corners, laws, elections, parties, races, the county, the war. |
| `replies.txt` | What they say back when you press a button. `answer.*.yes` agrees, `answer.*.no` refuses, `refused.*` answers by the reason. |
| `overheard.txt` | Short lines over heads. In `[pairs]`, write `opening line | answer`. |
| `voices/pillow.txt` | The pillow stuffer's own way of talking. |

## Blanks

| Blank | Filled with |
| --- | --- |
| `{memory}` | Something you did that they remember, starting in lower case. |
| `{name}` | A friend or relative of theirs. |
| `{headline}` | This morning's news, without the full stop. |
| `{gang}` | A gang's name. |
| `{task}` | What one of your people is busy with. |
| `{flat}` | A tenant's flat. |
| `{candidate}` | An election candidate. |
| `{host}`, `{party}` | Whose party, and what kind. |
| `{when}` | When the party is. |
| `{race}` | Where and when the race is. |
| `{place}` | A business or building's name. |
| `{outfit}` | A county outfit. |
| `{law}`, `{change}`, `{now}` | A law's name; "passed" or "scrapped"; "law now" or "gone". |
| `{open}`, `{shut}` | Opening and closing times. |

## Where lines are thinnest

Start with what the player hears most.

1. `greetings.txt`: 14 groups with 2 or 3 lines each. Every talk opens with one.
2. `personality.txt`: each of the 14 `temper.*` groups has 2 lines, and each `remembered.*` and `ties.*` group has 1.
3. `smalltalk.txt`: every `hour.*.late`, `.morning` and `.evening` group has 1 or 2 lines. So do the `energy.*` and `routine.*` groups.
4. `city.txt`: most groups have 1 or 2 lines, among them `heat.*`, `block.*`, `law.*`, `election.*`, `party.*` and `race.*`.
5. `work.txt`: `shop.*`, `crew.*`, `vermin.*` and `gripes.*` have 1 or 2 lines.
6. `about-you.txt`: `look.*`, `tenant.*` and `tables.*` have 1 or 2 lines.
7. `replies.txt`: 79 groups have a single line. Buttons pressed daily come first: `answer.gift`, `.drink`, `.sell`, `.supplies`, `.job-*`, `.shift`.
8. `overheard.txt`: `event.*`, `race.sign.*` and `fight.clerk` have 1 line.

Skip `look.dirty`: the game never says it yet.

## A new special character

Write `voices/<name>.txt` with a `[voice.<name>]` group of 12 or more lines. It also needs a small code change to say who talks that way (`src/sim/voices.ts`), so ask Claude to hook it up.

## Not in these files yet

Lines written into particular screens (shop counters, gang sit-downs, the police desk, prison, taxi rides, car lot pitches) and your own side of a conversation are still in the code.
