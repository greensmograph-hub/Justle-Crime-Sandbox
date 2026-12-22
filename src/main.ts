import * as THREE from 'three';
import './style.css';
import { RADIO_STATIONS, createAudio } from './audio';
import { clamp, hashSeed } from './core/rng';
import { Game, type Input } from './game/game';
import { Interiors } from './game/interiors';
import { buildCity } from './render/cityMesh';
import { Doors } from './render/doors';
import { lotOf } from './world/city';
import { planOf } from './world/interior';
import { CarView, CrateView, HandsView, PeopleView, RoomView, droneMesh } from './render/dynamic';
import { PsxRenderer, setTimeOfDay, uniforms, worldMaterial } from './render/psx';
import { ITEMS } from './sim/data';
import { GOALS, Sim, money, type State } from './sim/sim';
import { CityMap } from './ui/map';
import { Panel } from './ui/panel';
import { Screens } from './ui/screens';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const SAVE = 'justle-save-5', store = { get: () => { try { return localStorage.getItem(SAVE); } catch { return null; } }, set: (v: string) => { try { localStorage.setItem(SAVE, v); } catch { /* private mode: play on without saving */ } } };
const canvas = $<HTMLCanvasElement>('view'), psx = new PsxRenderer(canvas), camera = new THREE.PerspectiveCamera(72, 1, 0.06, 400), audio = createAudio(), material = worldMaterial();
const held = new Set<string>();
const VIEW = 150;

/** Everything that belongs to one city. Thrown away when you start another. */
class Session {
  readonly game: Game; readonly map: CityMap; readonly screens: Screens; readonly panel: Panel;
  private scene = new THREE.Scene(); private people = new PeopleView(material); private cars = new CarView(material); private rooms = new RoomView(material); private ghostRoom: RoomView;
  private crates = new CrateView(material); private hands = new HandsView(material); private myDrone = droneMesh(material, false); private copDrone = droneMesh(material, true);
  private ghostMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.45, depthWrite: false }); private interiors: Interiors; private hudAt = 0; private saveAt = 30; private city: THREE.Group;
  constructor(sim: Sim) {
    this.panel = new Panel($('panel'), () => grab(), ok => audio.play(ok ? 'pickup' : 'deny'));
    this.game = new Game(sim, {
      sfx: (n, v, on) => audio.play(n, v, on), toast, flash: () => { const f = $('flash'); f.style.opacity = '.45'; setTimeout(() => { f.style.opacity = '0'; }, 60); }, strike: () => this.hands.strike(),
      talk: a => this.show(() => this.screens.talk(a)), rack: f => this.show(() => this.screens.rack(f)), door: d => this.show(() => this.screens.door(d)), lift: l => this.show(() => this.screens.lift(l)), trunk: () => this.show(() => this.screens.trunk()), tv: () => this.show(() => this.screens.tv()), online: () => this.show(() => this.screens.phone('Online')),
      fade: t => { const f = $('fade'); f.textContent = t; f.style.opacity = '1'; setTimeout(() => { f.style.opacity = '0'; }, 1700); }, save: () => this.save(),
    });
    this.city = buildCity(this.game.city, material, this.game.walls);
    const doors = new Doors(this.game.city, material, this.game.walls);
    this.interiors = new Interiors(this.game.city, material, this.game.walls, doors, { owned: p => this.game.sim.bizAt(p)?.status === 'owned', arrive: (n, l, s) => this.game.arrive(n, l, s), leave: n => this.game.leave(n) });
    this.game.start(doors, this.interiors); this.game.syncRooms(true);
    this.map = new CityMap(this.game.city);
    this.screens = new Screens(this.game, this.panel, this.map, { restart: () => { this.save(); location.reload(); }, setLines: n => { psx.lines = n; resize(); }, lines: () => psx.lines, mute: () => audio.muted });
    this.screens.toggleSound = () => { audio.muted = !audio.muted; };
    this.ghostRoom = new RoomView(this.ghostMat);
    camera.clear(); camera.add(this.hands.group);
    this.scene.add(this.city, this.interiors.group, doors.mesh, this.people.group, this.cars.mesh, this.rooms.mesh, this.crates.mesh, this.ghostRoom.mesh, this.myDrone, this.copDrone, camera);
  }
  show(f: () => void) { release(); f(); }
  save() { store.set(JSON.stringify(this.game.snapshot())); }
  dispose() { this.scene.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose(); }); }

  step(dt: number) {
    const k = (a: string, b = '') => (held.has(a) || held.has(b) ? 1 : 0);
    const i: Input = { x: k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'), z: k('KeyS', 'ArrowDown') - k('KeyW', 'ArrowUp'), run: held.has('ShiftLeft'), jump: held.has('Space'), brake: held.has('Space'), up: k('Space') - k('KeyC') };
    this.game.update(dt, i);
    audio.ambience({ speed: this.game.driving?.speed ?? 0, night: uniforms.uNight.value, drone: this.game.drone.on, driving: !!this.game.driving, indoors: !!this.game.roomAt(this.game.player.x, this.game.player.z, this.game.player.y), radio: this.game.radio });
    if ((this.saveAt -= dt) < 0) { this.saveAt = 30; this.save(); }
  }
  draw(dt: number, menu: number | null) {
    const g = this.game, p = g.player, s = g.sim.state, d = g.drone;
    setTimeOfDay(menu === null ? s.hour : 18.7); uniforms.uFogFar.value = VIEW * (d.on ? 1.25 : 1);
    camera.rotation.order = 'YXZ';
    if (menu !== null) { const a = menu * 0.05; camera.position.set(Math.cos(a) * 70, 26, Math.sin(a) * 70); camera.rotation.set(-0.22, Math.PI / 2 - a, 0); }
    else if (d.on) { camera.position.set(d.x, d.y, d.z); camera.rotation.set(d.pitch, d.yaw, 0); }
    else if (g.driving) { const c = g.driving; camera.position.set(c.x - Math.cos(c.yaw) * 0.35, 1.24, c.z + Math.sin(c.yaw) * 0.35); camera.rotation.set(p.pitch, p.yaw, 0); }
    else { camera.position.set(p.x, p.y + p.lag + 1.6 + Math.sin(p.bob * 2) * 0.025, p.z); camera.rotation.set(p.pitch, p.yaw, 0); }
    camera.updateMatrixWorld();
    // Blocks past the fog are skipped before three.js looks at them.
    const far = uniforms.uFogFar.value * 1.05, eye = camera.position;
    for (const m of this.city.children) if (m instanceof THREE.Mesh && m.frustumCulled && m.geometry.boundingSphere) { const b = m.geometry.boundingSphere; m.visible = Math.hypot(b.center.x - eye.x, b.center.z - eye.z) - b.radius < far; }
    const bodies = g.crowd.list.filter(a => (a.x - eye.x) ** 2 + (a.z - eye.z) ** 2 < 110 * 110);
    if (d.on) bodies.push({ x: p.x, y: p.y, z: p.z, yaw: p.yaw, look: { skin: 0xc89068, hair: 0x1c1814, top: 0x3a4a5c, legs: 0x2c3446 }, walk: 0, swing: 0, down: 0 } as (typeof bodies)[number]);
    this.people.update(bodies); this.cars.update(g.traffic.cars, eye.x, eye.z, far);
    this.rooms.update(g.city, s.furn, lot => { const b = g.sim.bizAt(lot); return b ? Object.values(b.store).reduce((a, c) => a + c, 0) : 0; });
    this.crates.update(s.crates);
    this.ghostRoom.mesh.visible = !!g.ghost; if (g.ghost) { this.ghostRoom.update(g.city, [g.ghost], () => 0); this.ghostMat.color.setHex(g.ghostOk ? 0x70ff90 : 0xff5040); }
    this.myDrone.visible = false; this.copDrone.visible = g.police.on; this.copDrone.position.set(g.police.x, g.police.y, g.police.z); this.copDrone.rotation.y = g.police.yaw;
    this.hands.update(dt, s.hand, g.weapon, p.bob, !!g.driving || d.on || menu !== null);
    psx.render(this.scene, camera);
    if (menu === null && (this.hudAt -= dt) <= 0) { this.hudAt = 0.1; this.hud(); }
  }
  private set(id: string, t: string) { const e = $(id); if (e.textContent !== t) e.textContent = t; }
  private hud() {
    const g = this.game, s = g.sim.state, c = g.corner(), f = g.sim.control(c.id), h = Math.floor(s.hour), min = Math.floor((s.hour % 1) * 6) * 10, date = new Date(Date.UTC(1999, 9, 7 + s.day));
    this.set('clock', `${date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })}, ${h % 12 || 12}:${String(min).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`);
    this.set('place', `${c.name}, ${g.city.districts[c.district].name}`); this.set('turf', f === 0 ? 'Your corner' : f < 0 ? 'Open turf' : `${g.sim.factionName(f)} turf`);
    this.set('dirty', money(s.dirty)); this.set('bank', `${money(s.bank)} in the bank`);
    const goal = GOALS[s.goal]; this.set('goalText', goal?.text ?? ''); this.set('goalHint', goal?.hint ?? '');
    ($('health').firstElementChild as HTMLElement).style.width = `${clamp(s.health, 0, 100)}%`;
    const pocket = Object.entries(s.bag).filter(e => e[1]).map(e => `${e[1]} ${ITEMS[e[0] as keyof typeof ITEMS].name.toLowerCase()}`).join(', ');
    this.set('held', [s.hand ? `Carrying ${g.sim.heldName(s.hand)}` : ['', 'Bat', `Pistol, ${s.weapons.ammo} rounds`][g.weapon], pocket && `Pockets: ${pocket}`].filter(Boolean).join(' · '));
    const heat = g.localHeat(); this.set('law', g.cuffing > 0.1 ? 'Being cuffed. Break away!' : g.wanted ? `Wanted ${'★'.repeat(g.wanted)}` : heat > 35 ? `Police heat is ${heat > 65 ? 'very high' : 'high'} here` : '');
    const w = s.raid ? { ...g.city.corners[g.city.lots[lotOf(s.raid.biz)].corner], label: `Raid at ${g.sim.lotName(s.raid.biz)}${s.raid.active ? '' : `, ${Math.ceil(s.raid.eta)}h`}` } : g.waypoint;
    this.set('way', w ? `${w.label}, ${Math.round(Math.hypot(w.x - g.player.x, w.z - g.player.z))} m` : '');
    this.map.mini($<HTMLCanvasElement>('mini'), g);
    const key = (k: string, t: string) => `<kbd>${k}</kbd>${t.replace(/[&<>]/g, x => `&#${x.charCodeAt(0)};`)}`;
    const t = g.target, html = g.picking ? `Picking the lock ${'▮'.repeat(Math.ceil(g.picking.t * 3))}` : g.drone.on ? `${key('F', 'Recall')} Battery ${Math.round(g.drone.power * 100)}%` : g.driving ? (Math.abs(g.driving.speed) < 2 ? key('E', 'Get out') : '')
      : g.ghost ? key('Click', g.ghostOk ? 'Place it here' : 'No room here') + `<small>${key('R', 'Turn it')}</small>` : t ? key('E', t.label) + (t.alt ? `<small>${key('X', t.alt.label)}</small>` : '') : s.hand ? key('G', 'Put down') + `<small>${key('Click', s.hand.furn ? 'Take it inside a place you own' : 'Throw')}</small>` : '';
    if ($('prompt').innerHTML !== html) $('prompt').innerHTML = html;
  }
}

function toast(text: string, tone: 'info' | 'good' | 'bad' = 'info') {
  const box = $('toasts'), d = document.createElement('div'); d.textContent = text; d.className = tone; box.append(d);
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
    const cousin = sim.state.biz.find(b => b.owner >= 0 && sim.state.people[b.owner].met)!;
    session.screens.mark(cousin.lot); toast(`Your cousin ${sim.state.people[cousin.owner].first} runs ${sim.lotName(cousin.lot)}. It's marked on your map.`);
  }
  playing = true; $('menu').hidden = true; $('hud').hidden = false; audio.unlock(); grab(); session.save();
}

addEventListener('resize', resize);
document.addEventListener('pointerlockchange', () => { $('lock').hidden = document.pointerLockElement === canvas || !playing; });
document.addEventListener('pointerlockerror', () => { free = true; });
addEventListener('mousemove', e => {
  // If the browser refuses to capture the mouse, holding the button and dragging still works.
  if (!playing || session.panel.isOpen || (document.pointerLockElement !== canvas && !(free && e.buttons))) return;
  const o = session.game.drone.on ? session.game.drone : session.game.player;
  o.yaw -= clamp(e.movementX, -200, 200) * 0.0023; o.pitch = clamp(o.pitch - clamp(e.movementY, -200, 200) * 0.0023, -1.5, 1.5);
});
canvas.addEventListener('mousedown', e => {
  if (!playing || session.panel.isOpen) return;
  audio.unlock();
  if (document.pointerLockElement !== canvas) { grab(); if (!free) return; }
  if (e.button === 0) session.game.attack();
});
addEventListener('keydown', e => {
  if (!playing) return;
  const g = session.game, open = session.panel.isOpen;
  if (['Tab', 'Space', 'ArrowUp', 'ArrowDown'].includes(e.code) && !(open && e.code !== 'Tab')) e.preventDefault();
  if (e.repeat) return;
  if (open) { if (['Escape', 'Tab', 'KeyM'].includes(e.code)) { e.preventDefault(); session.panel.close(); } return; }
  held.add(e.code);
  switch (e.code) {
    case 'KeyE': g.use(); break; case 'KeyX': g.useAlt(); break; case 'KeyG': g.toss(0.5); break; case 'KeyR': g.turn = (g.turn + 1) % 4; break; case 'KeyF': g.toggleDrone(); break;
    case 'KeyV': g.say(g.sim.pocketHeld()); break; case 'KeyQ': g.say(g.sim.eat()); break;
    case 'Digit1': g.weapon = 0; break; case 'Digit2': if (g.sim.state.weapons.bat) g.weapon = 1; break; case 'Digit3': if (g.sim.state.weapons.pistol) g.weapon = 2; break;
    case 'KeyT': if (g.driving) { g.radio = (g.radio + 1) % (RADIO_STATIONS.length + 1); toast(g.radio ? RADIO_STATIONS[g.radio - 1] : 'Radio off'); } break;
    case 'Tab': session.show(() => session.screens.phone()); break; case 'KeyM': session.show(() => session.screens.phone('Map')); break;
  }
});
addEventListener('keyup', e => held.delete(e.code));
addEventListener('blur', () => held.clear());
addEventListener('pagehide', () => { if (playing) session.save(); });

function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (playing && !session.panel.isOpen) session.step(dt); else if (!playing) { menuT += dt; session.game.crowd.update(dt); session.game.traffic.update(dt); }
  session.draw(dt, playing ? null : menuT);
  requestAnimationFrame(frame);
}

let saved: State | null = null;
try { const t = store.get(); if (t) { const s = JSON.parse(t) as State; if (s.version === 5) saved = s; } } catch { saved = null; }
const words = 'brick,neon,harbor,static,copper,velvet,concrete,midnight,rust,signal'.split(',');
$<HTMLInputElement>('seed').value = `${words[Math.floor(Math.random() * words.length)]}-${Math.floor(Math.random() * 900 + 100)}`;
session = new Session(saved ? new Sim(saved) : new Sim(hashSeed($<HTMLInputElement>('seed').value)));
$('continue').hidden = !saved;
$('continue').onclick = () => begin(null);
$('new').onclick = () => begin(new Sim(hashSeed($<HTMLInputElement>('seed').value.trim() || 'justle')));
resize(); requestAnimationFrame(frame);
// For automated play-tests.
Object.assign(window, { justle: { get session() { return session; }, psx, held, planOf } });
