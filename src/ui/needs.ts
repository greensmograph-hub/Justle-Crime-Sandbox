import { lotsSell } from '../sim/carlots';
import type { Result } from '../sim/sim';
import { called } from '../world/brands';
import { harmRows } from './damage';
import { callCar, carFromGarage, keepRide } from '../game/needs';
import { SPECS, type CarKind } from '../game/carPhysics';
import type { Game } from '../game/game';
import { ARRESTS, CAR_STYLE, COFFEE, DISH_KEYS, ENERGY, HAIRCUT, HAIRCUT_STYLE, armorBonus, dish, eatTakeout, fedOn, glovesBonus, maskBonus, takeAway, takeout, TAKEOUT, warmFor, PIECE_KEYS, REST, SHOWROOM, SLOTS, TRADE_IN, valetCost, WASH, buyPiece, coffee, fatigue, haircut, me, meal, owns, piece, rank, ridePrice, style, wash, wear, wearGoods, type PieceId, type Slot } from '../sim/needs';
import { money } from '../sim/sim';
import { flash, level, standsOut } from '../sim/flash';
import type { Screen } from './features';
import { flashRows, flashShown } from './flash';
import type { Action, Row } from './panel';

const SLOT_NAME: Record<Slot, string> = { mask: 'Mask', armor: 'Armor', gloves: 'Gloves', top: 'Top', shoes: 'Shoes', bag: 'Bag', chain: 'Chain', watch: 'Watch' };
const pct = (n: number) => `${Math.round((n - 1) * 100)}%`;
const share = (n: number) => (n === 1 ? 'as usual' : n > 1 ? `${pct(n)} more` : `${pct(2 - n)} less`);
const name = (kind: string) => { const n = SPECS[kind as CarKind].name; return n[0].toUpperCase() + n.slice(1); };
/** How a piece compares with what is worn in its place. */
export const versus = (g: Game, id: PieceId) => { const was = me(g.sim).worn[piece(id).slot], d = piece(id).style - (was ? piece(was).style : 0); return `style ${piece(id).style}, ${d < 0 ? d : `+${d}`} for you`; };

function you(g: Game): Row[] {
  const { sim } = g, s = me(sim), r = rank(sim), tired = fatigue(sim), day = sim.state.day, f = fedOn(sim);
  const goods = PIECE_KEYS.filter(id => { const k = piece(id).from; return k && !owns(sim, id) && sim.carrying(k) > 0; });
  const held = PIECE_KEYS.filter(id => { const k = piece(id).item; return k && sim.carrying(k) > 0; });
  return [
    { h: 'Energy', tone: 'you' },
    { meters: [{ label: ['Rested', 'Tired', 'Worn out'][tired], n: s.energy, of: 100, value: `${Math.round(s.energy)}`, tone: tired === 2 ? 'bad' : tired ? 'goal' : 'you' }] },
    { chips: [...(f ? [{ text: `${dish(f.id).boost} ${Math.ceil(f.left)}h`, tone: 'cash' as const }] : [{ text: 'No meal boost' }])] },
    { tip: ['Rested. Steady hands and quick feet.', 'Tired. You sprint slower, you can\'t slide, and locks and wires are harder.', 'Worn out. No sprinting, sliding or climbing, and your hands shake.'][tired] },
    { tip: `Sleep in a bed to fill it, ${REST.bed.energy} an hour. A sofa gives ${ENERGY.sofa} an hour. Diners and corner stores sell coffee, but each cup does less until you sleep.` },
    { tip: f ? `${dish(f.id).boost}: ${dish(f.id).does}.` : 'A good meal gives a boost for a few hours, and every dish gives a different one.' },
    { h: 'Style', tone: 'cash', n: `${style(sim)} · ${r.name}` },
    { chips: [{ text: `Clothes ${Math.round(s.clean * 100)}% clean`, tone: s.clean < 0.5 ? 'bad' : undefined }, s.cut > day ? { text: `Haircut +${HAIRCUT_STYLE}, ${s.cut - day}d`, tone: 'cash' } : { text: 'No haircut' }, s.car >= 1 ? { text: `Car +${Math.round(s.car)}`, tone: 'cash' } : { text: 'No car nearby' }] },
    { tip: r.gain === 1 ? 'People take you as they find you. A haircut, clean clothes and a good car nearby raise your style.' : `People warm to you ${share(r.gain)} and hold ${r.loss < 1 ? 'less' : 'more'} against you.` },
    ...flashRows(g),
    { h: 'Wearing', tone: 'goal' },
    ...SLOTS.filter(slot => sim.state.x.unlocks.all || s.worn[slot]).map((slot): Row => { const id = s.worn[slot]; return id ? { icon: slot, label: piece(id).name, note: `${SLOT_NAME[slot]}${piece(id).perk ? ` · ${piece(id).perk}` : ` · style ${piece(id).style}`}${slot === 'chain' || slot === 'watch' || slot === 'mask' || slot === 'bag' || slot === 'armor' || slot === 'gloves' ? ' · take off' : ''}`, off: slot === 'top' || slot === 'shoes', run: () => wear(sim, id) } : { icon: slot, label: `No ${SLOT_NAME[slot].toLowerCase()}`, note: slot === 'armor' ? 'Under the counter at trusted pawn shops' : slot === 'gloves' ? 'Corner stores, garden supply, or pawn under the counter' : slot === 'mask' || slot === 'bag' ? 'Streetwear and pawn shops' : 'Jewelry stores and pawn shops', off: true, run: () => {} }; }),
    ...(s.closet.length || goods.length || held.length ? [{ h: 'Closet and pockets', tone: 'bank' } as Row] : []),
    ...[...s.closet, ...held].map((id): Action => ({ icon: piece(id).item ?? piece(id).slot, label: `Wear the ${piece(id).name.toLowerCase()}`, note: versus(g, id), run: () => wear(sim, id) })),
    ...goods.map((id): Action => ({ icon: piece(id).item ?? piece(id).slot, label: `Keep a ${piece(id).name.toLowerCase()} for yourself`, note: `${versus(g, id)} · uses one you carry`, run: () => wearGoods(sim, id) })),
    ...(s.ride ? [{ h: 'Your car', tone: 'you' } as Row, { icon: 'car', label: `Have your ${SPECS[s.ride.kind as CarKind].name} brought round`, note: `${money(valetCost(sim))}, repairs included`, off: sim.state.dirty < valetCost(sim), run: () => callCar(g) } as Row]
      : sim.state.x.unlocks.all ? [{ h: 'Your car', tone: 'you' } as Row, { chips: [{ text: 'No car' }] } as Row, { tip: `${lotsSell(sim) ? 'Car lots sell cars.' : 'Garages sell cars for clean money.'} A stolen one counts for less, and dents show.` } as Row] : []),
    { h: 'If you are arrested', tone: 'bad', n: ARRESTS[s.arrest].name }, { tip: ARRESTS[s.arrest].note },
  ];
}

/** Whether the counter is being asked for a bag. It stays as picked from one shop to the next. */
let toGo = false;
/** The meals carried out, for the Bag page. */
/** The crunch of eating, when something was eaten. */
export const chew = (g: Game, r: Result): Result => { if (r.ok) g.sfx('chew'); return r; };
export function takeoutRows(g: Game): Row[] {
  const { sim } = g, bag = takeout(sim);
  return bag.length ? [{ h: 'Food to go', tone: 'you', n: `${bag.length} / ${TAKEOUT}` }, ...bag.map((t, i): Action => { const d = dish(t.dish); return { label: `Eat: ${t.name}`, note: `${d.boost}: ${d.does}, ${d.hours}h`, run: () => chew(g, eatTakeout(sim, i)) }; })] : [];
}

/** Fatigue, style, and how hard arrests hit. */
export const needsScreen: Screen = {
  tab: { name: 'You', tone: 'you', rows: you },
  hud(g) { const f = fedOn(g.sim), w = warmFor(g.sim), mb = maskBonus(g.sim), ab = armorBonus(g.sim), gb = glovesBonus(g.sim); const loud = flashShown(g) && level(g.sim).from > 0, over = loud && standsOut(g.sim, g.corner().district) > 0;
    return [...(ab.name ? [{ text: `${ab.name} · -${Math.round((1 - ab.dmg) * 100)}% dmg`, tone: 'you' as const }] : []), ...(mb.name ? [{ text: `${mb.name} · +${Math.round((mb.delay - 1) * 100)}% alert time`, tone: 'you' as const }] : []), ...(gb.name ? [{ text: `${gb.name} · no prints`, tone: 'you' as const }] : []), ...(loud ? [{ text: `${level(g.sim).name} · ${flash(g.sim)}${over ? ' · stands out' : ''}`, tone: over ? 'bad' as const : 'cash' as const }] : []), ...(f ? [{ text: `${dish(f.id).boost} · ${Math.ceil(f.left)}h`, tone: 'you' as const }] : []), ...(w ? [{ text: `Warmed up · ${Math.ceil(w)}h`, tone: 'you' as const }] : [])]; },
  shop(g, b) {
    const { sim } = g, k = sim.kind(b), s = me(sim), cash = sim.state.dirty, rows: Row[] = [];
    if (k === 'diner' || k === 'corner') {
      rows.push({ h: 'Take a break', tone: 'you', n: `Energy ${Math.round(s.energy)}` }, { label: 'Cup of coffee', note: `${money(COFFEE)} · energy +${Math.round(ENERGY.coffee * ENERGY.wear ** s.cups)}`, off: cash < COFFEE, run: () => coffee(sim, b) });
    }
    const menu = DISH_KEYS.filter(id => (dish(id).at as string[]).includes(k));
    const full = takeout(sim).length >= TAKEOUT;
    if (menu.length) rows.push({ h: 'Eat something', tone: 'you', n: toGo ? `Carrying ${takeout(sim).length} / ${TAKEOUT}` : fedOn(sim) ? dish(fedOn(sim)!.id).boost : 'One boost at a time' },
      { seg: [{ label: 'Eat here', on: !toGo, run: () => { toGo = false; } }, { label: 'To go', on: toGo, run: () => { toGo = true; } }] },
      ...menu.map((id): Action => { const d = dish(id), sold = called(sim.lot(b), id, d.name); return { label: `${sold} · ${money(d.cost)}`, note: `${d.boost}: ${d.does}, ${d.hours}h · health +${d.health}, energy +${Math.round(d.energy * ENERGY.wear ** s.cups)}`, off: cash < d.cost || (toGo && full), run: () => (toGo ? takeAway(sim, b, id, sold) : chew(g, meal(sim, b, id))) }; }));
    if (k === 'laundry') rows.push({ h: 'Your clothes', tone: 'you', n: `${Math.round(s.clean * 100)}% clean` }, { label: 'Wash what you have on', note: money(WASH), off: cash < WASH || s.clean > 0.97, run: () => wash(sim, b) });
    if (k === 'barber') rows.push({ h: 'Take a seat', tone: 'you' }, { label: 'Haircut', note: `${money(HAIRCUT)} · style +${HAIRCUT_STYLE} for a few days`, off: cash < HAIRCUT, run: () => haircut(sim, b) });
    const wares = PIECE_KEYS.filter(id => (piece(id).at as string[]).includes(k));
    if (wares.length) rows.push({ h: 'Something to wear', tone: 'you', n: `Style ${style(sim)}` }, ...wares.map((id): Action => { const p = piece(id); return { icon: p.slot, label: owns(sim, id) ? `${called(sim.lot(b), id, p.name)}: owned` : called(sim.lot(b), id, p.name), note: owns(sim, id) ? `${p.perk ? `${p.perk}. ` : `Style ${p.style}. `}Change clothes on your phone, under You` : `${money(p.cost)} · ${p.perk ?? versus(g, id)}`, off: owns(sim, id) || cash < p.cost, run: () => buyPiece(sim, b, id) }; }));
    if (k === 'garage') keepRide(g); // the car as it stands now is what they look at
    if (k === 'garage' && lotsSell(sim)) rows.push({ p: 'Cars are sold at the car lots now. Some weeks there is a used one or two parked out front here.' });
    else if (k === 'garage') rows.push({ h: 'Cars for sale', tone: 'bank', n: 'Paid from the bank' }, ...(s.ride ? [{ p: `They take your ${SPECS[s.ride.kind as CarKind].name} in part exchange, for up to ${TRADE_IN * 100}% of its price.${s.ride.damage > 0.05 ? ` It is in ${Math.round((1 - s.ride.damage) * 100)}% condition, and that comes off.` : ''}` }, ...harmRows(s.ride.damage, s.ride.harm)] : []),
      ...SHOWROOM.map((c): Action => { const cost = ridePrice(sim, c.kind), mine = s.ride?.kind === c.kind; return { icon: 'car', label: mine ? `${name(c.kind)}: yours` : name(c.kind), note: `${money(mine ? c.cost : cost)} in the bank · style +${CAR_STYLE[c.kind]}`, off: mine || sim.state.bank < cost, run: () => carFromGarage(g, c.kind) }; }));
    return rows;
  },
};
