import { describe, expect, it } from 'vitest';
import { buildLevel } from '../src/interiors/build';
import { cloudsOf, press, putAway, takeOut, toolOut, cycleTool } from '../src/game/dirt';
import { vermin } from '../src/game/pests';
import { MeshBuilder } from '../src/render/mesh';
import { HANDLE_AT, newArm } from '../src/render/arms';
import { HandsView, gripOn } from '../src/render/hands';
import * as THREE from 'three';
import { toolShape } from '../src/render/tools';
import { DIRT, FULL, HALLS, dirtAt, dirtDust, dirtOf, patchesOf, setDirt, swept, wipe, wipedOf } from '../src/sim/dirt';
import { pestsAt, pestsOf } from '../src/sim/pests';
import { buyBuilding, forSale } from '../src/sim/landlord';
import { Sim, type State } from '../src/sim/sim';
import { mainRoom, placeY, planOf } from '../src/world/interior';
import { lotFrame } from '../src/world/city';
import { put, street } from './street';

const STILL = { x: 0, z: 0, run: false, jump: false, brake: false, up: 0, crouch: false };
function ownShop(s: Sim) {
  const b = s.state.biz.find(x => x.faction === -1 && s.kind(x) === 'corner' && !s.lot(x).slant)!;
  s.signOver(b, 'owned');
  s.state.x.dirt.tool = 'mop';
  return b;
}
const reload = (s: Sim) => new Sim(JSON.parse(JSON.stringify(s.snapshot())) as State);
const middle = (p: ReturnType<typeof patchesOf>[number]) => [0, 1, 2].map(i => p.o[i] + (p.a[i] + p.b[i]) / 2) as [number, number, number];

describe('wiping a place clean', () => {
  it('clears dirt and dusty air bit by bit, and both stay gone after a save and load', () => {
    const s = new Sim(9), b = ownShop(s);
    setDirt(s, b.lot, 90);
    const patches = patchesOf(s, b.lot);
    expect(patches.some(p => p.kind === 'wall')).toBe(true);
    expect(patches.some(p => p.kind === 'web')).toBe(true);
    const dust = dirtDust(s, b.lot), first = patches[0];
    wipe(s, b.lot, ...middle(first), 0.3);
    const after = dirtAt(s, b.lot);
    expect(after).toBeLessThan(90);
    expect(after).toBeGreaterThan(70);
    expect(dirtDust(s, b.lot)).toBeLessThan(dust);
    const mask = wipedOf(s, b.lot, first.id);
    expect(mask).toBeGreaterThan(0);

    const again = reload(s);
    expect(dirtAt(again, b.lot)).toBe(after);
    expect(wipedOf(again, b.lot, first.id)).toBe(mask);
    // What is left does not move about as the level drops
    expect(patchesOf(again, b.lot).map(p => [p.id, ...p.o])).toEqual(patches.map(p => [p.id, ...p.o]));

    for (const p of patchesOf(again, b.lot)) for (let u = 0; u <= 1; u += 0.25) for (let v = 0; v <= 1; v += 0.25) wipe(again, b.lot, p.o[0] + p.a[0] * u + p.b[0] * v, p.o[1] + p.a[1] * u + p.b[1] * v, p.o[2] + p.a[2] * u + p.b[2] * v, 0.3);
    expect(dirtAt(again, b.lot)).toBe(0);
    expect(dirtDust(again, b.lot)).toBe(0);
    const clean = reload(again);
    expect(dirtAt(clean, b.lot)).toBe(0);
    expect(patchesOf(clean, b.lot)).toEqual([]);
    expect(dirtOf(clean).jobs?.[b.lot]).toBeUndefined();
  });

  it('loads a save from before with its old list of scrubbed spots, and nothing is left impossible to wipe', () => {
    const s = new Sim(9), b = ownShop(s);
    setDirt(s, b.lot, 60);
    const state = JSON.parse(JSON.stringify(s.snapshot())) as State;
    (state.x.dirt as unknown as { scrubbed: unknown }).scrubbed = { [b.lot]: patchesOf(s, b.lot).map(p => p.id) };
    delete state.x.dirt.jobs;
    const old = new Sim(state);
    expect(patchesOf(old, b.lot).length).toBeGreaterThan(0);
    expect(wipe(old, b.lot, ...middle(patchesOf(old, b.lot)[0]), 0.3).cells).toBeGreaterThan(0);
  });

  it('lets a cleaner take off what the player has not, and builds up again with neglect', () => {
    const s = new Sim(9), b = ownShop(s);
    setDirt(s, b.lot, 80);
    const p = patchesOf(s, b.lot)[0];
    wipe(s, b.lot, ...middle(p), 2);
    expect(wipedOf(s, b.lot, p.id)).toBe(FULL);
    setDirt(s, b.lot, 100);
    expect(wipedOf(s, b.lot, p.id)).toBe(0);
  });

  it('shows the player\u2019s own halls by their dirt, with none of the wear that could not be mopped', () => {
    const s = new Sim(7);
    const g = street(7, s);
    s.state.bank = 20000; s.state.dirty = 3000;
    // A run-down building with damage in it, as bought from the Empire page
    const lot = forSale(s)[0];
    buyBuilding(s, lot);
    expect(swept(s, lot)).toBe(true);
    expect(dirtAt(s, HALLS)).toBe(DIRT.rundown[HALLS]);
    const plan = planOf(g.city, lot), level = plan.levels.find(l => l.n === 0)!;
    const worn = buildLevel(g.city, plan, level, () => false, undefined, undefined, undefined, []), kept = buildLevel(g.city, plan, level, () => false, undefined, undefined, undefined, [], true);
    expect(kept.triangles).toBeLessThan(worn.triangles);
    setDirt(s, HALLS, 0);
    expect(dirtDust(s, HALLS)).toBe(0);
  });
});

describe('tools in the hands', () => {
  it('puts the handle through each palm, with the forearm running straight on from the hand', () => {
    for (const side of [0, 1]) for (const dir of [[0.2, 0.55, 0.8], [0, 0.9, 0.4], [-0.1, -0.5, 0.85]]) {
      const up = new THREE.Vector3(...dir as [number, number, number]).normalize(), at = new THREE.Vector3(0.2, -0.3, -0.5), arm = gripOn(newArm(), side, at, up);
      const palm = new THREE.Vector3(side ? -HANDLE_AT[0] : HANDLE_AT[0], HANDLE_AT[1], HANDLE_AT[2]).applyQuaternion(arm.turn).add(arm.wrist);
      expect(palm.distanceTo(at)).toBeLessThan(1e-6);
      expect(Math.abs(new THREE.Vector3(1, 0, 0).applyQuaternion(arm.turn).dot(up))).toBeCloseTo(1);
      expect(new THREE.Vector3(0, 0, 1).applyQuaternion(arm.turn).dot(arm.elbow.clone().sub(arm.wrist).normalize())).toBeCloseTo(1);
    }
  });

  it('shows the whole mop to eyes that look straight ahead, and draws the head where it wipes', () => {
    const view = new HandsView(new THREE.MeshBasicMaterial()), head = view.group.children[5];
    const camera = new THREE.PerspectiveCamera(72, 16 / 9, 0.06, 400);
    camera.rotation.order = 'YXZ';
    const eyes = 1.6, tool = { kind: 'mop' as const, tip: { x: 0, y: 0.02, z: -2.6 }, normal: [0, 1, 0] as [number, number, number], working: false, sense: false, grime: 0 };
    const look = (pitch: number, working: boolean) => {
      camera.position.set(0, eyes, 0); camera.rotation.set(pitch, 0, 0); camera.updateMatrixWorld();
      tool.working = working;
      const stance = { yaw: 0, pitch, bob: 0, vy: 0 }, body = { rush: 0, climb: null, gait: 0, slide: 0, dip: 0, grounded: true };
      for (let i = 0; i < 60; i++) view.update(1 / 30, null, 0, null, stance as never, body as never, false, 0, null, tool, camera);
      return head.position.clone();
    };
    const world = () => new THREE.Vector3(tool.tip.x, tool.tip.y, tool.tip.z).applyMatrix4(camera.matrixWorldInverse);
    for (const aspect of [16 / 9, 4 / 3]) {
      camera.aspect = aspect; camera.updateProjectionMatrix();
      // Carried: well inside the view and below the middle of it.
      const seen = look(0, false).applyMatrix4(camera.projectionMatrix);
      expect(seen.y).toBeGreaterThan(-0.7);
      expect(seen.y).toBeLessThan(-0.25);
      expect(Math.abs(seen.x)).toBeLessThan(0.5);
    }
    // At work, or with the eyes down, it is on the floor where the wiping is.
    expect(look(0, true).distanceTo(world())).toBeLessThan(1e-3);
    expect(look(-0.7, false).distanceTo(world())).toBeLessThan(1e-3);
  });

  it('takes out the mop and then the sprayer with one key, and holds the fist while either is out', () => {
    const s = new Sim(9), b = ownShop(s), g = street(9, s);
    s.state.bag.bugspray = 0;
    cycleTool(g);
    expect(toolOut(g)?.kind).toBe('mop');
    cycleTool(g);
    expect(toolOut(g)).toBeNull();
    s.state.bag.bugspray = 1;
    cycleTool(g); cycleTool(g);
    expect(toolOut(g)?.kind).toBe('sprayer');
    g.attack();
    expect(s.state.bag.bugspray).toBe(1);
    putAway(g);
    expect(toolOut(g)).toBeNull();
    expect(b).toBeTruthy();
  });

  it('draws each tool small enough to hang on any hand', () => {
    for (const kind of ['mop', 'broom', 'sprayer'] as const) {
      const m = new MeshBuilder();
      toolShape(m, kind);
      expect(m.triangles).toBeGreaterThan(50);
      expect(m.triangles).toBeLessThan(1500);
    }
  });

  it('drops every pest in the cloud with one can, without aiming at any one, and remembers after a reload', () => {
    const s = new Sim(9), b = ownShop(s), g = street(9, s);
    setDirt(s, b.lot, 90);
    s.state.bag.bugspray = 2;
    const r = mainRoom(s.city, b.lot), f = lotFrame(s.city.lots[b.lot]), y = placeY(s.city, b.lot), mid = (r.u0 + r.u1) / 2;
    const [x, z] = f.at(mid, r.v0 + 1.2), [px, pz] = f.at(mid, r.v0 + 2.7);
    put(g, px, y, pz);
    for (let i = 0; i < 3; i++) g.update(1 / 30, STILL);
    expect(vermin(g).length).toBeGreaterThan(2);
    // Bring them together a step in front of the player, and stand them still
    const gather = () => { for (const v of vermin(g)) if (!v.die) { v.x = x; v.z = z; v.wait = 99; v.go = 0; } };
    g.player.yaw = Math.atan2(px - x, pz - z);
    g.player.pitch = -0.7;
    expect(takeOut(g, 'sprayer')).toBe(true);
    press(g, true, false);
    for (let t = 0; t < 1; t += 1 / 30) { gather(); g.update(1 / 30, STILL); }
    expect(cloudsOf(g).length).toBeGreaterThan(0);
    expect(s.state.bag.bugspray).toBe(1);
    for (let t = 0; t < 3; t += 1 / 30) { gather(); g.update(1 / 30, STILL); }
    expect(vermin(g).length).toBe(0);
    expect(pestsAt(s, b.lot)).toBeNull();
    expect(pestsOf(s).dosed?.[b.lot]).toBeUndefined();
    expect(pestsAt(reload(s), b.lot)).toBeNull();
    expect(s.state.bag.bugspray).toBe(1);
  });
});
