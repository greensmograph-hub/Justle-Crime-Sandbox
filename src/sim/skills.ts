import type { BizKind } from '../world/city';
import type { FurnKind } from './data';
import type { Bend } from './features';
import type { Person, Sim } from './sim';

/**
 * Things the player learns from people, as thanks for a bigger job or from the host of an evening. A skill makes something
 * work better and never locks anything: every machine runs without one. Other features ask `knows(sim, 'still')`.
 */
export interface Skill { name: string; note: string; /** Who can teach it: kinds of shop, or an evening out. */ from: (BizKind | 'dinner' | 'lunch' | 'poker' | 'opening')[]; /** Machines that run faster. */ machines?: FurnKind[]; bend?: Partial<Record<Bend, number>> }
const sk = (name: string, note: string, from: Skill['from'], more: Pick<Skill, 'machines' | 'bend'>): Skill => ({ name, note, from, ...more });
export const PACE = 1.15;
export const SKILLS = {
  roots: sk('Strong roots', 'Planters grow 15% faster', ['garden'], { machines: ['planter'] }),
  kitchen: sk('Kitchen timing', 'Bagging tables, drying racks, ovens and vape benches work 15% faster', ['diner'], { machines: ['bagger', 'dryer', 'oven', 'vaper'] }),
  still: sk('Clean cuts', 'Mash and oak barrels, stills and bottling tables work 15% faster', ['bar'], { machines: ['mashbarrel', 'still', 'oakbarrel', 'bottler'] }),
  plates: sk('Fine printing', 'Bill printers, cutters and laminators work 15% faster', ['print'], { machines: ['printer', 'cutter', 'laminator'] }),
  solder: sk('Steady solder', 'Strip benches and phone labs work 15% faster', ['phones'], { machines: ['strip', 'lab'] }),
  discs: sk('Speed burning', 'Disc towers work 15% faster', ['video'], { machines: ['burner'] }),
  cloth: sk('Hot transfers', 'DTG printers and sewing machines work 15% faster', ['streetwear'], { machines: ['press', 'jeanssew', 'bagsew'] }),
  stones: sk('Stone setting', "Gold crucibles and jeweler's benches work 15% faster", ['jewelry'], { machines: ['crucible', 'setter'] }),
  truing: sk('Spoke by spoke', 'Frame jigs and bicycle stands work 15% faster', ['cycles'], { machines: ['bikejig', 'bikestand'] }),
  spanner: sk('Quick strip', 'Car lifts work 15% faster', ['garage', 'chop'], { machines: ['lift'] }),
  overclock: sk('Overclocking', 'Mining rigs, render nodes and phone walls do 15% more', ['miner', 'clicks', 'render'], { machines: ['rig', 'node', 'phonewall'] }),
  books: sk('Two sets of books', 'Your businesses can launder 20% more', ['laundry'], { bend: { launder: 1.2 } }),
  haggle: sk('Bulk buying', 'Shops charge you 6% less', ['corner'], { bend: { cost: 0.94 } }),
  collector: sk('Firm handshake', 'Protection pays 20% more', ['pawn'], { bend: { protection: 1.2 } }),
  service: sk('Chair-side manner', 'Businesses you own earn 10% more', ['barber'], { bend: { income: 1.1 } }),
  manners: sk('Table manners', 'People warm to you 10% faster', ['dinner', 'opening'], { bend: { gain: 1.1 } }),
  contacts: sk('Good contacts', 'Jobs pay 15% more', ['lunch'], { bend: { job: 1.15 } }),
  poker: sk('Poker face', 'Your crimes draw 10% less heat', ['poker'], { bend: { heat: 0.9 } }),
} satisfies Record<string, Skill>;
export type SkillId = keyof typeof SKILLS;
export const SKILL_KEYS = Object.keys(SKILLS) as SkillId[];
export const skill = (id: SkillId): Skill => SKILLS[id];

export const knows = (sim: Sim, id: SkillId) => !!sim.state.x.missions.skills[id];
export function learnSkill(sim: Sim, id: SkillId, from: Person) { sim.state.x.missions.skills[id] = { day: sim.state.day, who: from.id }; sim.bump('skills'); }
/** What this kind of shop, or this kind of evening, could still teach the player. */
export const taughtBy = (sim: Sim, where: Skill['from'][number]): SkillId | undefined => SKILL_KEYS.find(id => skill(id).from.includes(where) && !knows(sim, id));
const BY_MACHINE = new Map(SKILL_KEYS.flatMap(id => (skill(id).machines ?? []).map(k => [k, id] as const)));
/** How much faster a machine runs for what the player knows. */
export const skillPace = (sim: Sim, k: FurnKind) => { const id = BY_MACHINE.get(k); return id && knows(sim, id) ? PACE : 1; };
export function skillBend(sim: Sim, what: Bend) { let n = 1; for (const k in sim.state.x.missions.skills) n *= SKILLS[k as SkillId] ? skill(k as SkillId).bend?.[what] ?? 1 : 1; return n; }
