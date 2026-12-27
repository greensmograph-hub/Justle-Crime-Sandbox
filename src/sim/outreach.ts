import { money } from '../core/money';
import { Rng, clamp } from '../core/rng';
import { remember, vassal } from './bosses';
import { warm, tieOf } from './chain';
import { away, memberOf } from './crew';
import { GANGS, type Gang } from './data';
import type { Feature } from './features';
import { DEALS, askTalk, atPeace, bossOf, dealWith, low, outfitOf, person, the, type Deal } from './rivals';
import type { Person, Result, Sim } from './sim';
import { seeGang } from './unlocks';

/**
 * The way to a boss, the other way round. A gang that wants the player's ear sends somebody to one of the player's own people, who
 * passes it on. Before answering, the player can have it looked into, send something ahead, or take that person along, because
 * an angry gang may mean to jump them at the table. Without anybody a gang could walk up to, no word arrives this way.
 */
export interface Feeler {
  gang: Gang; /** Whoever on the player's payroll took the message. */ by: number; want: Deal; against: Gang | 0; /** When the gang stops waiting. */ until: number;
  /** They mean trouble. */ trap: boolean; /** When the player's person is back with what they found, or 0, and whether they are. */ asking: number; known: boolean;
  /** Something has been sent ahead, and the messenger is coming to the table. */ gift: boolean; backup: boolean;
}
export interface Outreach { feelers: Feeler[]; /** The day each gang may send word again. */ next: number[] }
export const OUTREACH = {
  /** Hours they wait, and hours to find out what they are after. */ wait: 48, ask: 3,
  /** What it costs to send something ahead, and the anger it takes away. */ gift: 200, soothed: 12,
  /** Anger from being turned down, and from hearing nothing. */ snub: 6, silent: 9,
  /** The chance of a gang sending word on a morning, days before the same one does it again, and the first day anybody does. */ odds: 0.14, rest: 5, day: 3, corners: 2,
  /** Above this much anger a hothead or a greedy boss may set a trap, this often. Cooled below it, they drop the idea. */ trapAt: 45, trapOdds: 0.5,
};
const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
const of = (sim: Sim): Outreach => sim.state.x.outreach;
export const feelerOf = (sim: Sim, g: Gang) => of(sim).feelers.find(f => f.gang === g);

/** Whether a gang could find this one of the player's people: out front at a place, running it, or a captain. */
export const canHear = (sim: Sim, p: Person) => !!p.crew && p.post >= 0 && !away(sim, p) && (p.crew === 'guard' || p.crew === 'manager' || (p.crew !== 'idle' && !!memberOf(sim, p).captain));
/** Who a gang would go to. Captains first, then whoever runs a place. */
export function listener(sim: Sim): Person | undefined {
  const rank = (p: Person) => (memberOf(sim, p).captain ? 2 : p.crew === 'manager' ? 1 : 0);
  return sim.crew().filter(p => canHear(sim, p)).sort((a, b) => rank(b) - rank(a) || a.id - b.id)[0];
}
function arrive(sim: Sim, g: Gang, by: Person, want: Deal, against: Gang | 0, trap: boolean) {
  const boss = bossOf(outfitOf(sim, g))!; seeGang(sim, g, false);
  of(sim).feelers.push({ gang: g, by: by.id, want, against, trap, until: sim.now() + OUTREACH.wait, asking: 0, known: false, gift: false, backup: false });
  sim.say(`${by.first}: "Somebody from ${low(sim, g)} came by ${sim.lotName(by.post)}. ${sim.name(person(sim, boss))} wants to talk to you." Decide on your phone, under Rivals`, 'good');
}
const drop = (sim: Sim, f: Feeler) => { const o = of(sim); o.feelers = o.feelers.filter(x => x !== f); o.next[f.gang] = sim.state.day + OUTREACH.rest; };
const anger = (sim: Sim, g: Gang, n: number) => { const h = sim.state.hostility; h[g] = clamp(h[g] + n, 0, 100); };

// ---------- what the player can do first ----------
export function lookInto(sim: Sim, g: Gang): Result {
  const f = feelerOf(sim, g); if (!f) return no('Nobody is asking.'); if (f.known || f.asking) return no('That is being looked into already.');
  const p = sim.state.people[f.by]; if (!canHear(sim, p)) return no(`${p.first} is in no state to go.`);
  f.asking = sim.now() + OUTREACH.ask; return ok(`"Give me a few hours." ${p.first} goes to ask around.`);
}
/** What was found out, as a sentence or two. */
export function found(sim: Sim, f: Feeler): string {
  const what = f.against ? `help against ${low(sim, f.against as Gang)}` : DEALS[f.want].label.toLowerCase();
  return `They are after ${what}. ${f.trap && sim.state.hostility[f.gang] > OUTREACH.trapAt ? 'It smells like a setup: they have been asking who you go around with. Don\'t go alone, or cool them off first.' : 'It looks like they mean to talk.'}`;
}
export function sendAhead(sim: Sim, g: Gang): Result {
  const f = feelerOf(sim, g); if (!f) return no('Nobody is asking.'); if (f.gift) return no('You sent something already.'); if (sim.state.dirty < OUTREACH.gift) return no(`You need ${money(OUTREACH.gift)}.`);
  sim.state.dirty -= OUTREACH.gift; sim.state.gangCash[g] += OUTREACH.gift; f.gift = true; remember(sim, g, 'gift'); anger(sim, g, -OUTREACH.soothed); warm(sim, g, 8); return ok('"They took it, and they liked it."');
}
export function takeAlong(sim: Sim, g: Gang): Result {
  const f = feelerOf(sim, g); if (!f) return no('Nobody is asking.'); const p = sim.state.people[f.by]; f.backup = !f.backup;
  return ok(f.backup ? `${p.first} will be at your shoulder.` : `${p.first} stays behind.`);
}
export function agree(sim: Sim, g: Gang): Result {
  const f = feelerOf(sim, g); if (!f) return no('Nobody is asking.'); const o = outfitOf(sim, g), was = o.wants;
  o.wants = { kind: f.want, against: f.against, until: f.until }; const r = askTalk(sim, g); if (!r.ok) { o.wants = was; return r; }
  const t = sim.state.x.rivals.talk!; t.trap = f.trap; if (f.backup) t.backup = f.by; const tie = tieOf(sim, g); if (tie) { tie.step = 'set'; tie.who = -1; } drop(sim, f); return r;
}
export function turnDown(sim: Sim, g: Gang): Result {
  const f = feelerOf(sim, g); if (!f) return no('Nobody is asking.'); drop(sim, f); anger(sim, g, OUTREACH.snub); return ok('"I\'ll tell them no. Politely."');
}

// ---------- at the table ----------
/** Whoever the player is bringing to the sit-down, if they can make it. */
export function mate(sim: Sim): Person | undefined {
  const id = sim.state.x.rivals.talk?.backup, p = id === undefined ? undefined : sim.state.people[id]; return p?.crew && !away(sim, p) ? p : undefined;
}
/** The player is about to sit. A boss who meant trouble calls it off if somebody came along, and otherwise the meeting is over. */
export function springTrap(sim: Sim): 'talk' | 'deterred' | 'ambush' {
  const r = sim.state.x.rivals, t = r.talk; if (!t?.trap) return 'talk'; t.trap = false;
  if (sim.state.hostility[t.gang] <= OUTREACH.trapAt) return 'talk'; if (mate(sim)) return 'deterred';
  anger(sim, t.gang, 15); r.talk = null; const text = `${the(sim, t.gang)} set you up. There was never going to be any talking`; sim.report(text); sim.say(text, 'bad'); return 'ambush';
}

/** Word that arrives this morning. A boss who already wanted something sends it this way too. */
function morning(sim: Sim) {
  const s = sim.state, by = listener(sim); if (!by) return;
  for (const g of GANGS) {
    const o = outfitOf(sim, g), boss = bossOf(o); if (o.gone || vassal(sim, g) || !boss || boss.cell > sim.now() || feelerOf(sim, g) || s.x.rivals.talk?.gang === g) continue;
    if (o.wants) { const w = o.wants; o.wants = null; arrive(sim, g, by, w.kind, w.against, false); continue; }
    const rng = new Rng((s.seed ^ Math.imul(s.day * 8 + g, 0x2545f491)) >>> 0), step = tieOf(sim, g)?.step ?? 'none';
    if (o.war || step !== 'none' || s.day < OUTREACH.day || s.day < (of(sim).next[g] ?? 0) || sim.corners(0) < OUTREACH.corners || !rng.chance(OUTREACH.odds)) continue;
    const want: Deal | null = !dealWith(sim, g, 'turf') ? 'turf' : !atPeace(sim, g) ? 'peace' : null; if (!want) continue;
    const trap = s.hostility[g] > OUTREACH.trapAt && (o.temper === 'hothead' || o.temper === 'greedy') && rng.chance(OUTREACH.trapOdds);
    arrive(sim, g, by, want, 0, trap);
  }
}
function hour(sim: Sim) {
  const now = sim.now();
  for (const f of [...of(sim).feelers]) {
    const o = outfitOf(sim, f.gang), p = sim.state.people[f.by];
    if (o.gone || (o.war && f.want !== 'peace')) { drop(sim, f); continue; }
    // Somebody else picks it up if the one who took the message is gone.
    if (!p.crew) { const next = listener(sim); if (!next) { drop(sim, f); continue; } f.by = next.id; f.asking = 0; f.backup = false; }
    if (f.asking && now >= f.asking) { f.asking = 0; f.known = true; sim.say(`${sim.state.people[f.by].first}, about ${low(sim, f.gang)}: "${found(sim, f)}"`, f.trap ? 'bad' : 'info'); }
    if (now >= f.until) { drop(sim, f); anger(sim, f.gang, OUTREACH.silent); sim.say(`${the(sim, f.gang)} heard nothing back, and take it badly`, 'bad'); }
  }
}
export const outreach = { fresh: (): Outreach => ({ feelers: [], next: [] }), day: morning, hour } satisfies Feature<Outreach>;
