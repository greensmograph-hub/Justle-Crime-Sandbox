import { harmRows } from './damage';
import { callCar, carFromGarage, keepRide } from '../game/needs';
import { SPECS, type CarKind } from '../game/carPhysics';
import type { Game } from '../game/game';
import { ARRESTS, CAR_STYLE, COFFEE, DISH_KEYS, ENERGY, HAIRCUT, HAIRCUT_STYLE, dish, fedOn, PIECE_KEYS, SHOWROOM, SLOTS, TRADE_IN, VALET, WASH, buyPiece, coffee, fatigue, haircut, me, meal, owns, piece, rank, ridePrice, style, wash, wear, wearGoods, type PieceId, type Slot } from '../sim/needs';
import { money } from '../sim/sim';
import type { Screen } from './features';
import type { Action, Row } from './panel';

const SLOT_NAME: Record<Slot, string> = { top: 'Top', shoes: 'Shoes', chain: 'Chain', watch: 'Watch' };
const pct = (n: number) => `${Math.round((n - 1) * 100)}%`;
const share = (n: number) => (n === 1 ? 'as usual' : n > 1 ? `${pct(n)} more` : `${pct(2 - n)} less`);
const name = (kind: string) => { const n = SPECS[kind as CarKind].name; return n[0].toUpperCase() + n.slice(1); };
/** How a piece compares with what is worn in its place. */
const versus = (g: Game, id: PieceId) => { const was = me(g.sim).worn[piece(id).slot], d = piece(id).style - (was ? piece(was).style : 0); return `style ${piece(id).style}, ${d < 0 ? d : `+${d}`} for you`; };

function you(g: Game): Row[] {
  const { sim } = g, s = me(sim), r = rank(sim), tired = fatigue(sim), day = sim.state.day;
  const goods = PIECE_KEYS.filter(id => { const k = piece(id).from; return k && !owns(sim, id) && sim.carrying(k) > 0; });
  const held = PIECE_KEYS.filter(id => { const k = piece(id).item; return k && sim.carrying(k) > 0; });
  return [
    { h: 'Energy', tone: 'you', n: `${Math.round(s.energy)} / 100` },
    { p: ['Rested. Steady hands and quick feet.', 'Tired. You sprint slower, you can\'t slide, and locks and wires are harder.', 'Worn out. No sprinting, sliding or climbing, and your hands shake.'][tired] },
    { p: `Sleep in a bed to fill it. Resting on a sofa gives ${ENERGY.sofa}. Diners and corner stores sell coffee, but each cup does less until you sleep.` },
    ...((): Row[] => { const f = fedOn(sim); return f ? [{ p: `${dish(f.id).boost}: ${dish(f.id).does}, for ${Math.ceil(f.left)} more ${Math.ceil(f.left) === 1 ? 'hour' : 'hours'}.` }] : [{ p: 'A good meal gives a boost for a few hours, and every dish gives a different one.' }]; })(),
    { h: 'Style', tone: 'cash', n: `${style(sim)} · ${r.name}` },
    { p: r.gain === 1 ? 'People take you as they find you.' : `People warm to you ${share(r.gain)} and hold ${r.loss < 1 ? 'less' : 'more'} against you.` },
    { p: `Clothes ${Math.round(s.clean * 100)}% clean. ${s.cut > day ? `Fresh haircut, +${HAIRCUT_STYLE} for ${s.cut - day} more ${s.cut - day === 1 ? 'day' : 'days'}.` : 'You could use a haircut.'} ${s.car >= 1 ? `The car nearby adds ${Math.round(s.car)}.` : 'A good car nearby would help.'}` },
    { h: 'Wearing', tone: 'goal' },
    ...SLOTS.map((slot): Row => { const id = s.worn[slot]; return id ? { icon: slot, label: piece(id).name, note: `${SLOT_NAME[slot]} · style ${piece(id).style}${slot === 'chain' || slot === 'watch' ? ' · take off' : ''}`, off: slot === 'top' || slot === 'shoes', run: () => wear(sim, id) } : { icon: slot, label: `No ${SLOT_NAME[slot].toLowerCase()}`, note: 'Jewelry stores and pawn shops', off: true, run: () => {} }; }),
    ...(s.closet.length || goods.length || held.length ? [{ h: 'Closet and pockets', tone: 'bank' } as Row] : []),
    ...[...s.closet, ...held].map((id): Action => ({ icon: piece(id).item ?? piece(id).slot, label: `Wear the ${piece(id).name.toLowerCase()}`, note: versus(g, id), run: () => wear(sim, id) })),
    ...goods.map((id): Action => ({ icon: piece(id).item ?? piece(id).slot, label: `Keep a ${piece(id).name.toLowerCase()} for yourself`, note: `${versus(g, id)} · uses one you carry`, run: () => wearGoods(sim, id) })),
    { h: 'Your car', tone: 'you' },
    s.ride ? { icon: 'car', label: `Have your ${SPECS[s.ride.kind as CarKind].name} brought round`, note: `${money(VALET)}, repairs included`, off: sim.state.dirty < VALET, run: () => callCar(g) } : { p: 'Garages sell cars for clean money. A stolen one counts for less, and dents show.' },
    { h: 'If you are arrested', tone: 'bad', n: ARRESTS[s.arrest].name }, { p: ARRESTS[s.arrest].note },
  ];
}

/** Fatigue, style, and how hard arrests hit. */
export const needsScreen: Screen = {
  tab: { name: 'You', tone: 'you', rows: you },
  hud(g) { const f = fedOn(g.sim); return f ? [{ text: `${dish(f.id).boost} · ${Math.ceil(f.left)}h`, tone: 'you' as const }] : []; },
  shop(g, b) {
    const { sim } = g, k = sim.kind(b), s = me(sim), cash = sim.state.dirty, rows: Row[] = [];
    if (k === 'diner' || k === 'corner') {
      rows.push({ h: 'Take a break', tone: 'you', n: `Energy ${Math.round(s.energy)}` }, { label: 'Cup of coffee', note: `${money(COFFEE)} · energy +${Math.round(ENERGY.coffee * ENERGY.wear ** s.cups)}`, off: cash < COFFEE, run: () => coffee(sim, b) });
    }
    const menu = DISH_KEYS.filter(id => (dish(id).at as string[]).includes(k));
    if (menu.length) rows.push({ h: 'Eat something', tone: 'you', n: fedOn(sim) ? dish(fedOn(sim)!.id).boost : 'One boost at a time' }, ...menu.map((id): Action => { const d = dish(id); return { label: `${d.name} · ${money(d.cost)}`, note: `${d.boost}: ${d.does}, ${d.hours}h · health +${d.health}, energy +${Math.round(d.energy * ENERGY.wear ** s.cups)}`, off: cash < d.cost, run: () => meal(sim, b, id) }; }));
    if (k === 'laundry') rows.push({ h: 'Your clothes', tone: 'you', n: `${Math.round(s.clean * 100)}% clean` }, { label: 'Wash what you have on', note: money(WASH), off: cash < WASH || s.clean > 0.97, run: () => wash(sim, b) });
    if (k === 'barber') rows.push({ h: 'Take a seat', tone: 'you' }, { label: 'Haircut', note: `${money(HAIRCUT)} · style +${HAIRCUT_STYLE} for a few days`, off: cash < HAIRCUT, run: () => haircut(sim, b) });
    const wares = PIECE_KEYS.filter(id => (piece(id).at as string[]).includes(k));
    if (wares.length) rows.push({ h: 'Something to wear', tone: 'you', n: `Style ${style(sim)}` }, ...wares.map((id): Action => ({ icon: piece(id).slot, label: owns(sim, id) ? `${piece(id).name}: owned` : piece(id).name, note: owns(sim, id) ? `Style ${piece(id).style}. Change clothes on your phone, under You` : `${money(piece(id).cost)} · ${versus(g, id)}`, off: owns(sim, id) || cash < piece(id).cost, run: () => buyPiece(sim, b, id) })));
    if (k === 'garage') keepRide(g); // the car as it stands now is what they look at
    if (k === 'garage') rows.push({ h: 'Cars for sale', tone: 'bank', n: 'Paid from the bank' }, ...(s.ride ? [{ p: `They take your ${SPECS[s.ride.kind as CarKind].name} in part exchange, for up to ${TRADE_IN * 100}% of its price.${s.ride.damage > 0.05 ? ` It is in ${Math.round((1 - s.ride.damage) * 100)}% condition, and that comes off.` : ''}` }, ...harmRows(s.ride.damage, s.ride.harm)] : []),
      ...SHOWROOM.map((c): Action => { const cost = ridePrice(sim, c.kind), mine = s.ride?.kind === c.kind; return { icon: 'car', label: mine ? `${name(c.kind)}: yours` : name(c.kind), note: `${money(mine ? c.cost : cost)} in the bank · style +${CAR_STYLE[c.kind]}`, off: mine || sim.state.bank < cost, run: () => carFromGarage(g, c.kind) }; }));
    return rows;
  },
};
