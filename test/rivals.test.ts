import { describe, expect, it } from 'vitest';
import { hasWeapon } from '../src/sim/arms';
import { GANGS, RIVALS } from '../src/sim/data';
import { vacant } from '../src/sim/politics';
import { agree, askTalk, atHome, atPeace, bossOf, breakDeals, buyLead, crewAt, crewBars, dealWith, die, emptyLair, emptyStash, fell, hireCrew, isHideout, learnLair, orderHit, outfitOf, permit, person, pinch, sendOff, shopsOf, startWar, terms, whereIs, type Deal } from '../src/sim/rivals';
import { Sim, type Gang, type State } from '../src/sim/sim';
import { hideoutOpened, rivalsPlay } from '../src/game/rivals';
import { lotFrame, lotOf, lotPoint } from '../src/world/city';
import { mainRoom, placeY, unitOf } from '../src/world/interior';
import { pass, put, street } from './street';

const copy = (s: Sim) => JSON.parse(JSON.stringify(s.snapshot())) as State;
const at = (s: Sim) => { s.state.x.rivals.talk!.at = s.now(); };
/** Sits down with a gang and takes one of the deals on the table, whatever it costs. */
function deal(s: Sim, g: Gang, kind: Deal, against: Gang | 0 = 0) { s.state.dirty += 20000; const t = terms(s, g).find(q => q.kind === kind && q.against === against)!; return agree(s, g, t); }

describe('rival gangs', () => {
  it('start with a boss, people, shops and a safehouse of their own', () => {
    for (const seed of [1, 23, 7920, 4]) {
      const s = new Sim(seed), r = s.state.x.rivals; expect(r.outfits.map(o => o.gang)).toEqual([...GANGS]);
      for (const o of r.outfits) {
        expect(o.members.filter(m => m.boss)).toHaveLength(1); expect(shopsOf(s, o.gang).length).toBeGreaterThanOrEqual(3); expect(unitOf(s.city, o.lair)).toBeTruthy(); expect(s.buyFlat(o.lair).ok).toBe(false);
        for (const m of o.members) expect(person(s, m).job).toBe('gang');
      }
      expect(new Set(r.outfits.map(o => o.lair)).size).toBe(4); expect(new Set(s.city.gangs).size).toBe(4); expect(r.crews.length).toBeGreaterThanOrEqual(3);
      for (const c of r.crews) expect(isHideout(s, c.stash)).toBe(true);
    }
  });
  it('keep their safehouse off the list of empty properties the city gives away', () => {
    const s = new Sim(7920), home = vacant(s).find(v => !s.bizAt(v.place))!.place, o = outfitOf(s, 1), was = o.lair; o.lair = home;
    expect(vacant(s).some(v => v.place === home)).toBe(false); expect(s.buyFlat(home, true).ok).toBe(false); o.lair = was; expect(vacant(s).some(v => v.place === home)).toBe(true);
  });
  it('move into a save with two gangs without touching the player', () => {
    const s = new Sim(7920), old = copy(s) as unknown as { x: Record<string, unknown>; influence: number[][]; hostility: number[]; gangCash: number[]; biz: { faction: number; status: string; lot: number; owner: number }[]; people: { id: number; job: string; met: boolean }[] };
    old.people = old.people.filter(p => p.job !== 'gang'); delete old.x.rivals; old.influence = old.influence.map(v => v.slice(0, 3)); old.hostility.length = old.gangCash.length = 3;
    for (const b of old.biz) if (b.faction > 2) { b.faction = -1; b.status = 'free'; } const friends = old.biz.filter(b => b.faction === -1 && b.owner >= 0).slice(0, 12); for (const b of friends) old.people[b.owner].met = true;
    const back = new Sim(old as unknown as State); expect(back.state.x.rivals.outfits).toHaveLength(4); expect(back.state.influence.every(v => v.length === 5)).toBe(true); for (const b of friends) expect(back.bizAt(b.lot)!.faction).toBe(-1);
    expect(shopsOf(back, 3).length + shopsOf(back, 4).length).toBe(6); back.advance(100); const again = new Sim(copy(back)); expect(JSON.stringify(again.snapshot())).toBe(JSON.stringify(back.snapshot()));
  });
  it('grow and fight, but leave the player a city to live in', () => {
    for (const seed of [1, 23, 7920]) {
      const s = new Sim(seed); s.advance(24 * 40); const held = GANGS.map(g => shopsOf(s, g).length); expect(Math.max(...held)).toBeGreaterThan(5); expect(s.state.biz.filter(b => b.faction === -1).length).toBeGreaterThan(35); expect(Number.isFinite(s.state.gangCash.reduce((a, b) => a + b))).toBe(true);
      for (const o of s.state.x.rivals.outfits) { expect(o.members.length).toBeLessThanOrEqual(RIVALS.most); if (!o.gone) expect(bossOf(o)).toBeTruthy(); }
    }
  });
  it('keep their hours: at their shops by day, asleep at night', () => {
    const s = new Sim(1), o = outfitOf(s, 1), boss = bossOf(o)!; s.state.hour = 13; expect(typeof whereIs(s, o, boss)).toBe('number'); const day = atHome(s, o).length; s.state.hour = 3; expect(whereIs(s, o, boss)).toBe('lair'); expect(atHome(s, o).length).toBe(o.members.length); expect(day).toBeLessThan(o.members.length);
    expect(pinch(s, 1)).toBeTruthy(); expect(atHome(s, o).length).toBe(o.members.length - 1);
  });
  it('replace a dead boss, and end when nobody is left and the safehouse is empty', () => {
    const s = new Sim(1), o = outfitOf(s, 2), first = bossOf(o)!, shops = shopsOf(s, 2).length; fell(s, first.who); expect(bossOf(o)).toBeTruthy(); expect(bossOf(o)!.who).not.toBe(first.who); expect(o.war).toBeGreaterThan(0);
    for (const m of [...o.members]) fell(s, m.who); expect(o.gone).toBe(1); expect(shopsOf(s, 2)).toHaveLength(shops);
    const got = emptyLair(s, o); expect(got.boxes).toBeGreaterThan(0); expect(s.state.x.rivals.boxes).toHaveLength(got.boxes); expect(shopsOf(s, 2)).toHaveLength(0); s.advance(24 * 30); expect(o.members).toHaveLength(0);
  });
  it('come back, angry, when their safehouse was left alone', () => {
    const s = new Sim(1), o = outfitOf(s, 2); for (const m of [...o.members]) die(s, o, m, true); s.advance(24 * (RIVALS.revive + 1)); expect(o.gone).toBe(0); expect(bossOf(o)).toBeTruthy(); expect(s.state.hostility[2]).toBeGreaterThan(40);
  });
  it('move out after a raid that left some of them alive', () => {
    const s = new Sim(1), o = outfitOf(s, 1), was = o.lair; o.found = true; emptyLair(s, o); expect(o.lair).not.toBe(was); expect(o.found).toBe(false); expect(o.war).toBeGreaterThan(0); expect(learnLair(s, 1).ok).toBe(true); expect(o.found).toBe(true);
  });
});

describe('deals', () => {
  it('are made at a sit-down in a neutral place, and cost more when they are angry', () => {
    const s = new Sim(1); expect(askTalk(s, 1).ok).toBe(true); const t = s.state.x.rivals.talk!; expect(s.bizAt(t.lot)!.faction).toBe(-1); expect(askTalk(s, 2).ok).toBe(false);
    const calm = terms(s, 1)[1].price; s.state.hostility[1] = 80; expect(terms(s, 1)[1].price).toBeGreaterThan(calm); at(s); expect(whereIs(s, outfitOf(s, 1), bossOf(outfitOf(s, 1))!)).toBe('talk');
    s.state.dirty = 0; expect(agree(s, 1, terms(s, 1)[1]).ok).toBe(false); expect(deal(s, 1, 'peace').ok).toBe(true); expect(atPeace(s, 1)).toBe(true); expect(s.state.hostility[1]).toBeLessThanOrEqual(20);
  });
  it('hurt your word when you do not turn up, and not when you do', () => {
    for (const met of [false, true]) { const s = new Sim(1); askTalk(s, 1); s.state.x.rivals.talk!.met = met; s.advance(RIVALS.wait + RIVALS.stay + 1); expect(s.state.x.rivals.talk).toBeNull(); expect(s.state.x.rivals.word).toBe(RIVALS.word - (met ? 0 : RIVALS.stoodUp)); }
  });
  it('keep raids away while they last, and raise your word when they end', () => {
    const s = new Sim(1); for (const g of GANGS) deal(s, g, 'peace'); s.advance(24 * (RIVALS.days - 1)); expect(s.state.raid).toBeNull(); expect(s.state.x.rivals.outfits.every(o => !o.war)).toBe(true);
    s.advance(48); expect(s.state.x.rivals.word).toBeGreaterThan(RIVALS.word); expect(atPeace(s, 1)).toBe(false);
  });
  it('are broken by taking their shop, and by opening beside them', () => {
    const s = new Sim(1); deal(s, 1, 'peace'); s.takeOver(shopsOf(s, 1)[0]); expect(atPeace(s, 1)).toBe(false); expect(outfitOf(s, 1).war).toBeGreaterThan(0); expect(s.state.x.rivals.word).toBe(RIVALS.word - RIVALS.broke);
    const q = new Sim(1), c = q.lot(shopsOf(q, 2)[0]).corner, near = [c, ...q.city.corners[c].adj]; deal(q, 2, 'turf'); const b = q.state.biz.find(x => x.faction === -1 && x.status === 'free' && near.includes(q.lot(x).corner))!; q.signOver(b, 'front'); expect(dealWith(q, 2, 'turf')).toBeUndefined(); expect(outfitOf(q, 2).war).toBeGreaterThan(0);
  });
  it('bring a pact partner into the war, and are not offered to a liar', () => {
    const s = new Sim(1); s.state.hostility[1] = 0; outfitOf(s, 1).temper = 'careful'; const shops = shopsOf(s, 3).length + outfitOf(s, 3).members.length; expect(deal(s, 1, 'pact', 3).ok).toBe(true); s.advance(24 * 15); expect(shopsOf(s, 3).length + outfitOf(s, 3).members.length).toBeLessThan(shops + 3); expect(Object.keys(s.state.x.rivals.feuds)).toContain('1-3');
    const q = new Sim(1); q.state.hostility[1] = 0; q.state.x.rivals.word = 20; expect(deal(q, 1, 'pact', 3).ok).toBe(false); deal(q, 1, 'peace'); breakDeals(q, 1, 'a test'); expect(q.state.x.rivals.word).toBe(0); expect(askTalk(q, 1).ok).toBe(false);
  });
  it('let a losing gang pay for peace', () => { const s = new Sim(1); startWar(s, 1, 'War'); const o = outfitOf(s, 1); o.score = 90; o.temper = 'hothead'; s.state.gangCash[1] = 4000; const t = terms(s, 1).find(q => q.kind === 'peace')!, cash = s.state.dirty; expect(t.price).toBeLessThan(0); expect(agree(s, 1, t).ok).toBe(true); expect(s.state.dirty).toBeGreaterThan(cash); expect(o.war).toBe(0); });
});

describe('corner crews', () => {
  const crew = (s: Sim, taste: 'fists' | 'money') => { s.state.dirty = 9000; return s.state.x.rivals.crews.find(c => c.taste === taste)!; };
  it('decide who sells on their corner until they are paid, and who takes shops until they are gone', () => {
    const s = new Sim(1), c = crew(s, 'money'), b = s.state.biz.find(x => s.lot(x).corner === c.corner && x.owner >= 0 && x.status === 'free')!, p = s.state.people[b.owner]; p.rel = 40; p.favors = 2;
    expect(s.canDeal(b)).toBe(false); expect(permit(s, c).ok).toBe(true); expect(s.canDeal(b)).toBe(true); expect(s.makeFront(b).ok).toBe(false);
    const boss = s.state.people[c.boss]; expect(hireCrew(s, c).ok).toBe(false); boss.rel = 20; boss.favors = 1; for (let i = 0; i < s.state.influence.length; i++) if (i < 20) s.state.influence[i][0] = 9;
    expect(hireCrew(s, c).ok).toBe(true); expect(boss.crew).toBe('idle'); expect(crewAt(s, c.corner)).toBeUndefined(); expect(s.makeFront(b).ok).toBe(true);
  });
  it('keep rival gangs out', () => { const s = new Sim(1); s.advance(24 * 25); for (const c of s.state.x.rivals.crews) if (c.state === 'here') expect(s.state.biz.some(b => b.faction > 0 && s.lot(b).corner === c.corner)).toBe(false); });
  it('drop off what they find, go after rivals, and leave for a gym', () => {
    const s = new Sim(1), c = crew(s, 'fists'), n = s.state.crates.length; expect(buyLead(s, c).ok).toBe(true); s.advance(5); expect(s.state.crates.length).toBe(n + 1); expect(buyLead(s, c).ok).toBe(false);
    expect(orderHit(s, c, 1).ok).toBe(true); s.advance(24); expect(c.hit).toBe(0); s.state.people[c.boss].favors = 1; s.state.dirty = 5000; expect(sendOff(s, c).ok).toBe(true); expect(crewAt(s, c.corner)).toBeUndefined();
  });
  it('leave a stash behind when they are beaten', () => { const s = new Sim(1), c = s.state.x.rivals.crews[0], cash = s.state.dirty; fell(s, c.boss); expect(c.state).toBe('beaten'); expect(crewBars(s, s.bizAt(c.lot)!)).toBe(false); expect(emptyStash(s, c).goods.length).toBe(1); expect(s.state.dirty).toBeGreaterThan(cash); expect(c.stash).toBe(-1); });
});

describe('in the street', () => {
  const g = street(7920), { sim } = g, r = sim.state.x.rivals, tick = (n = 1) => { for (let i = 0; i < n; i++) { rivalsPlay.step!(g, 0.5); pass(g); } };
  it('a crew stands on its corner', () => { const c = r.crews[0], q = lotPoint(g.city.lots[c.lot], -4); put(g, q.x, 0.15, q.z); tick(2); expect(g.crowd.list.filter(a => a.kept === `crew${c.corner}`)).toHaveLength(2); expect(g.crowd.list.some(a => a.person?.id === c.boss)).toBe(true); });
  it('a boss waits at the sit-down', () => { sim.state.hour = 9; expect(askTalk(sim, 1).ok).toBe(true); const t = r.talk!; t.at = sim.now(); const q = lotPoint(g.city.lots[t.lot], -4); put(g, q.x, 0.15, q.z); tick(2); expect(g.crowd.list.find(a => a.kept === 'talk' && a.role === 'boss')?.person?.id).toBe(bossOf(outfitOf(sim, 1))!.who); r.talk = null; });
  it('a safehouse has its people in at night, fights back, and gives up its strongboxes', () => {
    sim.state.hour = 2; const o = outfitOf(sim, 1), place = o.lair, m = mainRoom(g.city, place), [x, z] = lotFrame(g.city.lots[lotOf(place)]).at((m.u0 + m.u1) / 2, (m.v0 + m.v1) / 2), y = placeY(g.city, place), n = o.members.length;
    put(g, x, y, z); expect(hideoutOpened(g, place)).toBe(true); expect(o.found).toBe(true); tick(2);
    const crew = g.crowd.list.filter(a => a.kind === 'goon' && a.place === place); expect(crew.length).toBe(n + 1); expect(crew.every(a => a.mode === 'fight' && Math.abs(a.y - y) < 0.1)).toBe(true); expect(g.crowd.list.some(a => a.kind === 'resident' && a.place === place)).toBe(false);
    sim.state.health = 1e6; for (const a of crew) g.crowd.hurt(a, 999, true); expect(o.members).toHaveLength(0); tick(2); expect(o.looted).toBe(true); expect(sim.state.crates.filter(c => c.item === 'strongbox').length).toBe(r.boxes.length); expect(r.boxes.length).toBeGreaterThan(0);
    for (const c of sim.state.crates.filter(q => q.item === 'strongbox')) expect(g.roomAt(c.x, c.z, c.y)?.building).toBe(lotOf(place));
  });
  it('a war brings an ambush', () => { startWar(sim, 2, 'War'); const h = lotPoint(g.city.lots[g.city.home], -2); put(g, h.x, 0.15, h.z); g.wanted = 0; for (let i = 0; i < 1000 && !g.crowd.list.some(a => a.kept === 'hunt'); i++) rivalsPlay.step!(g, 0.5); expect(g.crowd.list.filter(a => a.kept === 'hunt')).toHaveLength(3); });
  it('the dead can be searched, once', () => { const a = g.crowd.list.find(q => q.kept === 'hunt')!; a.arms = 'smg'; a.person = null; a.searched = false; g.crowd.name(a, sim.state.people[0].id, 'smg', false); g.crowd.hurt(a, 999, false); Object.assign(g.player, { x: a.x, z: a.z, y: a.y }); const find = () => { const out: { label: string; act(): void }[] = []; rivalsPlay.targets!(g, (x, z, d) => Math.hypot(x - g.player.x, z - g.player.z) < d, out as never); return out; }; const n = find().length; expect(n).toBeGreaterThan(0); find()[0].act(); expect(find().length).toBe(n - 1); expect(hasWeapon(sim, 'smg')).toBe(true); });
});
