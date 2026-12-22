import * as THREE from 'three';
import './style.css';
import { RADIO_STATIONS, createAudio } from './audio';
import { clamp, hashSeed } from './core/rng';
import { driveCamera } from './game/drive';
import { PLAYS } from './game/features';
import { Game, type Input } from './game/game';
import { Interiors } from './game/interiors';
import { plainLens, walkCamera } from './game/move';
import { buildCity, cullCity } from './render/cityMesh';
import { Doors } from './render/doors';
import { planOf } from './world/interior';
import { loadCars } from './render/carModels';
import { CarView } from './render/cars';
import { EnvelopeView } from './render/envelopes';
import { Glass } from './render/glass';
import { droneMesh } from './render/drones';
import { CampaignView } from './render/campaign';
import { CrateView, RoomView } from './render/furniture';
import { HandsView } from './render/hands';
import { PeopleView, type Body } from './render/people';
import { BoatView } from './render/smuggling';
import { SunShadows, lightRooms } from './render/light';
import { PsxRenderer, setTimeOfDay, uniforms, worldMaterial } from './render/psx';
import { inSlot } from './sim/arms';
import { builtSoFar } from './sim/upgrades';
import { ARRESTS, dexterity, me, piece, type Self, type ArrestLevel } from './sim/needs';
import { Sim, type State } from './sim/sim';
import { cousin } from './sim/story';
import { Hud } from './ui/hud';
import { CityMap } from './ui/map';
import { Panel } from './ui/panel';
import { openVan } from './ui/routes';
import { Screens } from './ui/screens';
import { startPicker } from './ui/story';
import { rich } from './ui/tone';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const SAVE = 'justle-save-4', store = { get: () => { try { return localStorage.getItem(SAVE); } catch { return null; } }, set: (v: string) => { try { localStorage.setItem(SAVE, v); } catch { /* private mode: play on without saving */ } } };
/** Choices about the picture, kept apart from the saved game. */
const options = { shadows: true }; try { Object.assign(options, JSON.parse(localStorage.getItem('justle-options') ?? '{}')); } catch { /* private mode */ }
const keep = () => { try { localStorage.setItem('justle-options', JSON.stringify(options)); } catch { /* private mode */ } };
const canvas = $<HTMLCanvasElement>('view'), psx = new PsxRenderer(canvas), camera = new THREE.PerspectiveCamera(72, 1, 0.06, 400), audio = createAudio(), material = worldMaterial();
const held = new Set<string>(), carModels = await loadCars();
const VIEW = 150;

/** Everything that belongs to one city. Thrown away when you start another. */
class Session {
  readonly game: Game; readonly map: CityMap; readonly screens: Screens; readonly panel: Panel;
  private scene = new THREE.Scene(); private people = new PeopleView(); private self: Body = { x: 0, y: 0, z: 0, yaw: 0, look: 4, kind: 'guard', walk: 0, swing: 0, down: 0 }; private cars = new CarView(carModels); private rooms = new RoomView(material); private ghostRoom: RoomView;
  private crates = new CrateView(material); private envelopes = new EnvelopeView(material); private campaign = new CampaignView(material); private hands = new HandsView(material); private boat = new BoatView(material); private myDrone = droneMesh(material, false); private copDrone = droneMesh(material, true);
  private ghostMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.45, depthWrite: false }); private interiors: Interiors; private hud: Hud; private hudAt = 0; private saveAt = 30; private city: THREE.Group; readonly shadows: SunShadows;
  constructor(sim: Sim) {
    this.panel = new Panel($('panel'), () => grab(), ok => audio.play(ok ? 'pickup' : 'deny'));
    this.game = new Game(sim, {
      sfx: (n, v, on) => audio.play(n, v, on), toast, flash: () => { const f = $('flash'); f.style.opacity = '1'; setTimeout(() => { f.style.opacity = '0'; }, 60); }, strike: () => this.hands.strike(), reach: door => this.hands.reach(door),
      talk: a => this.show(() => this.screens.talk(a)), rack: f => this.show(() => this.screens.rack(f)), door: d => this.show(() => this.screens.door(d)), lift: l => this.show(() => this.screens.lift(l)), trunk: () => this.show(() => this.screens.trunk()), van: id => this.show(() => openVan(this.game, this.panel, id)), tv: () => this.show(() => this.screens.tv()), online: () => this.show(() => this.screens.phone('Online')),
      fade: t => { const f = $('fade'); f.textContent = t; f.style.opacity = '1'; setTimeout(() => { f.style.opacity = '0'; }, 1700); }, save: () => this.save(),
      mini: x => { const e = $('minigame'); held.clear(); e.replaceChildren(); e.hidden = !x; x?.mount(e); if (x && dexterity(this.game.sim) < 1) { const n = document.createElement('div'); n.className = 'ui-hint shaky'; n.textContent = "You're tired and your hands shake. This is harder than it should be."; e.append(n); } },
    });
    const glass = new Glass(3000); this.city = buildCity(this.game.city, material, this.game.walls, glass);
    const doors = new Doors(this.game.city, material, this.game.walls, glass);
    this.interiors = new Interiors(this.game.city, material, this.game.walls, doors, { owned: p => this.game.sim.bizAt(p)?.status === 'owned', arrive: (n, l, s) => this.game.arrive(n, l, s), leave: n => this.game.leave(n) });
    this.game.glass = glass; this.game.start(doors, this.interiors); this.game.syncRooms(true);
    this.map = new CityMap(this.game.city); this.hud = new Hud(this.map);
    this.screens = new Screens(this.game, this.panel, this.map, { restart: () => { this.save(); location.reload(); }, setLines: n => { psx.lines = n; resize(); }, lines: () => psx.lines, mute: () => audio.muted, shadows: () => options.shadows, setShadows: on => { options.shadows = this.shadows.on = on; keep(); } });
    this.screens.toggleSound = () => { audio.muted = !audio.muted; };
    this.ghostRoom = new RoomView(this.ghostMat);
    this.shadows = new SunShadows(this.city, this.interiors.group, uniforms.uTex); this.shadows.on = options.shadows;
    camera.clear(); camera.add(this.hands.group);
    this.scene.add(this.city, this.interiors.group, doors.group, this.people.group, this.cars.group, this.rooms.mesh, this.crates.mesh, this.campaign.mesh, this.envelopes.group, this.ghostRoom.mesh, this.myDrone, this.copDrone, this.boat.mesh, camera);
  }
  show(f: () => void) { release(); f(); }
  save() { store.set(JSON.stringify(this.game.snapshot())); }
  dispose() { this.shadows.dispose(); this.scene.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose(); }); }

  step(dt: number) {
    const k = (a: string, b = '') => (held.has(a) || held.has(b) ? 1 : 0);
    const i: Input = { x: k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'), z: k('KeyS', 'ArrowDown') - k('KeyW', 'ArrowUp'), run: held.has('ShiftLeft'), jump: held.has('Space'), brake: held.has('Space'), up: k('Space') - k('KeyC'), crouch: held.has('KeyC') };
    this.game.update(dt, i); if (held.has('Mouse0')) this.game.hold();
    audio.ambience({ speed: this.game.driving?.speed ?? 0, night: uniforms.uNight.value, drone: this.game.drone.on, driving: !!this.game.driving?.stolen, skid: this.game.driving?.skid ?? 0, indoors: !!this.game.roomAt(this.game.player.x, this.game.player.z, this.game.player.y), radio: this.game.radio });
    if ((this.saveAt -= dt) < 0) { this.saveAt = 30; this.save(); }
  }
  draw(dt: number, menu: number | null) {
    const g = this.game, p = g.player, s = g.sim.state, d = g.drone;
    setTimeOfDay(menu === null ? s.hour : 18.7); uniforms.uFogFar.value = VIEW * (d.on ? 1.25 : 1);
    camera.rotation.order = 'YXZ'; if (menu !== null || d.on || g.driving) plainLens(camera);
    if (menu !== null) { const a = menu * 0.05; camera.position.set(Math.cos(a) * 70, 26, Math.sin(a) * 70); camera.rotation.set(-0.22, Math.PI / 2 - a, 0); }
    else if (d.on) { camera.position.set(d.x, d.y, d.z); camera.rotation.set(d.pitch, d.yaw, 0); }
    else if (g.driving) driveCamera(g, camera, dt);
    else walkCamera(g, camera);
    camera.updateMatrixWorld();
    // Blocks past the fog are skipped before three.js looks at them.
    const far = uniforms.uFogFar.value * 1.05, eye = camera.position;
    cullCity(this.city, eye, far);
    const bodies: Body[] = g.crowd.list.filter(a => (a.x - eye.x) ** 2 + (a.z - eye.z) ** 2 < 110 * 110);
    for (const a of g.crowd.list) a.indoors = !!a.nest || a.floor !== null || a.kind === 'clerk' || (!!a.visit && !!this.interiors.at(a.x, a.z));
    if (d.on) bodies.push(Object.assign(this.self, { x: p.x, y: p.y, z: p.z, yaw: p.yaw, wears: outfit(me(g.sim)) }));
    this.people.update(bodies, camera, dt); g.traffic.hinges(dt); this.cars.update(g.traffic, camera, far, uniforms.uNight.value, g.lastCar, s.trunk.length, g.wanted > 0);
    this.rooms.update(g.city, s.furn, lot => { const b = g.sim.bizAt(lot); return b ? Object.values(b.store).reduce((a, c) => a + c, 0) : 0; }, lot => builtSoFar(g.sim, lot));
    this.crates.update(s.crates); this.envelopes.update(g); this.campaign.update(g.sim, eye); this.boat.update(g.sim, dt);
    this.ghostRoom.mesh.visible = !!g.ghost; if (g.ghost) { this.ghostRoom.update(g.city, [g.ghost], () => 0); this.ghostMat.color.setHex(g.ghostOk ? 0x70ff90 : 0xff5040); }
    this.myDrone.visible = false; this.copDrone.visible = g.police.on; this.copDrone.position.set(g.police.x, g.police.y, g.police.z); this.copDrone.rotation.y = g.police.yaw;
    this.hands.dress(me(g.sim)); this.hands.update(dt, s.hand, g.weapon, inSlot(g.sim, g.weapon), p, g.body, !!g.driving || d.on || menu !== null);
    const lit = this.interiors.lit; lightRooms(lit?.lamps ?? [], p, !!lit?.inside && !d.on, lit?.high ?? 0, lit?.tall ?? 3, dt);
    psx.render(this.scene, camera, () => this.shadows.update(psx.gl, eye, lit?.inside ? lit.lot : null));
    if (menu === null && (this.hudAt -= dt) <= 0) { this.hudAt = 0.1; this.hud.update(g); }
  }
}

/** The player as others see them, in whatever they have on. */
function outfit({ worn }: Self): Body['wears'] {
  const top = piece(worn.top ?? 'tee'), suit = worn.top === 'suit', cut = { tee: 'tee', knockoff: 'tee', hoodie: 'hoodie', track: 'track', leather: 'jacket', puffer: 'puffer', suit: 'suit' } as const;
  return { top: cut[worn.top as keyof typeof cut] ?? 'tee', topColor: top.color, shoes: piece(worn.shoes ?? 'worn').color, hat: 'none', ...(suit ? { bottom: 'slacks', bottomColor: top.color } : {}) };
}
function toast(text: string, tone: 'info' | 'good' | 'bad' = 'info') {
  const box = $('toasts'), d = document.createElement('div'); d.append(rich(text)); d.className = tone; box.append(d);
  while (box.children.length > 5) box.firstElementChild!.remove();
  setTimeout(() => d.remove(), 3500 + text.length * 35);
}
let session: Session, playing = false, last = performance.now(), menuT = 0, free = false;

function grab() { held.clear(); if (!playing || document.pointerLockElement === canvas) return; try { const r = canvas.requestPointerLock() as unknown as Promise<void> | undefined; r?.catch?.(() => { free = true; }); } catch { free = true; } }
function release() { held.clear(); if (document.pointerLockElement) document.exitPointerLock(); }
function resize() { psx.resize(innerWidth, innerHeight, camera); }
function begin(sim: Sim | null) {
  if (sim) {
    session.dispose(); session = new Session(sim);
    const kin = cousin(sim)!, bar = kin.lot;
    session.screens.mark(bar); toast(`Your cousin ${kin.first} runs ${sim.lotName(bar)}. It's marked on your map.`);
  }
  playing = true; $('menu').hidden = true; $('hud').hidden = false; audio.unlock(); grab(); session.save();
}

addEventListener('resize', resize);
document.addEventListener('pointerlockchange', () => { $('lock').hidden = document.pointerLockElement === canvas || !playing; });
document.addEventListener('pointerlockerror', () => { free = true; });
addEventListener('mousemove', e => {
  // If the browser refuses to capture the mouse, holding the button and dragging still works.
  if (!playing || session.panel.isOpen || (document.pointerLockElement !== canvas && !(free && e.buttons))) return;
  if (session.game.mini) { session.game.mini.game.move(e.movementX, e.movementY); return; }
  const o = session.game.drone.on ? session.game.drone : session.game.player;
  o.yaw -= clamp(e.movementX, -200, 200) * 0.0023; o.pitch = clamp(o.pitch - clamp(e.movementY, -200, 200) * 0.0023, -1.5, 1.5);
});
canvas.addEventListener('mousedown', e => {
  if (!playing || session.panel.isOpen) return;
  audio.unlock();
  if (document.pointerLockElement !== canvas) { grab(); if (!free) return; }
  if (e.button === 0) { if (session.game.mini) session.game.mini.game.key('Mouse0', true); else { session.game.attack(); held.add('Mouse0'); } }
});
addEventListener('keydown', e => {
  if (!playing) return;
  const g = session.game, open = session.panel.isOpen;
  if (['Tab', 'Space', 'ArrowUp', 'ArrowDown'].includes(e.code) && !(open && e.code !== 'Tab')) e.preventDefault();
  if (e.repeat) return;
  if (open) { if (['Escape', 'Tab', 'KeyM'].includes(e.code)) { e.preventDefault(); session.panel.close(); } return; }
  if (g.mini) { if (e.code === 'Escape') g.endMini('quit'); else g.mini.game.key(e.code, true); return; }
  held.add(e.code);
  switch (e.code) {
    case 'KeyE': g.use(); break; case 'KeyX': g.useAlt(); break; case 'KeyG': g.toss(0.5); break; case 'KeyR': g.turn = (g.turn + 1) % 4; break; case 'KeyF': g.toggleDrone(); break;
    case 'KeyV': g.say(g.sim.pocketHeld()); break; case 'KeyQ': g.say(g.sim.eat()); break;
    case 'Digit1': g.weapon = 0; break; case 'Digit2': g.draw(1); break; case 'Digit3': g.draw(2); break;
    case 'KeyT': if (g.driving) { g.radio = (g.radio + 1) % (RADIO_STATIONS.length + 1); toast(g.radio ? RADIO_STATIONS[g.radio - 1] : 'Radio off'); } break;
    case 'Tab': session.show(() => session.screens.phone()); break; case 'KeyM': session.show(() => session.screens.phone('Map')); break;
    default: for (const f of PLAYS) if (f.key?.(g, e.code)) break;
  }
});
addEventListener('keyup', e => { held.delete(e.code); if (playing) session.game.mini?.game.key(e.code, false); });
addEventListener('mouseup', e => { if (e.button === 0) held.delete('Mouse0'); if (playing && e.button === 0) session.game.mini?.game.key('Mouse0', false); });
addEventListener('blur', () => held.clear());
addEventListener('pagehide', () => { if (playing) session.save(); });

function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (playing && !session.panel.isOpen) session.step(dt); else if (playing) session.game.crowd.greet(dt); else { menuT += dt; session.game.crowd.update(dt); session.game.traffic.update(dt); }
  session.draw(dt, playing ? null : menuT);
  requestAnimationFrame(frame);
}

let saved: State | null = null;
try { const t = store.get(); if (t) { const s = JSON.parse(t) as State; if (s.version === 4) saved = s; } } catch { saved = null; }
const words = 'brick,neon,harbor,static,copper,velvet,concrete,midnight,rust,signal'.split(',');
const reroll = () => { $<HTMLInputElement>('seed').value = `${words[Math.floor(Math.random() * words.length)]}-${Math.floor(Math.random() * 900 + 100)}`; };
reroll();
session = new Session(saved ? new Sim(saved) : new Sim(hashSeed($<HTMLInputElement>('seed').value)));
$('continue').hidden = !saved;
$('continue').onclick = () => begin(null);
// The new game wizard: a city, the player's past, and how hard an arrest hits.
const picker = startPicker({ city: $('pickCity'), from: $('pickFrom'), past: $('pickPast') }); $('surprise').onclick = () => { reroll(); picker.surprise(); };
for (const [k, a] of Object.entries(ARRESTS)) {
  const l = document.createElement('label'), i = document.createElement('input'), t = document.createElement('span'), b = document.createElement('b'), n = document.createElement('small');
  i.type = 'radio'; i.name = 'arrest'; i.value = k; i.checked = k === 'medium'; b.textContent = a.name; n.textContent = `${a.note} Held for ${a.hours} hours.`; t.append(b, n); l.append(i, t); $('arrests').append(l);
}
const wizard = (open: boolean) => { $('setup').hidden = !open; $('menu').classList.toggle('setting', open); $('overwrite').hidden = !saved; $(open ? 'begin' : 'new').focus(); };
$('new').onclick = () => wizard(true); $('back').onclick = () => wizard(false); $('reroll').onclick = reroll;
addEventListener('keydown', e => { if (!playing && e.code === 'Escape' && !$('setup').hidden) wizard(false); });
$('setup').onsubmit = e => {
  e.preventDefault(); const sim = new Sim(hashSeed($<HTMLInputElement>('seed').value.trim() || 'justle'), picker.read());
  me(sim).arrest = document.querySelector<HTMLInputElement>('#arrests input:checked')!.value as ArrestLevel; wizard(false); begin(sim);
};
resize(); requestAnimationFrame(frame);
// For automated play-tests.
Object.assign(window, { justle: { get session() { return session; }, camera, psx, held, planOf } });
