import { opening, type Kind, type Moment } from '../sim/banter';
import { residentsOf } from '../sim/visits';
import { buyerOf, dryBuyer } from '../sim/drybuyer';
import { energyOf } from '../sim/wellbeing';
import type { Actor } from '../game/actors';
import { doing } from '../game/posts';
import type { Game } from '../game/game';
import { spoken, type Talk } from './talk';
import { sideTone } from './tone';
import type { portraits } from '../render/portrait';
import { title } from './crew';

/** Draws a face. Set once there is something to draw with; tests have nothing. */
let draw: ReturnType<typeof portraits> | null = null;
export const setPortraits = (f: ReturnType<typeof portraits>) => { draw = f; };

/** Who you are talking to and how things look to them, for the conversation window. */
export function talkWith(g: Game, a: Actor, open: boolean): Talk {
  const { sim } = g, p = a.person ?? null;
  const kind: Kind = a.role === 'agent' ? 'other' : a.kind === 'cop' ? 'cop' : a.kind === 'goon' ? 'goon' : !p ? 'other' : p.crew ? 'crew' : p.job === 'owner' ? 'owner' : 'street';
  const name = p && !a.title ? sim.name(p) : a.role === 'agent' ? 'Agent' : a.kind === 'cop' ? 'Officer' : a.title ?? 'Stranger';
  const voice = p && dryBuyer(sim).offer && buyerOf(sim) === p ? 'pillow' as const : undefined;
  const moment = (): Moment => ({ voice, sim, p, kind, district: g.corner().district, corner: g.corner().id, doing: p?.crew ? doing(g, p) || undefined : undefined,
    venue: a.role === 'dancer' || (a.nest && a.role === 'guest') ? 'club' : a.role === 'gambler' ? 'tables' : undefined, hurt: a.hp < (kind === 'cop' ? 90 : kind === 'goon' ? 75 : 45), home: !!(p && a.role === 'resident' && a.nest && residentsOf(sim, a.place).includes(p)), wanted: g.wanted > 0, armed: g.weapon > 0, carrying: !!sim.state.hand });
  const role = (): string => (voice === 'pillow' ? 'Stuffs sleep pillows' : a.role === 'gumshoe' ? 'City detective' : a.role === 'broker' ? 'Information broker' : kind === 'cop' ? `${g.city.districts[g.corner().district].name} precinct` : kind === 'goon' && a.gang ? sim.factionName(a.gang) : kind === 'crew' && p ? `${p.crew === 'idle' ? 'Off work' : p.crew === 'hacker' ? 'Cyber' : p.crew![0].toUpperCase() + p.crew!.slice(1)} · ${title(sim, p)}` : kind === 'owner' && p ? sim.lotName(p.lot) : kind === 'street' ? 'On the street' : '');
  const who = { id: 'them', name, tone: kind === 'goon' && a.gang ? sideTone(a.gang) : undefined };
  return {
    key: `${sim.state.day}:${p ? p.id : `${kind}:${a.role}:${a.title ?? ''}:${a.lot}`}`, who: [who], role: role(), open, face: () => draw?.(a),
    trust: p ? () => ({ n: p.rel, word: sim.trustWord(p.rel) }) : undefined,
    pills: () => (p && energyOf(sim, p) < 30 ? [{ text: 'Worn out', tone: 'bank' as const }] : p && energyOf(sim, p) < 50 ? [{ text: 'Tired', tone: 'plain' as const }] : []),
    moment: p || kind === 'cop' ? moment : undefined,
    // Somebody with no name of their own says whatever their screen has in quotes.
    greet: p || kind === 'cop' || kind === 'goon' ? () => opening(moment()).map(x => spoken(who.id, x)) : undefined,
  };
}
