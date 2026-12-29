import { describe, expect, it } from 'vitest';
import { FURN, INK_TANK, RISK, type FurnKind } from '../src/sim/data';
import { yieldOf } from '../src/sim/craft';
import { wiring } from '../src/sim/hardware';
import { powerCap, powerUsed } from '../src/sim/power';
import { breakInHome, burglaryChance, duplicated, exposed, finishRisk, flawChance, inkFlaw, playerInside, trackedCar } from '../src/sim/risks';
import { spotChance } from '../src/sim/crooks';
import { loot } from '../src/sim/risks';
import { payDay, settle, tillOf } from '../src/sim/fronts';
import { onFloor, toFloor } from '../src/sim/cash';
import { Sim, type Biz, type Furn, type State } from '../src/sim/sim';

const put = (s: Sim, lot: number, kind: FurnKind, n = 1): Furn[] => Array.from({ length: n }, () => { const f: Furn = { id: s.state.nextId++, kind, lot, u: 0, v: 0, rot: 0, load: {}, left: 0, done: 0 }; s.state.furn.push(f); return f; });
const own = (s: Sim, ...kinds: string[]): Biz => { const b = s.state.biz.find(x => kinds.includes(s.kind(x)) && x.faction === -1)!; s.signOver(b, 'owned'); return b; };
/** Runs many finished batches through a machine and counts what was lost. */
const spoiled = (s: Sim, f: Furn, batches = 200) => { let lost = 0; for (let i = 0; i < batches; i++) { f.done = 1; f.extra = 0; finishRisk(s, f); lost -= f.extra ?? 0; } return lost; };

describe('production risks', () => {
  it('has bad burns until a duplicator is plugged into the computer running the tower', () => {
    const s = new Sim(3), lot = s.home().lot; s.state.furn = s.state.furn.filter(f => f.kind !== 'computer'); const [tower] = put(s, lot, 'burner'); expect(wiring(s).on.has(tower.id)).toBe(false);
    put(s, lot, 'computer'); expect(wiring(s).on.has(tower.id)).toBe(true);
    expect(spoiled(s, tower)).toBeGreaterThan(100);
    put(s, lot, 'duplicator'); expect(duplicated(s, tower)).toBe(true); expect(spoiled(s, tower)).toBe(0);
  });
  it('bricks fewer phones and chains with a checker', () => {
    const s = new Sim(3), lot = s.home().lot;
    for (const [machine, guard] of [['lab', 'simcheck'], ['setter', 'scope'], ['crucible', 'scope']] as const) {
      const [f] = put(s, lot, machine), bare = spoiled(s, f); put(s, lot, guard); expect(spoiled(s, f), machine).toBeLessThan(bare / 2);
      s.state.furn = s.state.furn.filter(q => q.kind !== guard);
    }
  });
  it('misprints more as the ink runs down, going by the tank when the batch started', () => {
    expect([4, 3, 2, 1].map(inkFlaw)).toEqual([...[4, 3, 2, 1].map(inkFlaw)].sort((a, b) => a - b));
    const s = new Sim(3), lot = own(s, 'streetwear').lot, [press] = put(s, lot, 'press');
    s.state.bag.tees = 20; s.state.bag.dtgink = 8; s.load(press);
    expect(press.flaw).toBe(RISK.ink[INK_TANK]); expect(press.load.dtgink).toBe(INK_TANK - 1); expect(flawChance(s, press)).toBe(RISK.ink[INK_TANK]);
    expect(s.state.bag.dtgink).toBe(8 - INK_TANK);
  });
  it('takes the loss off what you collect', () => {
    const s = new Sim(3), lot = s.home().lot, [lab] = put(s, lot, 'lab'); lab.done = 1;
    for (let i = 0; i < 50 && !(lab.extra ?? 0); i++) finishRisk(s, lab);
    expect(yieldOf(lab).burners).toBeLessThan(4);
  });
  it('loses a batch to fire far less often with a vent, and rarely with both', () => {
    const fires = (guards: FurnKind[]) => { const s = new Sim(3), lot = s.home().lot, [still] = put(s, lot, 'still'); for (const g of guards) put(s, lot, g); let n = 0; for (let i = 0; i < 2000; i++) { still.done = 1; if (finishRisk(s, still)) n++; } return n; };
    const bare = fires([]); expect(bare).toBeGreaterThan(40); expect(fires(['vent'])).toBeLessThan(bare / 3); expect(fires(['extinguisher'])).toBeLessThan(bare / 3); expect(fires(['vent', 'extinguisher'])).toBeLessThan(6);
  });
  it('brings police for a tracked car unless there is a scanner', () => {
    const run = (scan: boolean) => { const s = new Sim(3), lot = own(s, 'chop', 'garage').lot; if (scan) put(s, lot, 'scanner'); let n = 0; for (let i = 0; i < 100; i++) if (trackedCar(s, lot)) n++; return n; };
    expect(run(false)).toBeGreaterThan(5); expect(run(true)).toBe(0);
  });
  it('takes envelopes that have been left overnight, not the ones that just arrived', () => {
    const s = new Sim(3), home = s.home(), lot = home.lot, tills = s.state.x.fronts.tills;
    tills[lot] = 300; expect(loot(s, home)).toBeGreaterThanOrEqual(300); expect(exposed(s, home).join()).toContain('burglars');
    breakInHome(s, home); expect(tillOf(s, lot), 'not yet a night old').toBe(300);
    payDay(s); tills[lot] += 50; breakInHome(s, home); expect(tillOf(s, lot)).toBe(50);
    payDay(s); expect(settle(s, lot).ok).toBe(true); tills[lot] = 80; breakInHome(s, home); expect(tillOf(s, lot), 'picked up, so the new one is safe').toBe(80);
  });
  it('burgles a safehouse of what is not in the safe, and less often with a camera and a guard', () => {
    const s = new Sim(3), home = s.home(); put(s, home.lot, 'safe'); toFloor(s, home.lot, 800); s.state.x.cash.safe[home.lot] = { cash: 500, goods: { weed: 10 } }; home.store.weed = 12;
    const bare = burglaryChance(s, home.lot); expect(exposed(s, home).join()).toContain('burglars');
    put(s, home.lot, 'camera'); const g = s.state.people.find(p => p.job === 'street')!; s.assign(g, 'guard', home.lot); expect(burglaryChance(s, home.lot)).toBeLessThan(bare / 5);
    breakInHome(s, home); expect(home.store.weed).toBe(0); expect(onFloor(s, home.lot)).toBe(0); expect(s.state.x.cash.safe[home.lot]).toEqual({ cash: 500, goods: { weed: 10 } });
  });
  it('blocks burglary while the player is inside and gives a softer crook-spotting presence buff than a guard', () => {
    const s = new Sim(3), home = s.home();
    home.store.weed = 12;
    expect(playerInside(s, home.lot)).toBe(false);
    expect(burglaryChance(s, home.lot)).toBeGreaterThan(0);
    expect(exposed(s, home).join()).toContain('burglars');

    const baseSpot = spotChance(s, home.lot, 0);
    s.state.x.risks.here = home.lot;
    expect(playerInside(s, home.lot)).toBe(true);
    expect(burglaryChance(s, home.lot)).toBe(0);
    expect(exposed(s, home).join()).not.toContain('burglars');

    const presentSpot = spotChance(s, home.lot, 0);
    expect(presentSpot).toBeGreaterThan(baseSpot);
    s.state.x.risks.here = -1;
    const g = s.state.people.find(p => p.job === 'street')!;
    s.assign(g, 'guard', home.lot);
    expect(spotChance(s, home.lot, 0)).toBeGreaterThan(presentSpot);
  });
});

describe('power', () => {
  it('refuses a machine the place cannot run, and says how much is free', () => {
    const s = new Sim(3), lot = s.home().lot, cap = powerCap(s, lot); put(s, lot, 'lift', Math.floor(cap / FURN.lift.draw!));
    s.state.hand = { item: null, furn: 'lift', n: 1 };
    let r = { ok: false, text: '' };
    for (let u = 0.5; u < 8 && !r.text.includes('power'); u += 0.2) for (let v = 0.9; v < 7 && !r.text.includes('power'); v += 0.2) r = s.place(lot, u, v, 0);
    expect(r.text).toContain('Not enough power'); expect(powerUsed(s, lot)).toBeLessThanOrEqual(cap);
  });
  it('leaves a save that already drew more with what it had', () => {
    const s = new Sim(3), lot = s.home().lot; put(s, lot, 'lift', 8); const old = JSON.parse(JSON.stringify(s.snapshot())) as State; delete (old.x as unknown as Record<string, unknown>).risks;
    const back = new Sim(old); expect(powerCap(back, lot)).toBe(42); // eight lifts and the planter at home expect(back.state.furn.filter(f => f.kind === 'lift')).toHaveLength(8);
  });
});

describe('saves from before', () => {
  it('turns a shirt press into a DTG printer with ink, keeps its paper and runs old disc towers without a computer', () => {
    const s = new Sim(3), lot = s.home().lot, [press] = put(s, lot, 'press'), [tower] = put(s, lot, 'burner'); press.load = { tees: 10, paper: 2 }; s.state.bag.knockoffs = 7;
    const old = JSON.parse(JSON.stringify(s.snapshot())) as State, x = old.x as unknown as { risks?: unknown; hardware: { builtIn: Record<string, number> } };
    delete x.risks; delete x.hardware.builtIn.burner; delete (old.bag as Partial<typeof old.bag>).dtgink;
    const back = new Sim(old), p = back.state.furn.find(f => f.id === press.id)!;
    expect(p.load).toEqual({ tees: 10, dtgink: INK_TANK }); expect(back.state.crates.some(c => c.item === 'paper' && c.n === 2)).toBe(true);
    expect(back.state.bag.knockoffs).toBe(7); expect(wiring(back).on.has(tower.id)).toBe(true);
    const again = new Sim(JSON.parse(JSON.stringify(back.snapshot()))); expect(JSON.stringify(again.snapshot())).toBe(JSON.stringify(back.snapshot()));
  });
});
