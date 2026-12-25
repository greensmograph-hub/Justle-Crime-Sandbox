import type { RunRecord } from '../sim/endings';
import { pastBosses, runOver } from '../sim/endings';
import { money } from '../core/money';
import type { Sim } from '../sim/sim';
import { finaleView } from './finale';
import type { View } from './panel';

/** What the shared win screen's figures don't say: how the money was made, the places, and who came along. */
function story(run: RunRecord, past: RunRecord[]): string[] {
  const line = (head: string, list: string[]) => (list.length ? `${head}: ${list.join(', ')}.` : '');
  return [
    line('The money came from', run.money.by.map(q => `${q.from.toLowerCase()} ${money(q.n)}`)),
    line('Places', run.places.map(p => `${p.name} (${p.how})`)),
    line('Crew', run.crew.map(p => `${p.name}, ${p.role}`)),
    run.war?.text ?? '',
    line('Left with you', run.with),
    line('Left behind', run.behind),
    ...past.map(r => `Before that: ${r.title}. ${r.text}. ${money(r.money.made)} made by day ${r.days}.`),
  ].filter(Boolean);
}

/** The screen for a game that has ended, on the shared win screen. There is no going back into it. */
export function endedView(sim: Sim, actions: { title: () => void; back?: () => void }): View {
  const run = runOver(sim)!, again = actions.back;
  return finaleView(sim, {
    title: run.title, line: run.text, story: story(run, pastBosses(sim)), stay: true,
    buttons: [{ label: 'Back to the title screen', main: true, run: actions.title }, ...(again ? [{ label: 'Go back to before you left', run: again }] : [])],
  });
}
