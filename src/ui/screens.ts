import { atmView } from './atm';
import { flatAt, inBuilding } from '../sim/landlord';
import { DAY_LENGTHS } from '../sim/options';
import { isWeed, showOf, tagged } from '../sim/packaging';
import { TUNE, grade } from '../sim/tune';
import { bustText, hoursFor as bustHours } from '../sim/bust';
import { hotStage } from '../sim/hotcar';
import { gradeOf, gradeWord, wageAs } from '../sim/grade';
import { dollyRows } from './dolly';
import { SPECS } from '../game/carPhysics';
import { handOver, paid } from '../game/juice';
import { poachRisk, poached } from '../game/poach';
import { saleRisk, sold } from '../game/street';
import { chew, takeoutRows } from './needs';
import { supplyOf } from '../sim/power';
import { SCANNER, buyFob, buyScanner, fobPrice, hasScanner } from '../sim/fobs';
import { customName } from '../sim/names';
import { LEASE, accountOf, chained, hoursLeft, rentOf, troubleOf } from '../sim/lease';
import { cutChain } from '../game/locks';
import { tenantOf } from '../world/tenants';
import { openSpot } from './talent';
import { checkOver } from './damage';
import { hoursText, securityOf, securityText } from '../sim/burglary';
import type { Door } from '../render/doors';
import { lockGrade } from '../game/heist';
import { canPry, lockName, otherWay, pickLock, pryDoor } from '../game/locks';
import { noPicks } from '../game/pick';
import { picksLeft, picksOf } from '../sim/picks';
import { unitOf } from '../world/interior';
import { openBoard } from './board';
import { specOf, BIZ, CHOP_PAY, CHOP_SHOP_BONUS, CAR_TRUST, LAUNDER_CUT, carWorth, FURN, spoken, KNACKS, FURN_KEYS, ITEMS, ITEM_KEYS, POCKET, PROTECTION, TIERS, type FurnKind, type Gang, type Item, type Tier } from '../sim/data';
import { money, type Biz, type Furn, type Person, type Role, type Sim } from '../sim/sim';
import { contraband } from '../sim/laws';
import { lotOf, lotPoint, vacant } from '../world/city';
import { makerOf } from '../world/ads';
import { addressOf } from '../world/address';
import { clickRows, coinRows, computerView, gigRows, warningRows, type App } from './computer';
import { HACK, avLevel, computers, installed, hackRisk, riskText } from '../sim/hacking';
import type { Actor } from '../game/actors';
import type { Game } from '../game/game';
import type { CityMap } from './map';
import { BigMap } from './bigmap';
import type { Action, Panel, Row, View } from './panel';
import { clubLots } from '../sim/clubs';
import { openClub } from './clubs';
import { bookPace } from '../sim/upgrades';
import { openBench } from './upgrades';
import { report, title, troubleRows, troubleTone } from './crew';
import { ordersRows } from './orders';
import { SCREENS, type Page } from './features';
import { UNLOCKS, isOpen, unlock } from '../sim/unlocks';
import { safeRows, bagCashRows } from './cash';
import { rackView } from './rack';
import { envelopeNote, placesChart } from './places';
import { keptAt, washable } from '../sim/cash';
import { meet, wear, piece, PIECE_KEYS, buyPiece, owns } from '../sim/needs';
import { isStraight, straightLine } from '../sim/straight';
import { HAZARDS } from '../sim/risks';
import { accuseRows, agentView } from './feds';
import { learn } from '../sim/heist';
import { doorstep, workplace } from '../sim/smuggling';
import { fieldOffice } from '../sim/feds';
import { isStorage } from '../sim/storage';
import { storageDoor } from './storage';
import { lootRows } from './street';
import { owedOf } from '../sim/seize';
import { favorRows, jobRows } from './missions';
import { memoryText } from '../sim/trust';
import { openHouse } from './gambling';
import { openGallery } from './art';
import { isGallery } from '../sim/art';
import { tablesIn } from '../sim/gambling';
import { askForSergeant } from './politics';
import { knackOf } from '../sim/gambling';
import { WEAPONS, WEAPON_KEYS, buyWeapon, choose, cuttersOut, hasWeapon, inSlot, isLongGun, slotOf, stashWeaponInTrunk, takeWeaponFromTrunk, trunkWeapons, weaponsOwned } from '../sim/arms';
import { gangRows, rivalView } from './rivals';
import { tableRows, tableTalk } from './meeting';
import { openFire } from '../game/meeting';
import { sideTone, type Tone } from './tone';
import { talkWith } from './talkwith';
import { BROKEN, aim, freshHub, hubView, type HubState } from './hub';
import { NOTICES, markRead, toneOf, unread, when } from '../sim/notices';

const signed = (n: number) => (n > 0 ? '+' : '') + n;
/** Contraband is what police take off you, so it is marked wherever goods are shown. */
const risk = (sim: Sim, k: Item | null): Tone | undefined => (k && contraband(sim, k) ? 'bad' : undefined);
const banned = (sim: Sim, k: Item | null) => (risk(sim, k) ? ' (contraband)' : '');
const lower = (k: Item) => ITEMS[k].name.toLowerCase();
const list = (o: Partial<Record<Item, number>>) => (Object.keys(o) as Item[]).map(k => `${o[k]} ${lower(k)}`).join(' and ');
import { crewThere, crowdNote, workRows } from './posts';
import { shiftRows } from './schedule';
import { aboutText, crewUsed } from '../sim/schedule';
import { doing, jobLabel } from '../game/posts';

export class Screens {
  private hubState: HubState = freshHub(); private tab = 'Map'; private topic = 'Keys';
  constructor(private g: Game, private panel: Panel, private map: CityMap, private actions: { restart(): void; saveName(): string | null; saveNow(): { ok: boolean; text: string }; saveCopy(): { ok: boolean; text: string }; renameSave(name: string): { ok: boolean; text: string }; storageKind(): 'disk' | 'browser'; setLines(n: number): void; lines(): number; mute(): boolean; shadows(): boolean; setShadows(on: boolean): void; simpleWater(): boolean; setSimpleWater(on: boolean): void; chatter(): boolean; setChatter(on: boolean): void; newMenus(): boolean; setNewMenus(on: boolean): void }) { panel.stacking = () => actions.newMenus(); }
  private at() { const p = this.g.player; return { x: p.x - Math.sin(p.yaw) * 0.8, y: p.y + 1, z: p.z - Math.cos(p.yaw) * 0.8 }; }

  talk(a: Actor) {
    // They turn to you, however the talk came about.
    a.greet = Math.max(a.greet, 2.5);
    const { sim } = this.g, say = (make: () => View, open = true) => this.panel.converse(make, talkWith(this.g, a, open));
    for (const f of SCREENS) if (f.meet?.(this.g, a, this.panel)) return say(() => f.meet!(this.g, a, this.panel)!);
    if (a.role === 'agent') return say(() => agentView(this.g));
    if (a.kind === 'cop') return say(() => this.cop());
    if (a.kept === 'meet') return this.panel.converse(() => ({ title: 'The bosses\' meeting', tone: 'bad', sub: `You have ${money(this.g.sim.state.dirty)} cash`, rows: tableRows(this.g, () => openFire(this.g), () => this.panel.close(), (...l) => this.panel.hear(...l)) }), tableTalk(this.g, a));
    if (a.kind === 'goon') return say(() => rivalView(this.g, a));
    // Your own bar staff, wherever the guests leave no way through to the bar.
    if (a.role === 'staff' && !a.person && a.place !== undefined && clubLots(sim).includes(a.place)) return openClub(this.g, this.panel, a.place);
    const p = a.person; if (!p) return this.panel.open(() => ({ title: 'Stranger', rows: [{ p: a.role === 'gambler' || a.role === 'dealer' ? "They don't look up from the game." : a.nest && (a.role === 'guest' || a.role === 'dancer') ? 'They are busy having a good time.' : 'They keep walking.' }] }));
    meet(sim, p);
    const wait = sim.state.x.visits.waiting[p.id]; if (wait) wait.seen = true;
    if (a.kind === 'clerk') { const b = sim.bizAt(a.lot)!; return say(() => (sim.kind(b) === 'bank' ? this.bank() : this.shop(b, p)), false); }
    say(() => (p.crew ? this.crewCard(p) : this.street(p, a)), false);
  }
  private known(p: Person): Row[] {
    const { sim } = this.g, rows: Row[] = SCREENS.flatMap(f => f.about?.(this.g, p) ?? []);
    if (p.memory.length) rows.push({ h: 'What they remember', tone: 'you' }, ...p.memory.slice(0, 4).map(m => ({ mem: [signed(m.delta), memoryText(sim, p, m)] as [string, string] })));
    const ties = p.links.slice(0, 6).map(l => { const q = sim.state.people[l.id]; return `${sim.name(q)}${q.job === 'owner' ? ` (${workplace(sim, q)})` : ''}: ${q.family === p.family ? 'family' : l.good ? 'friend' : 'bad blood'}`; });
    if (ties.length) rows.push({ h: 'Who they know', tone: 'you' }, ...ties.map(t => ({ p: t })));
    return rows;
  }
  private favorRows(p: Person, district: number): Row[] { return favorRows(this.g, this.panel, p, district); }
  private jobRows(p: Person, lot: number): Row[] { return jobRows(this.g, this.panel, p, lot); }
  /** Marks where somebody works. */
  private find(p: Person) { const q = doorstep(this.g.sim, p); this.g.waypoint = { x: q.x, z: q.z, label: workplace(this.g.sim, p) }; }
  mark(lot: number) { this.g.waypoint = { ...lotPoint(this.g.city.lots[lotOf(lot)], 0), label: this.g.sim.directions(lot) }; }

  private shop(b: Biz, p: Person): View {
    const { sim } = this.g, s = sim.state, k = sim.kind(b), spec = BIZ[k], rows: Row[] = [], mine = b.faction === 0, gang = b.faction > 0, d = sim.district(b.lot);
    rows.push({ h: 'Talk' }, { label: 'Catch up', note: 'Trust +2', off: p.chatDay === s.day, run: () => sim.chat(p) }, ...(gang ? [] : this.jobRows(p, b.lot)));
    if (spec.sells.length) rows.push({ h: 'Buy supplies', tone: 'goal' }, ...spec.sells.map(i => {
      const spare = sim.spare(b, i), own = sim.uses(b).includes(i), n = Math.min(ITEMS[i].crate, spare), each = sim.shelfPrice(b, i), make = makerOf(sim.city, i);
      return { icon: i, label: n ? `Crate of ${n} ${lower(i)}` : `${ITEMS[i].name}: ${own ? 'none to spare' : 'sold out'}`, note: `${make ? `${make.name} · ` : ''}${money(each)} each · ${spare} ${own ? 'to spare' : 'in stock'}`, off: n < 1, run: () => sim.buyGoods(b, i, n, this.at()) };
    }));
    if (SCANNER.at.includes(k) && !gang) rows.push({ h: 'Tools', tone: 'goal' }, { icon: 'pager', label: hasScanner(sim) ? 'Fob scanner: owned' : 'Fob scanner', note: `${money(SCANNER.price)} · Copies the code of a key fob, for the cars that lock by one`, off: hasScanner(sim), run: () => buyScanner(sim) });
    const shovelRow: Row = { icon: 'shovel', label: hasWeapon(sim, 'shovel') ? 'Shovel: owned' : 'Shovel', note: `${money(WEAPONS.shovel.price)} · ${WEAPONS.shovel.note}`, off: hasWeapon(sim, 'shovel'), run: () => { const r = buyWeapon(sim, 'shovel'); if (r.ok) this.g.weapon = slotOf('shovel'); return r; } };
    if (k === 'garden') rows.push({ h: 'Tools', tone: 'goal' }, { icon: 'cutters', label: hasWeapon(sim, 'cutters') ? 'Bolt cutters: owned' : 'Bolt cutters', note: `${money(WEAPONS.cutters.price)} · ${WEAPONS.cutters.note}`, off: hasWeapon(sim, 'cutters'), run: () => { const r = buyWeapon(sim, 'cutters'); if (r.ok) this.g.weapon = slotOf('cutters'); return r; } }, shovelRow, ...dollyRows(this.g, k));
    else if (k === 'corner') rows.push({ h: 'Tools', tone: 'goal' }, shovelRow, ...dollyRows(this.g, k));
    else { const tools = dollyRows(this.g, k); if (tools.length) rows.push({ h: 'Tools', tone: 'goal' }, ...tools); }
    if (k === 'pawn' && (p.rel >= 5 || mine)) rows.push({ h: 'Under the counter', tone: 'bad' }, ...this.weapons(), ...this.shadyGear(b, p.rel, mine));
    const sale = (i: Item, trusted: boolean): Row => {
      const have = sim.carrying(i), want = b.demand[i] ?? 0;
      return { icon: i, label: `${tagged(i, ITEMS[i].name)}${have && want ? ` × ${Math.min(have, want)}` : ''}`, note: `${money(sim.price(b, i))} each · wants ${want}`, off: !trusted || !have || !want, run: () => { const had = sim.state.dirty, r = sim.sell(b, i); if (r.ok) paid(this.g, sim.state.dirty - had); return r; } };
    };
    // Supplies are only listed while they are short of them.
    const short = sim.uses(b).filter(i => (b.demand[i] ?? 0) > 0);
    if (!gang && !mine && isStraight(sim, b)) rows.push({ h: 'Sell', tone: 'cash' }, { p: straightLine(sim, b) }, ...short.map(i => sale(i, sim.canSupply(b))));
    else if (!gang) {
      const trusted = sim.canDeal(b);
      rows.push({ h: trusted ? 'Sell' : 'They might buy, once they trust you', tone: 'cash' }, ...[...Object.keys(spec.buys) as Item[], ...short].map(i => sale(i, trusted)));
      if (trusted) rows.push({ row: (Object.keys(TIERS) as Tier[]).map(t => ({ label: TIERS[t].label, on: sim.tierOf(b) === t, note: `trust ${signed(TIERS[t].rel)}`, run: () => sim.setTier(b, t) })) });
    }
    if (k === 'garage' || k === 'chop') {
      const lift = sim.freeLift(b), c = this.g.lastCar, q = lotPoint(this.g.city.lots[lotOf(b.lot)], 0), near = !!c && !c.bought && !this.g.driving && Math.hypot(c.x - q.x, c.z - q.z) < 18, wanted = this.g.wanted;
      const car = { damage: c?.damage ?? 0, harm: c?.harm, seen: !!c?.seen, wanted, heat: c?.hot ? hotStage(sim, c.hot, !!c.seen) : 0, tracker: c?.mark?.tracker, bike: !!c && SPECS[c.kind].bike }, worth = carWorth(car), pay = CHOP_PAY.map(n => Math.round(n * worth * (k === 'chop' ? CHOP_SHOP_BONUS : 1)));
      const mid = ((CHOP_PAY[0] + CHOP_PAY[1]) / 2) * (k === 'chop' ? CHOP_SHOP_BONUS : 1), burning = !!c?.harm.fire;
      if (!mine && isStraight(sim, b)) rows.push({ p: 'They only fix cars with papers.' });
      else rows.push(...(near && !lift ? checkOver(car, mid) : []), { label: lift ? 'Put the car outside on the lift' : 'Sell them the car outside', note: wanted ? 'Not while the police are after you' : !lift && !mine && k === 'garage' && car.heat >= 2 ? 'Too hot for a garage' : !lift && !sim.takesCars(b) ? `A stolen car takes ${CAR_TRUST} trust here` : near && burning ? 'It is on fire' : near ? lift ? 'Strip it for parts' : `${money(pay[0])} to ${money(pay[1])}` : 'Park one out front', off: !near || burning || !!wanted || !(lift || sim.takesCars(b)) || (!lift && !mine && k === 'garage' && car.heat >= 2), run: () => { const r = sim.chopCar(b, car); if (r.ok && c) { this.g.traffic.cars.splice(this.g.traffic.cars.indexOf(c), 1); this.g.lastCar = null; s.trunk = []; } return r; } });
    }
    if (!gang) rows.push(...this.favorRows(p, d));
    rows.push({ h: 'Business', tone: 'bank' });
    if (mine) rows.push(...this.manage(b));
    else if (gang) {
      const g = b.faction as Gang, guarded = this.g.crowd.list.some(a => a.kind === 'goon' && a.home === b.lot && a.mode !== 'down');
      rows.push({ p: `Runs for the ${sim.factionName(g)}.` }, { label: 'You work for me now', tone: 'bad', note: guarded ? 'Deal with the guards first' : 'Take the front', off: guarded, run: () => { const r = sim.takeOver(b); if (r.ok) { p.rel = Math.max(p.rel, 0); this.g.commit(6); } return r; } }, ...gangRows(this.g, g));
    } else {
      rows.push({ label: 'Make this place my front', note: `${sim.trustFor('front', p)} trust, a favor, ${sim.frontCost(b) ? `${money(sim.frontCost(b))} cash` : 'no cash, because they pay you already'}`, run: () => sim.makeFront(b) }, { label: 'Buy the business', note: `${sim.trustFor('sellup', sim.state.people[b.owner])} trust, ${money(sim.buyValue(b))} in the bank`, run: () => sim.buyOut(b) });
      if (b.till < 150) rows.push({ label: 'Lend them $300 to stay open', note: 'They are struggling', run: () => sim.lend(b) });
      rows.push({ label: 'Empty the register', tone: 'bad', note: 'Threaten them', run: () => { const r = sim.threaten(p); this.g.commit(10); return r; } });
    }
    for (const f of SCREENS) rows.push(...(f.shop?.(this.g, b, p, this.panel) ?? []));
    rows.push(...this.known(p));
    return { title: sim.name(p), tone: b.faction < 0 ? 'goal' : sideTone(b.faction), sub: `${sim.lotName(b.lot)} · ${sim.trustWord(p.rel)} (${signed(p.rel)}) · You have ${money(s.dirty)} cash`, rows };
  }
  private manage(b: Biz): Row[] {
    const { sim } = this.g, rows: Row[] = [];
    if (b.status === 'front') return [{ p: 'Your front. It holds this corner, pays you, and keeps the envelopes from shops nearby. Buy it outright to launder cash and furnish the room.' }, { label: 'Buy the business', note: `${sim.trustFor('sellup', sim.state.people[b.owner])} trust, ${money(sim.buyValue(b))} in the bank`, run: () => sim.buyOut(b) }];
    rows.push({ p: `Laundering ${money(b.wash)}. Room for ${money(sim.washRoom(b))} more, cleared at ${money(BIZ[sim.kind(b)].launder * bookPace(sim, b.lot))} a day less ${Math.round(LAUNDER_CUT * 100)}%.` });
    const have = washable(sim, b); rows.push({ p: keptAt(sim, b.lot) >= 1 ? `${money(keptAt(sim, b.lot))} in cash is kept here. It goes through first, then what you carry.` : 'Cash has to be here to be laundered: in your pockets, or carried in as a crate.' });
    rows.push({ row: [200, 1000, 1e9].map(n => ({ label: n > 1e6 ? 'Launder all it can' : `Launder ${money(n)}`, main: n > 1e6, off: have < 1 || sim.washRoom(b) < 1, run: () => sim.launder(b, n) })) });
    return rows;
  }
  private weapons(): Action[] {
    const { sim } = this.g, w = sim.state.weapons;
    return [...WEAPON_KEYS.filter(k => WEAPONS[k].price).map(k => ({ icon: k, label: hasWeapon(sim, k) ? `${WEAPONS[k].name}: owned` : WEAPONS[k].name, note: `${money(WEAPONS[k].price)} · ${WEAPONS[k].note}`, off: hasWeapon(sim, k), run: () => { const r = buyWeapon(sim, k); if (r.ok) this.g.weapon = slotOf(k); return r; } })),
      { label: 'Box of 24 rounds', note: `$60 · you have ${w.ammo}`, off: !weaponsOwned(sim, 'gun').length, run: () => { if (sim.state.dirty < 60) return { ok: false, text: 'You need $60.' }; sim.state.dirty -= 60; w.ammo += 24; return { ok: true, text: 'Loaded.' }; } }];
  }
  /** Tactical masks & bulletproof vests sold only under the counter at trusted pawn shops. */
  private shadyGear(b: Biz, rel: number, mine: boolean): Action[] {
    const { sim } = this.g, cash = sim.state.dirty;
    return PIECE_KEYS.filter(id => piece(id).shadyTrust !== undefined).map((id): Action => {
      const p = piece(id), locked = !mine && rel < p.shadyTrust!, owned = owns(sim, id);
      return {
        icon: p.slot,
        label: owned ? `${p.name}: owned` : p.name,
        note: owned ? `${p.perk}. Equip on your phone under Me` : locked ? `${money(p.cost)} · needs ${p.shadyTrust} trust · ${p.perk}` : `${money(p.cost)} · ${p.perk}`,
        off: owned || locked || cash < p.cost,
        run: () => buyPiece(sim, b, id),
      };
    });
  }
  /** A cash machine in the street, up close, see atm.ts. The same account and the same limit as the counter. */
  atm() { this.panel.open(atmView(this.g.sim, this.panel)); }
  private bank(): View {
    const s = this.g.sim.state;
    return { title: 'City Savings Bank', tone: 'bank', sub: `${money(s.bank)} in your account`, rows: [...this.account(), ...SCREENS.flatMap(f => f.bank?.(this.g, this.panel) ?? [])] };
  }
  /** Paying in and taking out, at the counter or at the cash machine outside. */
  private account(): Row[] {
    const { sim } = this.g, s = sim.state, left = Math.max(0, sim.depositCap() - s.deposited);
    return [{ p: `They will take ${money(left)} more today without asking where it came from. Property is paid for from here.` },
      { row: [100, 500, 1e9].map(n => ({ label: n > 1e6 ? 'Deposit the limit' : `Deposit ${money(n)}`, main: n > 1e6, off: left < 1 || s.dirty < 1, run: () => sim.deposit(n) })) },
      { row: [100, 1000].map(n => ({ label: `Withdraw ${money(n)}`, off: s.bank < 1, run: () => sim.withdraw(n) })) }];
  }
  private street(p: Person, a: Actor): View {
    const { sim } = this.g, d = this.g.corner().district;
    const WARE = { weed: 'weed', shake: 'loose dry weed', drybags: 'bagged dry weed', baggies: 'bagged weed', jars: 'cured jars', edibles: 'edibles', chip: 'Brick chips' } as const;
    const offer = (k: keyof typeof WARE): Action => {
      // Listed so that the player learns why, not offered.
      if (k === 'shake') return { icon: k, label: 'Loose dry weed', note: `Nobody takes it loose. Bag it at a bagging table · You have ${sim.carrying(k)}`, off: true, run: () => {} };
      const risk = saleRisk(this.g, a, k), word = { none: 'No risk', low: 'Low risk', high: 'Risky', seen: 'Bad idea' }[risk.level], turf = poachRisk(this.g, a, p), bad = risk.level === 'high' || risk.level === 'seen' || !!turf?.bad;
      return { icon: k, label: `Offer them some ${WARE[k]}`, note: `${isWeed(k) ? `${showOf(k)}${k === 'weed' ? ', rarely bought' : k === 'drybags' ? ', cheap' : ''} · ` : ''}You have ${sim.carrying(k)} · ${word}: ${risk.why}${turf ? ` · ${turf.why}` : ''}`, off: !sim.carrying(k), tone: bad ? 'bad' : undefined, alert: bad, run: () => { const now = saleRisk(this.g, a, k), theirs = poachRisk(this.g, a, p), had = sim.state.dirty, r = sim.sellStreet(p, k); if (r.ok) { const made = sim.state.dirty - had; handOver(this.g, p, made); sold(this.g, now); poached(this.g, p, k, made, theirs); } return r; } };
    };
    return { title: sim.name(p), sub: `${sim.trustWord(p.rel)} (${signed(p.rel)})`, rows: [
      { label: 'Stop and talk', note: 'Trust +2', off: Math.abs(p.chatDay) === sim.state.day, run: () => sim.chat(p) },
      ...(Object.keys(WARE) as (keyof typeof WARE)[]).filter(k => k === 'baggies' || sim.carrying(k)).map(offer),
      { label: 'Slip them $50', note: 'Trust +5', run: () => sim.gift(p) },
      ...(p.job === 'street' ? [{ label: 'Come work for me', note: `${sim.trustFor('hire', p)} trust, $100 now, ${money(sim.wage(p))} a day. As a guard: ${gradeWord(gradeOf(sim, p, 'guard'))}, ${money(wageAs(sim, p, 'guard'))}`, run: () => sim.recruit(p) }] : []),
      ...SCREENS.flatMap(f => f.talk?.(this.g, p, a) ?? []), ...this.favorRows(p, d), ...this.known(p)] };
  }
  private cop(): View {
    const { sim } = this.g, d = this.g.corner().district, n = this.g.city.districts[d].name, until = sim.state.bribedUntil[d] - sim.now();
    return { title: 'Officer', tone: 'bad', sub: `${n} precinct`, rows: [{ p: `Heat in ${n} is ${Math.round(sim.state.heat[d])} out of 100.` }, { label: 'Make a contribution', note: until > 0 ? `Paid up for ${Math.ceil(until)}h` : `${money(sim.bribeCost())} · three days`, off: until > 0, run: () => sim.bribe(d) }, askForSergeant(this.g, d)] };
  }
  private crewCard(p: Person): View {
    const { sim } = this.g, places = sim.owned(), role = (r: Role, label: string) => ({ label, on: p.crew === r, run: () => { sim.assign(p, r, p.post < 0 ? this.g.city.home : p.post); return `${p.first} is on it.${crowdNote(sim, p.post)}`; } });
    const jobs: Record<Role, string> = { hacker: `Cyber security. Watches the computers where they are posted, which makes hackers ${Math.round((1 - HACK.hacker.cut) * 100)}% less likely to get in. A second one helps again, a third adds nothing.`, idle: 'Day off. Away from your places, so nobody is watching them come and go.', guard: 'Stands outside and helps beat back raids.', runner: 'Takes stock from the racks and sells it to people who trust you, every hour. Posted at a front, goes round your places picking up envelopes instead.', operator: 'Runs their machines from the racks and buys supplies that run out.', manager: `Runs a club or the gambling tables, looks after the money and sends you the rest. ${KNACKS[knackOf(p)].label}: ${KNACKS[knackOf(p)].note.toLowerCase()}.` };
    return { title: sim.name(p), tone: 'you', sub: `${title(sim, p)} · ${money(sim.wage(p))} a day`, rows: [...troubleRows(this.g, p), { h: 'Work' }, { row: [role('guard', 'Guard'), role('runner', 'Runner'), role('operator', 'Operator'), role('manager', 'Manager'), role('hacker', 'Cyber'), role('idle', 'Off')] }, { p: jobs[p.crew ?? 'idle'] }, ...shiftRows(sim, p), ...(doing(this.g, p) ? [{ p: `Right now: ${doing(this.g, p).toLowerCase()}.` }] : []), ...workRows(this.g, p), { h: 'Posted at' },
      ...places.map(b => ({ label: sim.lotName(b.lot), on: p.post === b.lot, note: `${b.status === 'front' ? 'front' : `${sim.furnIn(b.lot).length} pieces of furniture`} · ${crewThere(sim, b)}`, run: () => { sim.assign(p, p.crew ?? 'idle', b.lot); return `Moved.${crowdNote(sim, b.lot)}`; } })), ...SCREENS.flatMap(f => f.crew?.(this.g, p, this.panel) ?? []), { h: '' }, ...accuseRows(this.g, p), { label: 'Let them go', tone: 'bad', run: () => { sim.dismiss(p); this.panel.close(); this.g.hooks.toast(`${p.first}: “${p.rel >= 8 ? 'After everything? Okay. Take care of yourself.' : 'Fine. Don’t call me when you’re short-handed.'}”`, 'info'); } }, ...this.known(p)] };
  }
  rack(f: Furn) {
    if (f.kind === 'corkboard') return openBoard(this.g, this.panel);
    if (f.kind === 'workbench') return openBench(this.g, this.panel, f.lot);
    if (FURN[f.kind].club) return openClub(this.g, this.panel, f.lot);
    if (FURN[f.kind].hang) return openSpot(this.g, this.panel, f.lot, FURN[f.kind].hang!.at);
    if (f.kind === 'housebar' && isGallery(this.g.sim, f.lot) && !tablesIn(this.g.sim, f.lot).length) return openGallery(this.g, this.panel, f.lot);
    if (FURN[f.kind].game || f.kind === 'housebar') return openHouse(this.g, this.panel, f.lot);
    if (f.kind === 'safe') return this.panel.open(() => ({ title: 'Safe', tone: 'bank', sub: this.g.sim.lotName(f.lot), rows: safeRows(this.g, f.lot, () => this.at()) }));
    this.panel.open(rackView(this.g, this.panel, f.lot, () => this.at()));
  }
  door(d: Door) {
    const { sim } = this.g, k = d.lock!, pick = { label: 'Pick the lock', tone: 'bad' as const, note: picksOf(sim) ? `${lockGrade(this.g, d).name} · ${picksLeft(sim)}` : noPicks(otherWay(this.g, d)), off: !picksOf(sim), run: () => { this.panel.close(); pickLock(this.g, d); } }, warn = { p: 'Watch for witnesses. Police who see you at a lock will come over.' };
    const pry: Row[] = canPry(this.g, d) && hasWeapon(sim, 'crowbar') ? [{ label: 'Force open with crowbar', tone: 'bad' as const, note: 'Loud — high risk of alerting nearby police and witnesses', run: () => { this.panel.close(); pryDoor(this.g, d); } }] : [];
    if (k.kind === 'unit' && isStorage(sim, k.place)) { this.panel.open(() => storageDoor(this.g, d, () => this.panel.close())); return; }
    if (k.kind !== 'unit' || k.place === fieldOffice(sim)) {
      const know = sim.state.x.heist.cased, b = k.kind === 'shop' ? sim.bizAt(k.place)! : null, shut = b && sim.kind(b) === 'bank' ? 'Closed. The bank opens at 7 AM' : b && b.status !== 'shut' ? `Closed. Open ${hoursText(sim.kind(b))}` : vacant(this.g.city.lots[k.place % 1000], k.place) ? 'Nobody has moved in yet' : 'Out of business';
      const guard = b && b.status !== 'shut' && sim.kind(b) !== 'bank' ? [{ p: `Through the glass: ${securityText(securityOf(this.g.city, k.place))}.` }] : [];
      this.panel.open(() => ({ title: lockName(this.g, d), sub: k.kind === 'shop' ? shut : k.kind === 'unit' ? 'Locked' : `Locked · ${sim.lotName(k.place)}`, rows: [...(k.kind === 'shop' && sim.kind(sim.bizAt(k.place)!) === 'bank' && sim.bizAt(k.place)!.closedUntil <= sim.now() ? [{ h: 'Cash machine', tone: 'bank' as const }, ...this.account(), { h: 'The door' }] : []), ...guard, pick, ...pry, ...(k.kind === 'vault' && !know.includes('vault') ? [{ label: 'Take a good look at it', note: 'Learn how the door and the boxes are built', run: () => learn(sim, 'vault') }] : []), warn] })); return;
    }
    const u = unitOf(this.g.city, k.place)!, spec = specOf(u), firm = tenantOf(this.g.city, k.place);
    if (chained(sim, k.place)) { this.panel.open(() => ({ title: customName(sim, k.place) ?? `${spec.label} ${u.name}`, sub: `Chained. ${troubleOf(sim, k.place)}`, rows: [{ p: `In ${hoursLeft(sim, accountOf(sim, k.place)!)} hours it is emptied, and whatever is still inside is gone.` }, { label: 'Cut the chain', tone: 'bad', main: true, note: cuttersOut(sim, this.g.weapon) ? 'Police who see you will come over' : hasWeapon(sim, 'cutters') ? 'Close this and press 2 until your bolt cutters are in your hand' : 'You need bolt cutters. Garden supply stores sell them', off: !cuttersOut(sim, this.g.weapon), run: () => { this.panel.close(); cutChain(this.g, d); } }] })); return; }
    if (firm) { this.panel.open(() => ({ title: firm.name, sub: `${spec.label} ${u.name} · Locked. Open 9 AM to 5 PM`, rows: [pick, ...pry, warn] })); return; }
    // Nothing in the player's own building is let or sold to them a second time.
    if (inBuilding(sim, k.place)) { this.panel.open(() => ({ title: `${spec.label} ${u.name}`, sub: flatAt(sim, k.place) ? 'Your tenant lives here · Locked' : 'Your building · Somebody else has this one', rows: [...(flatAt(sim, k.place) ? [] : [{ p: 'It is yours once they are gone.' }]), pick, ...pry, warn] })); return; }
    const rent = () => rentOf(sim, k.place);
    this.panel.open(() => ({ title: `${spec.label} ${u.name}`, sub: `Locked · ${sim.space(k.place)} m²`, rows: [
      pick, ...pry,
      { label: 'Rent it', main: true, note: `${money(rent().deposit)} deposit, then ${money(rent().rent)} a day from the bank, ${supplyOf(sim, k.place)} kW of power. ${LEASE.grace} days to pay late rent before you are evicted`, off: sim.state.bank < rent().deposit, run: () => this.g.rentUnit(d) },
      { label: 'Buy it', note: `${money(sim.unitCost(k.place))} in the bank, ${money(spec.upkeep)} a day, ${supplyOf(sim, k.place)} kW of power`, off: sim.state.bank < sim.unitCost(k.place), run: () => this.g.buyUnit(d) }, warn] }));
  }
  lift(lot: number) {
    this.panel.open(() => {
      const stops = this.g.stops(lot), shut = stops.some(s => s.shut), sim = this.g.sim;
      return { title: 'Lift', sub: shut ? `${addressOf(this.g.city, lot).text}. Some floors need this building's fob. The caretaker sells one, or there is a spare in their key cabinet downstairs` : addressOf(this.g.city, lot).text,
        rows: [...(shut ? [{ label: `Buy a fob from the caretaker · ${money(fobPrice(sim, lot))}`, note: 'Cash', off: sim.state.dirty < fobPrice(sim, lot), run: () => buyFob(sim, lot) }] : []),
          ...stops.map(s => ({ label: s.label, note: s.shut ? `Fob only${s.note ? ` · ${s.note}` : ''}` : s.note, off: s.shut, run: () => { this.panel.close(); this.g.ride(lot, s.n); } }))] };
    });
  }
  trunk() {
    const { sim } = this.g;
    this.panel.open(() => {
      const stowed = trunkWeapons(sim);
      const used = sim.state.trunk.length + stowed.length;
      const carried = [...weaponsOwned(sim, 'gun'), ...weaponsOwned(sim, 'melee')];
      return {
        title: 'Trunk',
        sub: 'Carry a crate to the car to load it, or stow bulky weapons in an open slot',
        rows: [
          { h: 'Trunk', n: `${used} / 8` },
          ...(grade(this.g.lastCar?.tune, 'stash') ? [{ tip: `The hidden compartment keeps ${TUNE.hidden[grade(this.g.lastCar?.tune, 'stash')]} crates from the police, the most illegal first.` } as Row] : []),
          { slots: [
            ...sim.state.trunk.map((c, i) => ({ icon: (c.item ?? 'boxed') as 'boxed' | Item, tone: risk(sim, c.item), n: c.furn ? undefined : c.n, label: `${c.item ? tagged(c.item, sim.heldName(c)) : sim.heldName(c)}${banned(sim, c.item)}. Click to take it out.`, run: () => sim.fromTrunk(i) })),
            ...stowed.map((k, i) => ({ icon: k, tone: isLongGun(k) ? 'bad' as const : undefined, label: `${WEAPONS[k].name}. Click to take it out.`, run: () => takeWeaponFromTrunk(sim, i) })),
          ], room: 8 },
          ...carried.map(k => ({ icon: k, label: `Stow ${WEAPONS[k].name}`, off: used >= 8, note: used >= 8 ? 'Trunk is full' : isLongGun(k) ? 'Long gun — visible on foot even when holstered' : 'Keep it in the trunk', run: () => { const r = stashWeaponInTrunk(sim, k); if (r.ok && this.g.weapon > 0 && !inSlot(sim, this.g.weapon)) this.g.weapon = 0; return r; } })),
        ],
      };
    });
  }
  tv() { this.panel.open(() => ({ title: 'Channel 9 News', sub: `Day ${this.g.sim.state.day}`, rows: this.news() })); }
  private news(): Row[] { const n = this.g.sim.state.news; return n.length ? n.map(t => ({ p: t })) : [{ p: 'A quiet day. It will not last.' }]; }

  /** Which side of the News page is up on the classic phone. */
  private noticed = false;
  /** The headlines, and behind their own button the messages that popped up. */
  private messages(): Row[] {
    const s = this.g.sim.state, list = s.notices ?? []; if (!list.length) return this.news();
    const fresh = unread(s), seg: Row = { seg: [{ label: 'Headlines', on: !this.noticed, run: () => { this.noticed = false; } }, { label: `Notifications${fresh ? ` (${fresh} new)` : ''}`, on: this.noticed, run: () => { this.noticed = true; this.older = false; } }] };
    if (!this.noticed) return [seg, ...this.news()];
    const rows: Row[] = list.slice(0, this.older ? list.length : NOTICES.show).map(q => ({ label: q.text, note: `${q.read ? '' : 'New · '}${when(q)}${q.n > 1 ? ` · ×${q.n}` : ''}`, tone: toneOf(q), run: () => {} }));
    markRead(s);
    return [seg, ...rows, ...(list.length > NOTICES.show ? [{ label: this.older ? 'Show recent only' : `Show older (${list.length - NOTICES.show})`, run: () => { this.older = !this.older; } }] : [])];
  }
  private older = false;
  /** The pages of the phone the player has earned, and their colours. */
  private pages() {
    const { sim } = this.g, pages: Record<string, () => Row[]> = { Map: () => this.mapPage(), Bag: () => this.bag(), Empire: () => this.empire(), Online: () => this.online(), People: () => this.people(), News: () => this.messages(), Help: () => this.help() };
    const tones: Record<string, Tone> = { Map: 'goal', Bag: 'bank', Empire: 'cash', Online: 'net', People: 'you', News: 'bad', Help: 'plain' };
    for (const { tab: t } of SCREENS) if (t && (t.show?.(this.g) ?? true)) { pages[t.name] = () => t.rows(this.g, this.panel); tones[t.name] = t.tone; }
    // Things can be earned while the game is paused in a panel, so look again before drawing the tabs.
    unlock(sim);
    const closed = Object.keys(pages).filter(n => !isOpen(sim, n));
    for (const n of closed) delete pages[n];
    const rows = (n: string): Row[] => [...pages[n](), ...SCREENS.flatMap(f => f.page?.[n as Page]?.(this.g, this.panel) ?? [])];
    return { names: Object.keys(pages), tones, closed, rows };
  }
  /** Whether the phone is open on its map. */
  get onMap() { return this.panel.view === this.shown && (this.actions.newMenus() ? this.hubState.section === 'Map' : this.tab === 'Map'); }
  private shown: (() => View) | null = null;
  private swapMenus() { this.actions.setNewMenus(!this.actions.newMenus()); this.phone(); }
  phone(tab?: string) {
    if (tab) { this.tab = tab; aim(this.hubState, tab); }
    const make = () => (this.actions.newMenus() ? this.newPhone() : this.classicPhone());
    this.shown = make; this.panel.root(make);
    if (tab === 'Help' && this.actions.newMenus()) this.settings('Keys');
  }
  private newPhone(): View {
    return hubView(this.g, this.panel, this.hubState, {
      pages: () => this.pages(), crewCard: p => this.crewCard(p), computer: f => this.computer(f), mark: lot => this.mark(lot), mapEl: () => { this.mapPage(); return this.bigMap!.el; },
      swap: { label: '⚙ Settings & Quit', run: () => this.settings() },
    });
  }
  /** Help, the settings and the way out, over the phone. */
  private settings(topic = 'Settings') {
    this.topic = topic;
    this.panel.open(() => ({ title: 'Settings & Quit', tone: 'plain', single: true, rows: this.pages().rows('Help') }));
  }
  private classicPhone(): View {
    const s = this.g.sim.state, p = this.pages();
    if (!p.names.includes(this.tab)) this.tab = 'Map';
    const locked = p.closed.length ? [{ name: `+${p.closed.length} locked`, tone: 'plain' as const, on: false, go: () => { this.tab = 'Help'; this.topic = 'Unlocks'; } }] : [];
    let rows: Row[], broken = false;
    try { rows = p.rows(this.tab); } catch (e) { console.error(e); broken = true; rows = [{ p: BROKEN }]; }
    return { title: 'Phone', skin: this.tab === 'Map' && !broken ? 'chart' as const : undefined, single: this.tab === 'Help', leave: { label: 'Save and go to title', run: () => this.actions.restart() }, tone: p.tones[this.tab], sub: `Day ${s.day} · ${money(s.dirty)} cash · ${money(s.bank)} banked`, tabs: p.names.map(n => ({ name: n, tone: p.tones[n], on: n === this.tab, go: () => { this.tab = n; } })).concat(locked), rows };
  }
  private bigMap: BigMap | null = null;
  /** The Map page fills the screen. */
  private mapPage(): Row[] { this.bigMap ??= new BigMap(this.g, this.map); this.bigMap.refresh(); return [{ el: this.bigMap.el }]; }
  /** What you have on you. */
  private bag(): Row[] {
    const worn = (k: Item) => PIECE_KEYS.find(id => piece(id).item === k);
    const { sim } = this.g, s = sim.state, w = s.weapons, held = ITEM_KEYS.filter(k => s.bag[k] > 0);
    return [...bagCashRows(this.g), { h: 'Pockets', n: `${sim.pocketUsed()} / ${POCKET}` },
      { slots: held.map(k => ({ icon: k, tone: risk(sim, k), n: s.bag[k], label: k === 'snacks' ? `Snacks, ${s.bag[k]}. Click to eat one.` : k === 'tarp' ? `Crate cover, ${s.bag[k]}. Click to drape over a carried crate.` : `${tagged(k, ITEMS[k].name)}${banned(sim, k)}, ${s.bag[k]}${worn(k) ? '. Click to put it on.' : ''}`, run: k === 'snacks' ? () => chew(this.g, sim.eat()) : k === 'tarp' ? () => sim.coverCarried() : worn(k) ? () => wear(sim, worn(k)!) : undefined })), room: 12 },
      ...takeoutRows(this.g), ...lootRows(this.g), { h: 'Weapons', tone: 'bad' }, { slots: [{ icon: 'fist', key: '1', label: 'Fists', on: this.g.weapon === 0, run: () => { this.g.weapon = 0; } }, ...[...weaponsOwned(sim, 'melee'), ...weaponsOwned(sim, 'gun')].map(k => { const n = slotOf(k); return { icon: k, key: String(n + 1), n: n === 2 ? w.ammo : undefined, label: `${WEAPONS[k].name}. ${WEAPONS[k].note}.${n === 2 ? ` ${w.ammo} rounds for all your guns.` : ''}`, on: this.g.weapon === n && inSlot(sim, n) === k, run: () => { choose(sim, k); this.g.weapon = n; } }; })], room: 6 },
      ...(s.x.unlocks.all || s.hand ? [{ h: 'In your hands', tone: 'plain' } as Row, { p: s.hand ? (s.hand.item ? tagged(s.hand.item, sim.heldName(s.hand)) : sim.heldName(s.hand)) : 'Nothing. Crates and furniture are carried here.' }] : []),
      ...(s.x.unlocks.all || s.trunk.length || trunkWeapons(sim).length ? [{ h: 'Trunk', n: `${s.trunk.length + trunkWeapons(sim).length} / 8` } as Row, { slots: [...s.trunk.map(c => ({ icon: (c.item ?? 'boxed') as 'boxed' | Item, tone: risk(sim, c.item), n: c.furn ? undefined : c.n, label: (c.item ? tagged(c.item, sim.heldName(c)) : sim.heldName(c)) + banned(sim, c.item) })), ...trunkWeapons(sim).map(k => ({ icon: k, tone: isLongGun(k) ? 'bad' as const : undefined, label: WEAPONS[k].name }))], room: 8 } as Row] : [])];
  }
  /** A quick view of the online account. The same pages are on every computer's desktop. */
  private online(): Row[] {
    const { sim } = this.g, last = sim.state.x.hacking.log[0];
    return [...warningRows(this.g.sim),
      ...(computers(sim).length && installed(sim, 'virus') ? [{ h: 'Hack risk a day', tone: 'net' as const }, { meters: computers(sim).map(c => { const r = hackRisk(sim, c); return { label: sim.lotName(c.lot), n: r, of: HACK.most, value: `${riskText(r)} · AV ${avLevel(c)}`, tone: r >= 0.08 ? 'bad' as const : 'cash' as const }; }) }, { tip: 'The more a computer\'s machines make, the likelier a hack. Anti-virus levels and crew on Cyber lower it.' }] : []),
      ...(last ? [{ p: `Day ${last.day}: ${last.text}` }] : []),
      ...(this.has('rig') || sim.state.online.coins > 0 ? coinRows(sim, true) : []), ...(this.has('phonewall') || sim.state.online.clicks > 0 ? clickRows(this.g, true) : []), ...(this.has('node') || sim.state.online.gigs.some(j => j.taken) ? gigRows(sim, true) : []),
      ...(sim.state.x.unlocks.all || (['rig', 'phonewall', 'node'] as const).some(k => this.has(k)) || sim.state.online.coins > 0 || sim.state.online.clicks > 0 ? [] : [{ chips: [{ text: 'Add a mining rig, phone wall or render node to earn here' }] }])];
  }
  /** Whether the player owns one of these, or everything is shown anyway. */
  private has(k: FurnKind) { const s = this.g.sim.state; return s.x.unlocks.all || s.furn.some(f => f.kind === k); }
  private desktop = { app: 'shop' as App, lot: -1, shelf: 'Machines' };
  /** Sitting down at one of your computers. */
  computer(f: Furn) { const alert = this.g.sim.state.x.hacking.unseen[f.id]; this.g.sfx(alert ? 'alert' : 'boot'); this.desktop.app = alert ? 'virus' : 'shop'; this.desktop.lot = f.lot; this.panel.open(() => computerView(this.g, f.id, this.desktop, this.panel)); }
  private empire(): Row[] {
    const { sim } = this.g, s = sim.state, payers = s.biz.filter(b => b.protect && b.faction === -1), paying = [...sim.owned().filter(b => b.status === 'front'), ...payers];
    const footer = (b: Biz) => {
      const busy = sim.furnIn(b.lot).filter(f => f.left > 0).length, ready = sim.furnIn(b.lot).filter(f => f.done > 0).length;
      return [sim.isClosed(b) ? (troubleOf(sim, b.lot) ?? 'Smashed up') : '', b.status === 'front' ? `Pays ${money(sim.protection(b))} a day` : '', busy ? `${busy} running` : '', ready ? `${ready} ready` : '', b.wash >= 1 ? `washing ${money(b.wash)}` : '', envelopeNote(this.g, b.lot)].filter(Boolean);
    };
    const rows: Row[] = [{ banner: placesChart(this.g, footer, lot => { this.mark(lot); this.phone(); }) }];
    // A panel shows once there is something in it. A test tour shows them all.
    const all = s.x.unlocks.all;
    if (all || paying.length || payers.length) rows.push({ h: 'Protection money', tone: 'cash', n: `${money(paying.filter(b => !sim.offline(b) && b.status !== 'shut').reduce((n, b) => n + sim.protection(b), 0))} a day` });
    if (all && !paying.length) rows.push({ chips: [{ text: 'Nobody pays yet' }] }, { tip: `A front, or a shop on your corner that agrees to it, pays ${money(PROTECTION)} a day.` });
    for (const b of payers) rows.push({ label: sim.lotName(b.lot), note: sim.control(sim.lot(b).corner) === 0 ? `pays ${money(sim.protection(b))} a day` : 'stops paying: you lost the corner', run: () => { this.mark(b.lot); return 'Marked on your map.'; } });
    if (all || sim.crew().length) rows.push({ h: 'Crew', tone: 'you', n: `${crewUsed(sim) * 2} / ${sim.crewCap() * 2} shifts` });
    if (all && !sim.crew().length) rows.push({ chips: [{ text: 'Nobody yet' }] }, { tip: 'Win over someone on the street, then ask them to work for you.' });
    rows.push(...ordersRows(this.g, this.panel, () => this.phone()));
    for (const p of sim.crew()) rows.push({ label: sim.name(p), ...troubleTone(sim, p), note: `${report(sim, p)}${p.crew === 'operator' && jobLabel(this.g, p) ? ` · ${jobLabel(this.g, p).toLowerCase()}` : ''}`, run: () => { this.panel.open(() => this.crewCard(p)); } });
    if (s.jobs.length) rows.push({ h: 'Jobs', tone: 'goal', n: s.jobs.length }, ...s.jobs.map(j => ({ label: sim.jobText(j), note: `${money(j.pay)} · ${Math.max(0, Math.round(j.due - sim.now()))}h left${j.kind === 'collect' && j.got ? ` · ${money(j.got)} of ${money(owedOf(j))} taken` : ''}`, run: () => { this.mark((j.kind === 'errand' || j.kind === 'scout') && j.got ? s.people[j.giver].lot : j.target); return 'Marked on your map.'; } })));
    if (s.x.bust.jobs.length) rows.push({ h: 'Places to bust up', tone: 'bad', n: s.x.bust.jobs.length }, ...s.x.bust.jobs.map(j => ({ label: bustText(sim, j), note: j.done ? `Get paid · ${money(j.pay)}` : `${money(j.pay)} · ${bustHours(sim, j)}h left`, run: () => { this.mark(j.done ? s.people[j.giver].lot : j.lot); return 'Marked on your map.'; } })));
    const done = Math.min(s.goal, sim.goals.length), next = sim.goals[done];
    rows.push({ h: 'Goals', tone: 'goal' }, { meters: [{ label: 'Done', n: done, of: sim.goals.length, value: `${done} / ${sim.goals.length}`, tone: 'goal' }] }, ...(next ? [{ mem: ['now', next.text] as [string, string] }] : []),
      { tip: sim.goals.map((q, i) => `${i < s.goal ? '✓' : '·'} ${q.text}`).join('\n') });
    return rows;
  }
  private people(): Row[] {
    const { sim } = this.g, met = sim.state.people.filter(p => p.met && !p.crew && p.job !== 'gang').sort((a, b) => b.rel - a.rel).slice(0, 40);
    // Your own people in trouble come first.
    const down: Row[] = sim.crew().filter(p => troubleTone(sim, p).tone).map(p => ({ label: sim.name(p), ...troubleTone(sim, p), note: report(sim, p), run: () => { this.panel.open(() => this.crewCard(p)); } }));
    return [...(down.length ? [{ h: 'Your crew who need you', tone: 'bad' } as Row, ...down, { h: 'People you know' } as Row] : []), ...met.map((p): Row => ({ label: sim.name(p), note: `${p.job === 'owner' ? workplace(sim, p) : 'street'} · ${sim.trustWord(p.rel)}${p.favors ? ` · owes ${p.favors}` : ''}`, run: () => { if (p.job !== 'owner') return `Around their block somewhere, mostly ${aboutText(p)}.`; this.find(p); return 'Marked on your map.'; } }))];
  }
  private help(): Row[] {
    const keys: [string, string][] = [['WASD', 'Move or drive'], ['Mouse', 'Look'], ['E', 'Use, talk, pick up, get in or out'], ['X', 'Second option, such as picking a pocket, mugging or boxing up furniture'], ['Z', 'Spray a growing plant with fertilizer'], ['Click', 'Hit, shoot, throw or place'], ['B', 'Take out your mop or broom, then the pest sprayer. Hold click to work it, and the right button to see what you missed'], ['G', 'Put down what you are holding'], ['R', 'Turn furniture before placing it'], ['V', 'Move goods from a crate to your pockets'], ['Q', 'Eat a snack'], ['1 2 3', 'Fists, something to swing, a gun. Press 2 or 3 again to change to the next one'], ['F', 'Fly your drone (Space and C for height)'], ['Shift', 'Sprint, or spin the wheels in a car'], ['C', 'Crouch, slide while sprinting, or look behind you in a car'], ['T', 'Change the car radio'], ['Space', 'Jump, climb a ledge, or handbrake'], ['Tab', 'Phone'], ['M', 'Map']];
    const made = FURN_KEYS.filter(k => FURN[k].recipe).map(k => { const r = FURN[k].recipe!; return [FURN[k].name, `${list(r.needs)} → ${r.clicks ? `${r.clicks} clicks` : r.cash ? money(r.cash) : list(r.out)}`] as [string, string]; });
    const sections: Record<string, () => Row[]> = {
      Keys: () => [{ h: 'Keys' }, { pairs: keys, keys: true }],
      Making: () => [{ h: 'Production chains', tone: 'cash' }, { pairs: made }, { tip: 'Work a batch by hand and it comes out bigger. Plant, water and trim, watch the heat, or fill to the line. Nobody has to: machines run without it, crew can take over, and a drip pump waters for you.' },
        { tip: 'Mining rigs make coin, phone walls make clicks, render nodes finish contracts and disc towers burn discs. Each computer has 12 slots of its own for them, and nodes also need a server rack and hard drives. Sit down at a computer (E) to trade, take contracts and see its machines. Every computer can be hacked, the more its machines make the likelier. Anti-virus levels cost money each day and crew on Cyber help. Rigs and nodes also take power and cooling. Shops run the machine of their own trade 25% faster.' }],
      Risks: () => [{ h: 'What can go wrong', tone: 'bad' }, { pairs: HAZARDS.map(h => [h.risk, `${h.guard.map(spoken).join(' or ')} · ${h.machines.map(k => FURN[k].name.toLowerCase()).join(', ')}`] as [string, string]) },
        { tip: 'A DTG printer misprints more as its ink runs down, so keep it topped up. Your safehouse and backrooms can be burgled: a camera and a guard make it rare, and what is in a safe stays there.' },
        { tip: 'Every place supplies only so much power. The order screen on your computer shows what is free.' }, { tip: 'Brick and Sparkle pay far more than weed, and federal agents build a case on whoever makes or sells them.' }],
      Settings: () => [{ h: 'Menus' }, { label: 'New menu design', note: 'Off brings back the classic phone', on: this.actions.newMenus(), run: () => this.swapMenus() }, { h: 'Picture' }, { row: [270, 400, 540, 720].map(n => ({ label: `${n} lines`, on: this.actions.lines() === n, run: () => this.actions.setLines(n) })) }, { label: 'Sun shadows', on: this.actions.shadows(), run: () => this.actions.setShadows(!this.actions.shadows()) }, { label: 'Simple water', note: 'No ripples or lamp streaks, for slower computers', on: this.actions.simpleWater(), run: () => this.actions.setSimpleWater(!this.actions.simpleWater()) }, { label: 'Lines over people’s heads', on: this.actions.chatter(), run: () => this.actions.setChatter(!this.actions.chatter()) }, { label: 'Sound', on: !this.actions.mute(), run: () => { this.g.hooks.sfx('pickup'); this.toggleSound(); } },
        { h: 'Length of a day' }, { row: DAY_LENGTHS.map(d => ({ label: `${d.name}, ${d.value / 60} min`, on: this.g.sim.options.day === d.value, run: () => this.g.sim.setDay(d.value) })) },
        { h: 'Saved game' },
        { p: `${this.actions.saveName() ? `Slot: ${this.actions.saveName()} · ` : ''}City seed: ${this.g.city.seed}. ${this.actions.storageKind() === 'disk' ? 'Saved atomically to disk with a rolling backup.' : 'Saved in this browser with a rolling backup.'}` },
        ...(this.actions.saveName() ? [{ el: this.saveRenameRow() } as Row] : []),
        { row: [
          { label: 'Save now', main: true, note: 'Updates this slot and its backup', run: () => this.actions.saveNow() },
          { label: 'Save as new copy', note: 'Creates a separate save slot', run: () => this.actions.saveCopy() },
        ] },
        { label: 'Save and quit to the title', run: () => this.actions.restart() }],
      Unlocks: () => [{ h: 'Phone pages', tone: 'goal', n: `${UNLOCKS.filter(u => isOpen(this.g.sim, u.page)).length} / ${UNLOCKS.length}` }, { pairs: UNLOCKS.map(u => [u.page, isOpen(this.g.sim, u.page) ? '✓ Open' : u.need] as [string, string]) }],
    };
    return [{ seg: Object.keys(sections).map(n => ({ label: n, on: n === this.topic, run: () => { this.topic = n; } })) }, ...sections[this.topic]()];
  }
  private saveRenameRow(): HTMLElement {
    const wrap = document.createElement('div');
    wrap.className = 'rename';
    const input = document.createElement('input');
    input.type = 'text';
    input.maxLength = 40;
    input.value = this.actions.saveName() ?? '';
    input.placeholder = 'Save name';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = 'Rename';
    const submit = () => { this.panel.press(() => this.actions.renameSave(input.value)); };
    btn.onclick = submit;
    input.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); submit(); } };
    wrap.append(input, btn);
    return wrap;
  }
  toggleSound: () => void = () => {};
}
