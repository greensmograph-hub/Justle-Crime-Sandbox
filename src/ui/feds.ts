import type { Game } from '../game/game';
import { BRIBE, DEPOSIT_CAP, FEDS } from '../sim/data';
import { STAGES, accuse, burnFile, clue, evidence, evidenceAt, fieldOffice, fileThere, gangFedFile, payLawyer, stageOf } from '../sim/feds';
import { knowsFeds } from '../sim/brokers';
import { knownGang } from '../sim/unlocks';
import { standing } from '../sim/war';
import { money, type Person } from '../sim/sim';
import { lotOf, lotPoint, onLot } from '../world/city';
import { unitOf } from '../world/interior';
import type { Screen } from './features';
import type { Row, View } from './panel';
import { timeRows } from './prison';

/** Asking somebody whether they talk to the agents. Only offered once you know that somebody does. */
export const accuseRows = (g: Game, p: Person): Row[] => (g.sim.state.x.feds.hint ? [{ label: 'Are you talking to the agents?', tone: 'bad', note: 'Be sure before you ask', run: () => accuse(g.sim, p) }] : []);
/** Talking to an agent. Nothing here can be bought. */
export function agentView(g: Game): View {
  const { sim } = g, stage = stageOf(sim);
  return { title: 'Federal agent', tone: 'bad', sub: STAGES[stage], rows: [{ p: stage < 2 ? '"Just passing through. Nice place you have here."' : stage < 4 ? '"We have all the time in the world. You don\'t."' : '"There is a warrant with your name on it."' },
    { label: 'Offer them some money', tone: 'bad', note: money(BRIBE), run: () => { evidence(sim, 'bribe', 'You tried to bribe a federal agent'); return { ok: false, text: '"Did you get that on tape?" the agent asks the other one.' }; } }] };
}

export const fedsScreen: Screen = {
  tab: {
    name: 'Feds', tone: 'bad',
    rows(g) {
      const { sim } = g, s = sim.state, f = s.x.feds, stage = stageOf(sim), L = FEDS.lawyer, office = fieldOffice(sim), clear = knowsFeds(sim), rows: Row[] = [], mark = (lot: number, label: string) => { g.waypoint = { ...lotPoint(g.city.lots[lotOf(lot)], 0), label }; return 'Marked on your map.'; };
      rows.push({ h: STAGES[stage], tone: 'bad', n: clear ? `${Math.round(f.file)} / 100` : 'Details unknown' }, { p: ['They have a name and not much else.', 'They sit outside your places and take pictures. Keep illegal goods out of your arms when they can see you.', `The bank takes only ${money(sim.depositCap())} a day instead of ${money(DEPOSIT_CAP)}, and they are looking for people who will talk.`, 'They ask judges for search warrants. You get a few hours to empty a place. Finding nothing sets them back a long way.', 'There is a warrant for you. They will keep coming until you are caught or a lawyer gets it thrown out.'][stage] });
      if (f.search) { const b = sim.bizAt(f.search.lot); if (b) { const e = evidenceAt(sim, b); rows.push({ h: 'Search warrant', tone: 'bad', n: `${Math.max(1, Math.ceil(f.search.eta))}h` }, { label: sim.lotName(b.lot), note: e.goods || e.machines.length ? `They would find ${e.goods} illegal items and ${e.machines.length} illegal ${e.machines.length === 1 ? 'machine' : 'machines'}` : 'Clean. Let them come', run: () => mark(b.lot, 'Search warrant') }); } }
      else if (clear && f.watch >= 0 && sim.bizAt(f.watch)) rows.push({ h: 'Watching', tone: 'bad' }, { label: sim.lotName(f.watch), note: 'Leave its machines idle and they lose interest', run: () => mark(f.watch, sim.lotName(f.watch)) });
      if (clear && f.rat >= 0 && f.hint) rows.push({ h: 'Informant', tone: 'you' }, { p: `Somebody is talking to them. ${clue(sim, s.people[f.rat])} Talk to whoever you suspect. Accuse the wrong one and they will not forget it.` });
      rows.push(...timeRows(g));
      if (clear && f.proof.length) rows.push({ h: 'What they have' }, ...f.proof.map(t => ({ p: t })));
      else if (!clear) rows.push({ p: 'Exact file score, surveillance target, informant status, and rival gang cases are hidden until you get a federal leak or pull the file.' });
      if (clear) {
        const hotGangs = standing(sim).filter(q => gangFedFile(sim, q) >= 35).sort((a, b) => gangFedFile(sim, b) - gangFedFile(sim, a));
        if (hotGangs.length) rows.push({ h: 'Other gangs on their desk', tone: 'you' }, ...hotGangs.map(q => ({ p: `${knownGang(sim, q) ? sim.factionName(q) : 'Unidentified outfit'}: federal file ${gangFedFile(sim, q)} / 100` })));
      }
      rows.push({ h: 'Fight back', tone: 'goal' }, { label: f.indicted ? 'Get the warrant thrown out' : 'Pay a lawyer', note: s.day < f.lawyer ? `Before the judge until day ${f.lawyer}` : `${money(f.indicted ? L.trialCost : L.cost)} from the bank · takes ${f.indicted ? L.trialOff : L.off} off the file`, off: s.day < f.lawyer || !stage, run: () => payLawyer(sim) });
      if (s.hand?.item === 'file') { const l = g.city.lots[lotOf(office)], near = onLot(l, g.player.x, g.player.z); rows.push({ label: 'Burn the case file', tone: 'cash', note: near ? 'Not in their own building' : `Takes ${FEDS.file.off} off the file`, off: near, run: () => burnFile(sim) }); }
      else if (office >= 0 && stage) rows.push({ label: `Their field office, ${unitOf(g.city, office)!.name}`, note: fileThere(sim) ? 'Your file is kept there, behind a good lock' : `They are piecing a new file together until day ${f.stolen}`, run: () => mark(office, 'Federal field office') });
      rows.push({ p: 'Days without a serious crime shrink the file. So do quiet machines, low heat and less cash lying around. Making and selling Brick and Sparkle grows it faster than any other trade. Agents do not take bribes.' });
      return rows;
    },
  },
  talk: (g, p) => accuseRows(g, p),
  shop: (g, _b, p) => accuseRows(g, p),
  hud(g) { const r = g.sim.state.x.feds.search; return r ? [{ text: `Agents search ${g.sim.lotName(r.lot)} in ${Math.max(1, Math.ceil(r.eta))}h`, tone: 'bad' }] : []; },
};
