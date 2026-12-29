import { WeatherLook } from './render/weather';
import { CLEAR, forecast, weatherNow } from './sim/weather';
import { openCall } from './ui/scores';
import { CarLotView } from './render/carlots';
import { offerAt, open } from './sim/carlots';
import { of as dealt, offerFor, priced, site } from './sim/dealing';
import { unitOfCar } from './game/carlots';
import { carView } from './ui/carlots';
import { liftCars, storedCars } from './render/indoorCars';
import { DollyView } from './render/dolly';
import { StorageView } from './render/storage';
import { bossNow } from './sim/handover';
import { playTorch } from './ui/torch';
import { stageOf } from './sim/breaking';
import { eatAny } from './sim/street';
import { ChatterView } from './ui/chatter';
import { ballistic } from './game/ballistics';
import { TracerView } from './render/tracers';
import { FumesView } from './render/fumes';
import { clock } from './game/steam';
import { openRest } from './ui/rest';
import { sentenceScene } from './ui/prisonScene';
import { openShelf } from './ui/shelf';
import { popFound, searchBar } from './ui/search';
import { openCasherSafe, openGuard } from './ui/safe';
import { BankView } from './render/bankfx';
import { JuiceView } from './render/juice';
import { SecurityView } from './render/security';
import * as THREE from 'three';
import './style.css';
import { RADIO_STATIONS, carry, createAudio } from './audio';
import { clamp, hashSeed } from './core/rng';
import { driveCamera } from './game/drive';
import { bayCamera, closeUp, leaveBay } from './game/tune';
import { openWorkshop } from './ui/tune';
import { openCycles } from './ui/bicycles';
import { openVendor } from './ui/vendor';
import { gearPlay } from './game/gear';
import { grade } from './sim/tune';
import { PLAYS } from './game/features';
import { releaseIfUnread } from './game/prison';
import type { Car } from './game/traffic';
import { lostTires } from './sim/damage';
import { Game, type Input } from './game/game';
import { Ambience } from './game/ambience';
import { Interiors } from './game/interiors';
import { rideCamera } from './game/taxi';
import { plainLens, walkCamera } from './game/move';
import { AdvertView } from './render/adverts';
import { Signals } from './render/signals';
import { husksOf } from './render/cars';
import { bundles } from './game/stash';
import { WildView } from './render/wilds';
import { garagesOf } from './world/garage';
import { buildCity, cullCity, growCity, paintShops, visitCounty } from './render/cityMesh';
import { waterUniforms, type Waters } from './render/water';
import { wornAt } from './sim/decor';
import { coatKey, coatOf } from './sim/reno';
import { RenoView } from './render/reno';
import { emptyFlat, tidy } from './sim/landlord';
import { hurtIn, hurtKey } from './sim/repairs';
import { Doors } from './render/doors';
import { planOf } from './world/interior';
import { CURB } from './world/city';
import { inside, outFront } from './world/growth';
import { loadCars } from './render/carModels';
import { StripView } from './render/strip';
import { BreakerScene } from './render/breaker';
import { BreakerView } from './ui/strip';
import { PH, PW } from './game/strip';
import { GarageStage } from './render/garageStage';
import { RaceView } from './ui/race';
import { meetNoise } from './game/races';
import { racesPanel } from './ui/races';
import { flungBody, flungCamera } from './game/thrown';
import { riders } from './render/riders';
import { BicycleView } from './render/bicycles';
import { crankOf } from './game/bicycles';
import { SPECS } from './game/carPhysics';
import { CarView } from './render/cars';
import { AtmView } from './render/atm';
import { EnvelopeView } from './render/envelopes';
import { ArtView } from './render/art';
import { StashView } from './render/stash';
import { MarkerView } from './render/markers';
import { markers } from './game/features';
import { MeetingView, SitdownView } from './render/sitdown';
import { BoardView } from './render/board';
import { Glass } from './render/glass';
import { droneMesh } from './render/drones';
import { CampaignView } from './render/campaign';
import { BlockSceneView } from './render/blockScene';
import { CornerView } from './render/corners';
import { CrateView, RoomView } from './render/furniture';
import { dark } from './sim/lease';
import { HandsView } from './render/hands';
import { PeopleView, type Body } from './render/people';
import { TradesView } from './render/trades';
import { CreatureView } from './render/creatures';
import { DustView } from './render/dust';
import { DamageView } from './render/damageFx';
import { DirtView } from './render/dirt';
import { cycleTool, press, putAway, toolOut } from './game/dirt';
import { CleanView } from './render/cleanfx';
import { dirtDust, placeAt, swept } from './sim/dirt';
import { levelAt } from './world/interior';
import { neglected } from './world/rundown';
import { nameGangs } from './render/wardrobe';
import { CabView } from './render/cabin';
import { BoatView } from './render/smuggling';
import { SunShadows, lightRooms, useLamps } from './render/light';
import { outOfTown } from './world/country';
import { PsxRenderer, setTimeOfDay, uniforms, worldMaterial } from './render/psx';
import { portraits } from './render/portrait';
import { setPortraits } from './ui/talkwith';
import { inSlot } from './sim/arms';
import { builtSoFar } from './sim/upgrades';
import { dexterity, me, piece, type Self } from './sim/needs';
import { Sim, onStill, turf, type State } from './sim/sim';
import { cousin } from './sim/story';
import type { Check } from './tour/checks';
import { setScene, tourSim } from './tour/run';
import { RUN_SAVE, REAL_SAVE, saveSlot, TOUR_SAVE } from './tour/store';
import { SaveStore, type SaveSummary } from './sim/saves';
import { offered } from './game/scenarios';
import { pointTheWay, setScenarioStreet, setUpScenario, watchScenario } from './game/scenarios';
import { showRunEnd, showScenarioEnd, tellStory } from './ui/finale';
import { escapeScene } from './ui/escapeScene';
import { SlipView } from './render/slip';
import { SlipWindow } from './ui/slip';
import { money } from './core/money';
import { note } from './sim/notices';
import { advanceRun, beginRun, runLines, runOf, type Scenario } from './tour/scenarios';
import { Tour } from './tour/ui';
import { Hud } from './ui/hud';
import { loadPrefs, MainMenu, savePrefs, type SaveSlotView } from './ui/menu';
import { runOver } from './sim/endings';
import { dressTitle, keepTime } from './ui/title';
import BeatWorker from './beat.worker?worker&inline';
import { ExporterView } from './render/exporter';
import { CityMap } from './ui/map';
import { Panel } from './ui/panel';
import { openVan } from './ui/routes';
import { openTaxi } from './ui/taxi';
import { Screens } from './ui/screens';
import { rich } from './ui/tone';

/** How loud the car radio plays with each grade of sound system. */
const SOUND_UP = [1, 1.15, 1.35, 1.6];

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
/** A test tour game is saved under its own key. Once one has started, this page never writes the real save again: the only way back is a reload. */
let touring = false, inRun = false;
const saves = new SaveStore();
let activeSlotId: string | null = null;
let recoveredOnStart = false;
const BEFORE = () => `${saveSlot(touring, inRun)}-before-ending`;
const store = { keep: (v: string) => { try { localStorage.setItem(BEFORE(), v); } catch { /* private mode: there is no way back */ } }, kept: () => { try { return localStorage.getItem(BEFORE()); } catch { return null; } }, get: (key = saveSlot(touring, inRun)) => { try { return localStorage.getItem(key); } catch { return null; } }, set: (v: string) => { try { localStorage.setItem(saveSlot(touring, inRun), v); } catch { /* private mode: play on without saving */ } } };
const scenarioTitle = (s: State) => {
  const id = s.x?.scenario?.id;
  if (!id) return '';
  return offered(id)?.name ?? id;
};
const summaryOfSim = (sim: Sim): SaveSummary => ({
  day: sim.state.day,
  hour: sim.state.hour,
  cash: sim.state.dirty,
  bank: sim.state.bank,
  corners: sim.corners(0),
  total: turf(sim.city),
  seed: sim.state.seed,
  scenario: scenarioTitle(sim.state),
});
const summaryFromState = (s: State): SaveSummary => {
  const sim = new Sim(s);
  return summaryOfSim(sim);
};
const slotViews = (): SaveSlotView[] =>
  saves.list().map(m => ({ ...m, status: saves.status(m.id), hasBackup: saves.hasBackup(m.id) }));
/** Choices about the picture, kept apart from the saved game. */
const options = { shadows: true, chatter: true, newMenus: true, simpleWater: false }; try { Object.assign(options, JSON.parse(localStorage.getItem('justle-options') ?? '{}')); } catch { /* private mode */ }
const keep = () => { try { localStorage.setItem('justle-options', JSON.stringify(options)); } catch { /* private mode */ } };
const canvas = $<HTMLCanvasElement>('view'), psx = new PsxRenderer(canvas), camera = new THREE.PerspectiveCamera(72, 1, 0.06, 400), audio = createAudio(), material = worldMaterial();
setPortraits(portraits(psx.gl));
const held = new Set<string>(), carModels = await loadCars();
const VIEW = 150;

/** How hard the tires, or a bare rim, are scraping the road. */
const grind = (c: Car | null) => (c ? Math.max(c.skid, lostTires(c.harm) ? Math.min(0.7, Math.abs(c.speed) * 0.06) : 0) : 0);

/** Everything that belongs to one city. Thrown away when you start another. */
class Session {
  readonly game: Game; readonly ambience: Ambience; readonly map: CityMap; readonly screens: Screens; readonly panel: Panel;
  private scene = new THREE.Scene(); private people = new PeopleView(); private self: Body = { x: 0, y: 0, z: 0, yaw: 0, look: 4, kind: 'guard', walk: 0, swing: 0, down: 0 }; private tossed: Body = { ...this.self }; private cars = new CarView(carModels); private rooms = new RoomView(material); private ghostRoom: RoomView;
  private chatter = new ChatterView($('chatter'));
  private trades = new TradesView(material); private crates = new CrateView(material); private dollies = new DollyView(material); private storage = new StorageView(material); private bicycles = new BicycleView(material); private corners = new CornerView(material); private exporter = new ExporterView(material); private security = new SecurityView(material); private envelopes = new EnvelopeView(material); private atms = new AtmView(material); private art = new ArtView(material); private stash = new StashView(material); private markers = new MarkerView(); private sitdown = new SitdownView(material); private meeting = new MeetingView(material); private board = new BoardView(material); private campaign = new CampaignView(material); private hands = new HandsView(material); private boat = new BoatView(material); private creatures = new CreatureView(material); private cab = new CabView(material); private weather = new WeatherLook(); private dust = new DustView(); private dirt = new DirtView(); private wipes = new CleanView(); private banks = new BankView(material); private juice = new JuiceView(); private damage = new DamageView(); private reno = new RenoView(material); private carLots = new CarLotView(material, carModels); private tracers = new TracerView(() => [this.city, this.interiors.group]); private myDrone = droneMesh(material, false); private copDrone = droneMesh(material, true);
  private blocks!: BlockSceneView; private ghostMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.45, depthWrite: false }); private interiors: Interiors; private doors: Doors; private bodies: Body[] = []; private hud: Hud; private hudAt = 0; private faded = 0; private saveAt = 30; private city: THREE.Group; private adverts: AdvertView; private signals: Signals; readonly shadows: SunShadows; private fumes: FumesView; private wilds: WildView;
  constructor(sim: Sim) {
    this.panel = new Panel($('panel'), () => { leaveBay(this.game); grab(); }, ok => audio.play(ok ? 'pickup' : 'deny'), () => audio.play('click'));
    nameGangs(sim.city.gangs); racesPanel(this.panel);
    this.game = new Game(sim, {
      sfx: (n, v, on, at) => audio.play(n, v, on, at && this.ambience.hear(at, carry(n))), toast: (t, tone) => toast(t, tone, sim), flash: () => { const f = $('flash'); f.style.opacity = '1'; setTimeout(() => { f.style.opacity = '0'; }, 60); }, strike: () => this.hands.strike(), reach: door => this.hands.reach(door),
      talk: a => this.show(() => this.screens.talk(a)), rack: f => this.show(() => this.screens.rack(f)), door: d => this.show(() => this.screens.door(d)), lift: l => this.show(() => this.screens.lift(l)), trunk: () => this.show(() => this.screens.trunk()), van: id => this.show(() => openVan(this.game, this.panel, id)), tv: () => this.show(() => this.screens.tv()), online: () => this.show(() => this.screens.phone('Online')), computer: f => this.show(() => this.screens.computer(f)), rest: q => this.show(() => openRest(this.game, this.panel, q)),
      cycles: (lot, id) => this.show(() => openCycles(this.game, this.panel, lot, id)),
      vendor: kind => this.show(() => openVendor(this.game, this.panel, kind)),
      carlot: key => this.show(() => this.panel.open(() => carView(this.game, key))),
      taxi: () => this.show(() => openTaxi(this.game, this.panel)), workshop: (lot, says) => this.show(() => openWorkshop(this.game, this.panel, lot, says)),
      search: s => searchBar(s), found: took => popFound(took),
      shelf: q => this.show(() => openShelf(this.game, this.panel, q)),
      atm: () => this.show(() => this.screens.atm()), safe: lot => this.show(() => openCasherSafe(this.game, this.panel, lot)), guard: lot => this.show(() => openGuard(this.game, this.panel, lot)), call: id => this.show(() => openCall(this.game, this.panel, id)),
      fade: t => {
        // One thing to a line, the first in large letters, and longer on screen the more there is to read.
        const f = $('fade'), lines = t.split('\n').map((l, i) => { const p = document.createElement(i ? 'p' : 'b'); p.textContent = l; return p; }), box = document.createElement('div');
        box.append(...lines); f.replaceChildren(box); f.style.opacity = '1'; clearTimeout(this.faded); this.faded = window.setTimeout(() => { f.style.opacity = '0'; }, 1700 + 1400 * (lines.length - 1));
      }, save: () => this.save(), released: () => this.released(), keepCopy: () => {
        const snap = this.game.snapshot();
        if (!touring && !inRun && activeSlotId) saves.keepBeforeEnding(activeSlotId, snap, summaryOfSim(this.game.sim));
        else store.keep(JSON.stringify(snap));
      },
      mini: x => { const e = $('minigame'); held.clear(); e.replaceChildren(); e.hidden = !x; x?.mount(e); if (x && dexterity(this.game.sim) < 1) { const n = document.createElement('div'); n.className = 'ui-hint shaky'; n.textContent = "You're tired and your hands shake. This is harder than it should be."; e.append(n); } },
    });
    this.ambience = new Ambience(this.game, (n, v, on, at) => audio.play(n, v, on, this.ambience.hear(at, carry(n))));
    const glass = new Glass(3000); this.city = buildCity(this.game.city, material, this.game.walls, glass); this.adverts = new AdvertView(this.game.city); this.signals = new Signals(this.game.city); this.cars.husks = husksOf(this.game.city.props); this.cars.garages = garagesOf(this.game.city);
    this.fumes = new FumesView(this.game.city); this.wilds = new WildView(this.game.city, this.city.userData.hills); this.blocks = new BlockSceneView(material, this.city, this.fumes, this.game.city.seed);
    const doors = this.doors = new Doors(this.game.city, material, this.game.walls, glass);
    this.interiors = new Interiors(this.game.city, material, this.game.walls, doors, { owned: p => this.game.sim.bizAt(p)?.status === 'owned' || emptyFlat(this.game.sim, p), tidy: p => tidy(this.game.sim, p), swept: l => swept(this.game.sim, l), worn: p => wornAt(this.game.sim, p), coat: (p, side) => coatOf(this.game.sim, p, side), coatKey: p => coatKey(this.game.sim, p), hurt: l => hurtIn(this.game.sim, l), hurtKey: l => hurtKey(this.game.sim, l), wreck: q => stageOf(this.game.sim, q.site, q.id, q.i), arrive: (n, l, s) => this.game.arrive(n, l, s), leave: n => this.game.leave(n) });
    this.game.glass = glass; this.game.start(doors, this.interiors); this.game.syncRooms(true);
    this.map = new CityMap(this.game.city); this.hud = new Hud(this.map);
    this.screens = new Screens(this.game, this.panel, this.map, {
      restart: () => { this.save(true); location.reload(); },
      saveName: () => (!touring && !inRun && activeSlotId ? (saves.meta(activeSlotId)?.name ?? null) : null),
      saveNow: () => {
        if (touring || inRun) { this.save(true); return { ok: true, text: 'Tour state saved.' }; }
        const ok = this.save(true);
        return ok ? { ok: true, text: 'Game saved (with rolling backup).' } : { ok: false, text: 'Could not save right now.' };
      },
      saveCopy: () => {
        const snap = this.game.snapshot(), sum = summaryOfSim(this.game.sim);
        const base = (!touring && !inRun && activeSlotId ? saves.meta(activeSlotId)?.name : null) ?? `Day ${sum.day}`;
        const copyName = `${base} (Day ${sum.day} copy)`;
        const created = saves.create(copyName, snap, sum);
        return created ? { ok: true, text: `Saved a separate copy: "${created.name}".` } : { ok: false, text: 'Could not create copy.' };
      },
      renameSave: (name: string) => {
        if (!activeSlotId || touring || inRun) return { ok: false, text: 'No active save slot to rename.' };
        const trimmed = name.trim();
        if (!trimmed) return { ok: false, text: 'Enter a name first.' };
        return saves.rename(activeSlotId, trimmed) ? { ok: true, text: `Renamed save to "${trimmed}".` } : { ok: false, text: 'Could not rename save.' };
      },
      storageKind: () => (window.justleSaves ? 'disk' : 'browser'),
      setLines: n => { psx.lines = n; resize(); keepPrefs(); }, lines: () => psx.lines, mute: () => audio.muted, shadows: () => options.shadows, setShadows: on => { options.shadows = this.shadows.on = on; keep(); }, simpleWater: () => options.simpleWater, setSimpleWater: on => { options.simpleWater = on; waterUniforms.uSimple.value = on ? 1 : 0; keep(); }, chatter: () => options.chatter, setChatter: on => { options.chatter = on; keep(); }, newMenus: () => options.newMenus, setNewMenus: on => { options.newMenus = on; keep(); },
    });
    this.screens.toggleSound = () => { audio.muted = !audio.muted; keepPrefs(); };
    this.ghostRoom = new RoomView(this.ghostMat);
    this.shadows = new SunShadows(this.city, this.interiors.group, uniforms.uTex); this.shadows.on = options.shadows; waterUniforms.uSimple.value = options.simpleWater ? 1 : 0;
    camera.clear(); camera.add(this.hands.group);
    this.scene.add(this.city, this.adverts.mesh, this.signals.group, this.interiors.group, doors.group, this.people.group, this.trades.group, this.cars.group, this.rooms.mesh, this.crates.mesh, this.dollies.group, this.storage.group, this.bicycles.group, this.campaign.mesh, this.corners.mesh, this.blocks.group, this.exporter.mesh, this.envelopes.group, this.atms.group, this.art.group, this.stash.mesh, this.markers.group, this.sitdown.mesh, this.meeting.mesh, this.board.mesh, this.ghostRoom.mesh, this.security.group, this.myDrone, this.copDrone, this.boat.mesh, this.creatures.group, this.banks.group, this.juice.group, this.damage.mesh, this.reno.mesh, this.dirt.mesh, this.wipes.group, this.tracers.group, this.fumes.mesh, this.carLots.group, this.wilds.mesh, this.cab.mesh, this.dust.points, this.weather.mesh, camera);
  }
  /** A race in its own window, drawn before the city in the same frame. Made the first time there is one. */
  private strip: StripView | null = null;
  /** The same for a car being taken apart. */
  private breaker: BreakerScene | null = null;
  private drawBreaker(dt: number) { const m = this.game.mini?.game; if (!(m instanceof BreakerView)) return; (this.breaker ??= new BreakerScene(material, carModels)).draw(psx, m.scene, dt, m.picture, PW, PH); m.paint(this.breaker); }
  /** And the yard slipped across to get out of the country. */
  private yard: SlipView | null = null;
  private drawSlip(dt: number) { const m = this.game.mini?.game; if (!(m instanceof SlipWindow)) return; m.paint((this.yard ??= new SlipView(material)).draw(psx, m.slip, dt, m.picture, outfit(me(this.game.sim)), m.company)); }
  private drawRace(dt: number) { const m = this.game.mini?.game; if (!(m instanceof RaceView)) return; (this.strip ??= new StripView(material, carModels)).draw(psx, m.race, dt, m.picture, outfit(me(this.game.sim))); m.paint(); }
  /** The car in the garage set, while it is worked on there. Made the first time. */
  private garage: GarageStage | null = null;
  show(f: () => void) { release(); f(); }
  /** A scene over the whole screen is up, and nothing else is played until it is closed. */
  cutscene = false;
  /** Out of federal prison: the sentence, the years and what was waiting. */
  private released() {
    const r = this.game.sim.state.x.prison.last; if (!r) return;
    // Set first, so closing the phone does not grab the pointer over the scene.
    this.cutscene = true; this.panel.close(); release();
    sentenceScene(r, (n, v) => audio.play(n, v), () => { this.cutscene = false; grab(); });
  }
  /** Builds every shader in the city ahead of time, so nothing turns up late. Slow the first time on some graphics cards, the people's most of all. */
  prepare() { return psx.prepare(this.scene, camera, this.scene); }
  save(forceBackup = false): boolean {
    const snap = this.game.snapshot();
    if (touring || inRun) {
      store.set(JSON.stringify(snap));
      return true;
    }
    const sum = summaryOfSim(this.game.sim);
    if (!activeSlotId) {
      const created = saves.create(`Day ${sum.day}`, snap, sum);
      if (!created) return false;
      activeSlotId = created.id;
      return true;
    }
    return saves.save(activeSlotId, snap, sum, { forceBackup }).ok;
  }
  dispose() { this.shadows.dispose(); for (const w of this.city.userData.waters as Waters[]) w.dispose(); this.scene.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose(); }); }

  /** Puts up whatever the city has finished building since the last look, and takes the player out from inside it. */
  private grow() {
    for (const l of growCity(this.city)) {
      this.interiors.add(l); this.doors.build(l); this.map.add(l);
      const p = this.game.player; if (inside(l, p.x, p.z)) Object.assign(p, outFront(l), { y: CURB });
    }
  }
  private growAt = 0;
  step(dt: number) {
    const k = (a: string, b = '') => (held.has(a) || held.has(b) ? 1 : 0);
    const i: Input = { x: k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'), z: k('KeyS', 'ArrowDown') - k('KeyW', 'ArrowUp'), run: held.has('ShiftLeft'), aim: held.has('Mouse2'), jump: held.has('Space'), brake: held.has('Space'), up: k('Space') - k('KeyC'), crouch: held.has('KeyC') };
    press(this.game, held.has('Mouse0'), held.has('Mouse2')); this.game.update(dt, i); if ((this.growAt -= dt) <= 0) { this.growAt = 0.5; this.grow(); } if (held.has('Mouse0')) this.game.hold();
    audio.ambience({ speed: (this.game.driving ?? this.game.riding)?.speed ?? 0, night: uniforms.uNight.value, drone: this.game.drone.on, driving: !!this.game.driving?.stolen && !SPECS[this.game.driving.kind].pedal || !!this.game.riding, low: !!this.game.riding, skid: grind(this.game.driving), radio: this.game.radio, volume: SOUND_UP[grade(this.game.driving?.tune, 'sound')], race: this.game.mini?.game instanceof RaceView ? this.game.mini.game.noise : undefined, crowd: this.game.mini?.game instanceof RaceView ? this.game.mini.game.race.roar : meetNoise(this.game), ...this.listen(dt) });
    this.notify();
    if ((this.saveAt -= dt) < 0) { this.saveAt = 30; this.save(); }
  }
  /** From the player's own ears, the car they drive or the drone they fly, facing the way the picture does. */
  private listen(dt: number) {
    const g = this.game, p = g.player, c = g.driving ?? g.riding, d = g.drone, look = camera.getWorldDirection(this.look), flat = Math.hypot(look.x, look.z) > 0.01;
    const s = this.ambience.update(dt, d.on ? d : c ? { x: c.x, y: 1.2, z: c.z } : { x: p.x, y: p.y + g.body.eye, z: p.z }, flat ? look.x : -Math.sin(p.yaw), flat ? look.z : -Math.cos(p.yaw), uniforms.uNight.value);
    // A windscreen and a roof keep half of it out.
    return c && !d.on && !SPECS[c.kind].pedal ? { ...s, outside: { ...s.outside, gain: s.outside.gain * 0.5, hz: Math.min(1400, s.outside.hz) }, sources: s.sources.map(q => ({ ...q, heard: { ...q.heard, gain: q.heard.gain * 0.6, wet: q.heard.wet * 0.5, hz: Math.min(2600, q.heard.hz) } })) } : s;
  }
  private look = new THREE.Vector3();
  /** A beep from the pager when hackers get in, and a chirp when a render is paid. */
  private heard: { hack: number; renders: number } | null = null;
  /** The last day whose weather was told. */ private toldSky = 0;
  private notify() {
    const s = this.game.sim.state, now = { hack: s.x.hacking.log[0]?.at ?? 0, renders: s.stats.renders ?? 0 };
    if (this.heard && now.hack > this.heard.hack) audio.play('alert'); else if (this.heard && now.renders > this.heard.renders) audio.play('mail');
    this.heard = now;
    // The radio's word on the day, as it starts.
    if (s.day !== this.toldSky && s.hour >= 6) { if (this.toldSky) toast(`Weather today: ${forecast(s.seed, s.day)}`, undefined, this.game.sim); this.toldSky = s.day; }
  }
  draw(dt: number, menu: number | null) {
    const g = this.game, p = g.player, s = g.sim.state, d = g.drone; this.drawRace(dt); this.drawBreaker(dt); this.drawSlip(dt);
    setTimeOfDay(menu === null ? s.hour : 18.7); uniforms.uFogFar.value = VIEW * (d.on ? 1.25 : 1);
    camera.rotation.order = 'YXZ'; if (!g.bay || menu !== null) closeUp(camera); if (menu !== null || d.on || g.driving || g.riding) plainLens(camera);
    if (menu !== null) { const a = menu * 0.05; camera.position.set(Math.cos(a) * 70, 26, Math.sin(a) * 70); camera.rotation.set(-0.22, Math.PI / 2 - a, 0); }
    else if (d.on) { camera.position.set(d.x, d.y, d.z); camera.rotation.set(d.pitch, d.yaw, 0); }
    else if (g.flung) { plainLens(camera); flungCamera(g, camera, dt); }
    else if (g.bay) { bayCamera(g, camera, dt, this.panel.isOpen); }
    else if (g.driving) driveCamera(g, camera, dt);
    else if (g.riding) rideCamera(g, camera, dt);
    else walkCamera(g, camera);
    camera.updateMatrixWorld();
    if (this.weather.update(menu === null ? weatherNow(g.sim) : CLEAR, uniforms.uFogFar.value, camera.position, dt)) audio.play('thunder');
    // Blocks past the fog are skipped before three.js looks at them.
    const far = uniforms.uFogFar.value * 1.05, eye = camera.position;
    const away = outOfTown(g.city, eye.x); if (away) this.shadows.grow(visitCounty(this.city));
    cullCity(this.city, eye, far); for (const q of this.city.userData.blocks as THREE.Object3D[]) q.visible = g.wanted > 0; useLamps(away); paintShops(this.city, l => coatKey(g.sim, l), (l, side) => coatOf(g.sim, l, side)); this.adverts.update(g.sim); this.signals.update(g.traffic.clock); this.doors.cull(camera, far);
    this.wilds.update(eye, away, away ? [...s.crates.filter(c => c.furn === null && c.on === undefined), ...bundles(g)] : []);
    const bodies = this.bodies; bodies.length = 0;
    for (const a of g.crowd.list) {
      if ((a.x - eye.x) ** 2 + (a.z - eye.z) ** 2 < 110 * 110) bodies.push(a);
      a.indoors = !!a.nest || a.floor !== null || (a.kind === 'clerk' && !a.kept) || (!!a.visit && !!this.interiors.at(a.x, a.z));
    }
    if (d.on) bodies.push(Object.assign(this.self, { x: p.x, y: p.y, z: p.z, yaw: p.yaw, wears: outfit(me(g.sim)) }));
    riders(g.traffic.cars, g.driving, { wears: outfit(me(g.sim)) }, eye, bodies, c => crankOf(g, c));
    this.cab.update(g, bodies); if (g.flung) bodies.push(flungBody(g.flung, { wears: outfit(me(g.sim)) }, this.tossed));
    this.people.update(bodies, camera, dt); g.traffic.hinges(dt); this.cars.viewer = g.player; this.cars.indoors = [...this.interiors.cars(), ...liftCars(g.city, s.furn), ...storedCars(g.city, s.x.carstore.cars)]; this.cars.update(g.traffic, camera, far, uniforms.uNight.value, g.lastCar, s.trunk.length, g.wanted > 0);
    this.rooms.update(g.city, s.furn, lot => { const b = g.sim.bizAt(lot); return b ? Object.values(b.store).reduce((a, c) => a + c, 0) : 0; }, lot => builtSoFar(g.sim, lot));
    this.rooms.spin(dt, lot => dark(g.sim, lot));
    this.dollies.update(g, eye); this.trades.update(g, this.people.grips, eye); this.bicycles.update(g, camera, far); this.crates.update(s.crates, this.people.carried, [...this.dollies.crates, ...this.bicycles.crates]); this.envelopes.update(g); this.atms.update(g); this.storage.update(g); this.art.update(g); this.stash.update(g); this.markers.update(menu === null ? markers(g) : [], eye); this.sitdown.update(g); this.meeting.update(g); this.board.update(g.sim); this.campaign.update(g.sim, eye); this.corners.update(g.sim, eye); this.exporter.update(g, eye); this.carLots.dress(g.city, site(g.sim), dealt(g.sim).level, !!dealt(g.sim).gear.lights); this.carLots.update(g.city, g.traffic.cars, c => (c.sale ? offerAt(g.sim, c.sale.place, c.sale.slot).price : c.unit !== undefined ? priced(g.sim, unitOfCar(g, c)!) : me(g.sim).ride ? offerFor(me(g.sim).ride!, 'private') : 0), lot => open(g.sim, { lot }), eye, g.traffic.clock, dt); this.boat.update(g.sim, dt); this.creatures.update(g, eye, dt); this.security.update(g, dt); this.banks.update(g, camera, dt); this.juice.update(g, dt); this.damage.update(g, dt); this.reno.update(g); this.dirt.update(g, dt); this.wipes.update(g, psx.target.height);
    this.ghostRoom.mesh.visible = !!g.ghost; if (g.ghost) { this.ghostRoom.update(g.city, [g.ghost], () => 0, undefined, onStill([...s.furn, g.ghost], g.ghost) ? g.ghost : undefined); this.ghostMat.color.setHex(g.ghostOk ? 0x70ff90 : 0xff5040); this.ghostRoom.spin(dt); }
    this.myDrone.visible = false; this.copDrone.visible = g.police.on; this.copDrone.position.set(g.police.x, g.police.y, g.police.z); this.copDrone.rotation.y = g.police.yaw;
    // A scope fills the view and takes the hands' place. Otherwise the gun's own sights stand in for the dot.
    const scoped = g.ads > 0.85 && !!ballistic(inSlot(g.sim, g.weapon)).scope && menu === null && !g.fallen;
    document.body.classList.toggle('aiming', g.ads > 0.5); document.body.classList.toggle('scoped', scoped);
    this.hands.dress(me(g.sim)); this.hands.person(bossNow(g.sim)); this.hands.update(dt, s.hand, g.weapon, inSlot(g.sim, g.weapon), p, g.body, !!g.driving || !!g.riding || !!g.flung || d.on || !!g.fallen || !!g.bay || menu !== null || scoped, g.ads, this.dollies.bar, toolOut(g), camera);
    this.tracers.update(dt, g.rounds, g.shots, g.impacts, camera.position, out => this.hands.muzzle(out));
    this.blocks.update(g, eye, clock(), psx.target.height); this.fumes.update(eye, clock());
    const lit = this.interiors.lit; lightRooms(this.damage.lamps(g), p, !!lit?.inside && !d.on, lit?.high ?? 0, lit?.tall ?? 3, dt);
    const here = lit?.inside && !d.on && menu === null ? this.interiors.room(lit.lot.id, p.x, p.y, p.z) : null;
    const dustLevel = !here ? 0 : Math.max(!(here.room.place < 0 && swept(g.sim, lit!.lot.id)) && neglected(g.city, lit!.lot, here.room, q => g.sim.bizAt(q)?.status === 'owned' || tidy(g.sim, q)) ? 1 : 0, dirtDust(g.sim, placeAt(g.sim, lit!.lot.id, levelAt(g.player.y), here.room.place)));
    psx.dust = this.dust.update(eye, dustLevel, dt);
    const shop = menu === null && g.bay?.garage ? g.bay : null;
    if (shop) { psx.dust = 0; (this.garage ??= new GarageStage(material, carModels)).draw(psx, shop.car, shop.t, this.panel.isOpen); }
    else psx.render(this.scene, camera, () => this.shadows.update(psx.gl, eye, lit?.inside ? lit.lot : null));
    this.chatter.update(g, camera, canvas.getBoundingClientRect(), options.chatter && !shop && menu === null && !d.on && !scoped && !g.fallen && !!$('panel').hidden && !!$('minigame').hidden);
    if (menu === null && (this.hudAt -= dt) <= 0) { this.hudAt = 0.1; this.hud.update(g); }
  }
}

/** The player as others see them, in whatever they have on. */
function outfit({ worn }: Self): Body['wears'] {
  const top = piece(worn.top ?? 'tee'), suit = worn.top === 'suit', cut = { tee: 'tee', knockoff: 'tee', hoodie: 'hoodie', track: 'track', leather: 'leather', puffer: 'puffer', suit: 'suit' } as const;
  return { top: cut[worn.top as keyof typeof cut] ?? 'tee', topColor: top.color, shoes: piece(worn.shoes ?? 'worn').color, shoe: worn.shoes === 'loafers' ? 'loafer' : 'sneaker', hat: 'none', shades: 0, gloves: 0, mouth: 'none', watch: worn.watch ? piece(worn.watch).color : 0, bottom: suit ? 'slacks' : 'jeans', bottomColor: suit ? top.color : 0x2c3a55, neckwear: worn.chain ? 'chain' : 'none', neckColor: worn.chain ? piece(worn.chain).color : 0 };
}
function toast(text: string, tone: 'info' | 'good' | 'bad' = 'info', sim: Sim | undefined = session?.game.sim) {
  if (playing && sim) note(sim.state, text, tone);
  const box = $('toasts'), d = document.createElement('div'); d.append(rich(text)); d.className = tone; box.append(d);
  while (box.children.length > 5) box.firstElementChild!.remove();
  setTimeout(() => d.remove(), 3500 + text.length * 35);
}
let session: Session, ready = false, playing = false, last = performance.now(), menuT = 0, free = false;

function grab() { held.clear(); if (!playing || session.cutscene || document.pointerLockElement === canvas) return; try { const r = canvas.requestPointerLock() as unknown as Promise<void> | undefined; r?.catch?.(() => { free = true; }); } catch { free = true; } }
function keepPrefs() { savePrefs({ lines: psx.lines, sound: !audio.muted }); }
function release() { held.clear(); if (document.pointerLockElement) document.exitPointerLock(); }
function resize() { psx.resize(innerWidth, innerHeight, camera); }
function begin(sim: Sim | null, saveName?: string) {
  if (sim) {
    if (!touring && !inRun) {
      const sum = summaryOfSim(sim);
      const created = saves.create(saveName || `Day ${sum.day}`, sim.snapshot(), sum);
      activeSlotId = created?.id ?? null;
    }
    session.dispose(); $('notes').replaceChildren(); session = new Session(sim);
    setScenarioStreet(session.game);
    // In play first, so that what is said next is kept with the messages.
    enter();
    const kin = cousin(sim)!, bar = kin.lot;
    // A scenario has its own first thing to point the way to, so the bar is only named.
    if (!sim.state.x.scenario.id) session.screens.mark(bar);
    toast(`Your cousin ${kin.first} runs ${sim.lotName(bar)}. It's ${sim.state.x.scenario.id ? 'on your map' : 'marked on your map'}.`);
    toast('Need supplies? Order them on your computer at home: walk up to it and press E.');
    session.save(true);
  } else {
    enter();
    if (recoveredOnStart) {
      recoveredOnStart = false;
      toast('Recovered your game from the rolling backup after an unexpected shutdown.', 'good');
    }
  }
}
function loadSlot(id: string, useBackup = false): { ok: boolean; error?: string; recovered?: boolean } {
  const res = saves.load(id, { useBackup });
  if (!res) return { ok: false, error: 'This saved game could not be loaded (both primary and backup are unreadable).' };
  const alreadyLoaded = !useBackup && saved && activeSlotId === id && !touring && !inRun;
  touring = false; inRun = false; activeSlotId = id;
  if (!alreadyLoaded) {
    session.dispose(); $('notes').replaceChildren();
    session = new Session(new Sim(res.state));
  }
  enter();
  if (res.recovered) {
    toast(useBackup ? 'Loaded rolling backup copy.' : 'Recovered your game from the rolling backup after an unexpected shutdown.', 'good');
  }
  return { ok: true, recovered: res.recovered };
}
function enter() { playing = true; audio.menu(null); stopTime(); $('menu').hidden = true; $('hud').hidden = false; audio.unlock(); grab(); session.save(); }
/** A game that has ended: nothing more is played, and shutting the screen goes to the title. */
let ended: Session | null = null;
function finale() {
  if (ended === session) { location.reload(); return; }
  ended = session;
  const keptState = !touring && !inRun && activeSlotId ? saves.loadBeforeEnding(activeSlotId) : null;
  const keptRaw = !keptState ? store.kept() : null;
  session.save(true); session.game.endMini('quit'); session.panel.close(); release(); $('toasts').replaceChildren();
  const here = session, g = here.game, run = runOver(g.sim)!, x = g.sim.state.x.leaving;
  const restore = keptState && activeSlotId
    ? () => { playing = false; saves.save(activeSlotId!, keptState, summaryFromState(keptState), { forceBackup: true }); location.reload(); }
    : keptRaw ? () => { playing = false; store.set(keptRaw); location.reload(); } : undefined;
  // Not playing while it reloads, so the game that ended is not saved over the one being gone back to.
  const figures = () => showRunEnd(g, here.panel, () => location.reload(), restore);
  if (run.way !== 'abroad') return figures();
  here.cutscene = true;
  escapeScene({ by: x.route === 'ship' ? 'sea' : 'air', cash: money(run.money.carried ?? 0), with: run.with }, (n, v) => audio.play(n, v), () => { here.cutscene = false; figures(); });
}
/** Throws the street away and builds another, for the tour. */
function swap(sim: Sim) {
  // A run being left is saved first, under its own key.
  if (playing && inRun) session.save();
  touring = true; inRun = !!sim.state.x.trial.id;
  session.game.endMini('quit'); session.panel.close(); held.clear(); $('toasts').replaceChildren();
  session.dispose(); $('notes').replaceChildren(); session = new Session(sim);
}
function jump(c: Check) { swap(tourSim(c.go!)); setScene(session.game, c.go!); enter(); }
function startRun(s: Scenario) {
  const sim = tourSim(s.start); beginRun(sim, s); swap(sim); setScene(session.game, s.start); enter();
  toast(`${s.title}: ${s.goal.text.toLowerCase()}. F1 shows the tasks.`);
}
function carryOnRun() { const t = store.get(RUN_SAVE); if (!t) return; swap(new Sim(JSON.parse(t) as State)); enter(); }
/** Twice a second, ticks off the tasks of a scenario. */
/** The scene of handing it over, then straight back to the street as whoever took it. */
function stage() {
  const here = session, x = here.game.sim.state.x.handover; here.cutscene = true; here.panel.close(); release();
  playTorch(x.scene!, (n, v) => audio.play(n, v), () => { x.scene = null; here.cutscene = false; here.save(); grab(); });
}
let lookAt = 0;
function watchRun(dt: number) {
  if ((lookAt -= dt) > 0) return; lookAt = 0.5;
  const g = session.game;
  if (watchScenario(g.sim) === 'next') pointTheWay(g);
  // The end screen waits for a free moment, and stays owed until it has been seen.
  if (!g.mini && !g.fallen && !g.flung && !g.bay) {
    if (g.sim.state.x.scenario.show) session.show(() => showScenarioEnd(g, session.panel, () => { session.save(); location.reload(); }));
    else tellStory(g, f => session.show(f), session.panel);
  }
  if (!inRun) return;
  const met = advanceRun(session.game.sim);
  tour.progress(met);
}
function resumeTour() { const t = store.get(TOUR_SAVE); if (!t) return; swap(new Sim(JSON.parse(t) as State)); enter(); }

addEventListener('resize', resize);
document.addEventListener('pointerlockchange', () => { $('lock').hidden = document.pointerLockElement === canvas || !playing; });
document.addEventListener('pointerlockerror', () => { free = true; });
addEventListener('mousemove', e => {
  // If the browser refuses to capture the mouse, holding the button and dragging still works.
  if (!playing || session.panel.isOpen || tour.isOpen || (document.pointerLockElement !== canvas && !(free && e.buttons)) || session.game.fallen || session.game.flung) return;
  if (session.game.mini) { session.game.mini.game.move(e.movementX, e.movementY); return; }
  const o = session.game.drone.on ? session.game.drone : session.game.player;
  // A closer view turns more slowly, so a far target is no harder to stay on.
  const turn = 0.0023 * Math.min(1, camera.fov / 72);
  o.yaw -= clamp(e.movementX, -200, 200) * turn; o.pitch = clamp(o.pitch - clamp(e.movementY, -200, 200) * turn, -1.5, 1.5);
});
canvas.addEventListener('mousedown', e => {
  if (!playing || session.panel.isOpen) return;
  audio.unlock();
  if (document.pointerLockElement !== canvas) { grab(); if (!free) return; }
  if (e.button === 0) { if (session.game.mini) session.game.mini.game.key('Mouse0', true); else { session.game.attack(); held.add('Mouse0'); } }
  if (e.button === 2 && !session.game.mini) held.add('Mouse2');
});
// The right button aims, so it opens no menu over the game.
addEventListener('contextmenu', e => { if (playing && !session.panel.isOpen) e.preventDefault(); });
addEventListener('keydown', e => {
  // Letters typed into a text box are not controls.
  if (e.target instanceof HTMLInputElement && e.target.type === 'text') { if (e.code === 'Escape') session.panel.close(); return; }
  if (!ready || session.cutscene || tour.onKey(e) || !playing) return;
  const g = session.game, open = session.panel.isOpen;
  if (['Tab', 'Space', 'ArrowUp', 'ArrowDown'].includes(e.code) && !(open && e.code !== 'Tab')) e.preventDefault();
  if (e.repeat || g.fallen || g.flung) return;
  if (open) {
    const menus = options.newMenus;
    // In the new menus Esc steps back one screen, M goes to the map and the number keys pick a section.
    // In a conversation the numbers are the replies, Space finishes the line, and Esc puts a tab away before it leaves.
    if (session.panel.talking && /^Digit[1-9]$/.test(e.code)) { e.preventDefault(); session.panel.choose(Number(e.code.slice(5)) - 1); }
    else if (session.panel.talking && e.code === 'Space') { e.preventDefault(); session.panel.hurry(); }
    else if (session.panel.talking && e.code === 'Escape' && (session.panel.shutSheet() || session.panel.canBack)) { e.preventDefault(); if (session.panel.canBack) session.panel.back(); }
    else if (menus && e.code === 'Escape' && session.panel.canBack) { e.preventDefault(); session.panel.back(); }
    else if (menus && e.code === 'KeyM' && !session.screens.onMap && !g.mini && !g.bay) { e.preventDefault(); session.panel.close(); session.show(() => session.screens.phone('Map')); }
    else if (['Escape', 'Tab', 'KeyM'].includes(e.code)) { e.preventDefault(); session.panel.close(); }
    else if (menus && /^Digit[1-9]$/.test(e.code)) session.panel.jump(Number(e.code.slice(5)) - 1);
    return;
  }
  if (g.mini) { if (e.code === 'Escape') g.endMini('quit'); else g.mini.game.key(e.code, true); return; }
  held.add(e.code);
  switch (e.code) {
    case 'KeyE': g.use(); break; case 'KeyX': g.useAlt(); break; case 'KeyZ': g.useExtra(); break; case 'KeyG': g.toss(0.5); break; case 'KeyR': g.turn = (g.turn + 1) % 4; break; case 'KeyF': g.toggleDrone(); break;
    case 'KeyV': g.say(g.sim.pocketHeld()); break; case 'KeyQ': { const r = eatAny(g.sim); if (r.ok) g.sfx('chew'); g.say(r); break; }
    case 'KeyB': cycleTool(g); break;
    case 'Digit1': putAway(g); g.weapon = 0; break; case 'Digit2': g.draw(1); break; case 'Digit3': g.draw(2); break;
    case 'KeyT': if (g.driving && SPECS[g.driving.kind].pedal) break; if (g.driving || g.riding) { g.radio = (g.radio + 1) % (RADIO_STATIONS.length + 1); toast(g.radio ? RADIO_STATIONS[g.radio - 1] : 'Radio off'); } else gearPlay.key!(g, e.code); break;
    case 'Tab': session.show(() => session.screens.phone()); break; case 'KeyM': session.show(() => session.screens.phone('Map')); break;
    default: for (const f of PLAYS) if (f.key?.(g, e.code)) break;
  }
});
addEventListener('keyup', e => { held.delete(e.code); if (playing) session.game.mini?.game.key(e.code, false); });
addEventListener('mouseup', e => { if (e.button === 2) held.delete('Mouse2'); if (e.button === 0) held.delete('Mouse0'); if (playing && e.button === 0) session.game.mini?.game.key('Mouse0', false); });
addEventListener('blur', () => held.clear());
addEventListener('pagehide', () => { if (playing) session.save(); });

function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (playing && !session.cutscene && !tour.isOpen && session.game.sim.state.x.handover.scene) stage();
  // The game does not step while the phone is open, so a plea made from it is let out here, as a step would do.
  if (playing && session.panel.isOpen && !tour.isOpen && !session.cutscene && session.game.sim.state.x.prison.unread) releaseIfUnread(session.game);
  if (playing && !session.panel.isOpen && !tour.isOpen && !session.cutscene && !runOver(session.game.sim)) { session.step(dt); watchRun(dt); } else if (playing) session.game.crowd.greet(dt); else { menuT += dt; session.game.crowd.update(dt); session.game.traffic.update(dt); }
  if (playing && !session.panel.isOpen && !session.cutscene && runOver(session.game.sim)) finale();
  // A full screen scene hides the street, so it is not drawn.
  if (!session.cutscene) session.draw(dt, playing ? null : menuT);
  requestAnimationFrame(frame);
}

// Automatically migrate a legacy single-slot justle-save-4 into the multi-slot store on first launch.
saves.migrateLegacy(store.get(REAL_SAVE), summaryFromState);

let saved: State | null = null;
const latestSlot = saves.latest();
if (latestSlot) {
  const loaded = saves.load(latestSlot.id);
  if (loaded) {
    saved = loaded.state;
    activeSlotId = latestSlot.id;
    recoveredOnStart = loaded.recovered;
  }
}
const prefs = loadPrefs();
psx.lines = prefs.lines; audio.muted = !prefs.sound;
const title = $('menu').querySelector('h1')!; await dressTitle(title);
let stopTime = () => {};
// The desktop app may play at once. A browser holds sound back until the first click or key.
const beat = new BeatWorker();
beat.onmessage = (e: MessageEvent<Float32Array<ArrayBuffer>>) => { if (!playing) { audio.menu(e.data); stopTime = keepTime(title, () => audio.menuTime()); } beat.terminate(); };
audio.unlock();
for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => { if (!playing) audio.unlock(); });
/** Moves the loading bar on, and gives the page a chance to show it before the next piece of work holds everything up. */
function loading(done: number, text: string, seconds = 0.3) {
  const bar = $('loadBar').firstElementChild as HTMLElement;
  $('loadText').textContent = text; bar.style.transitionDuration = `${seconds}s`; bar.style.transform = `scaleX(${done})`;
  return new Promise(r => setTimeout(r, 60));
}
await loading(0.3, 'Building the city');
// A city to look at behind the menu: the saved one, or one nobody will play.
session = new Session(saved ? new Sim(saved) : new Sim(hashSeed(`justle-${Math.floor(Math.random() * 1000)}`)));
const tour = new Tour({
  jump, resume: resumeTour, playing: () => playing, touring: () => touring, say: text => toast(text),
  start: startRun, carryOn: carryOnRun,
  run: () => {
    const sim = session.game.sim, scenario = inRun ? runOf(sim) : undefined;
    return scenario ? { scenario, done: sim.state.x.trial.done, day: Math.floor((sim.now() - sim.state.x.trial.from) / 24) + 1, have: scenario.goal.have(sim), lines: runLines(sim) } : null;
  },
  shown: open => { if (open) release(); else grab(); },
  // Menu checks need the title screen. From inside a tour game that means saving and reloading.
  menu: part => { if (!playing) menu.show(part, true); else { session.save(); sessionStorage.setItem('justle-tour-menu', part); location.reload(); } },
  quit: () => { session.save(); location.reload(); },
});
const menu = new MainMenu($('menuBody'), {
  tour: () => tour.open(),
  saved: slotViews()[0] ?? null,
  saves: () => slotViews(),
  resume: () => {
    const first = slotViews()[0];
    if (first && first.id !== activeSlotId) loadSlot(first.id);
    else begin(null);
  },
  load: (id, useBackup) => loadSlot(id, useBackup),
  renameSave: (id, name) => saves.rename(id, name),
  deleteSave: id => {
    saves.remove(id);
    if (activeSlotId === id) { activeSlotId = null; saved = null; }
  },
  exportSave: id => saves.exportSlot(id),
  importSave: raw => saves.importSave(raw, summaryFromState),
  start: (seed, chosen, forTour, scenario, length, saveName) => { const sim = new Sim(hashSeed(seed), chosen); me(sim).arrest = chosen.arrest; setUpScenario(sim, scenario, length); if (forTour) touring = true; else { touring = false; inRun = false; } begin(sim, saveName); tour.drawCard(); },
  lines: () => psx.lines, setLines: n => { psx.lines = n; resize(); keepPrefs(); },
  sound: () => !audio.muted, setSound: on => { audio.muted = !on; keepPrefs(); },
});
const part = sessionStorage.getItem('justle-tour-menu'); if (part) { sessionStorage.removeItem('justle-tour-menu'); menu.show(part as 'options' | 'setup', true); }
resize();
await loading(0.4, 'Getting the people ready. The first time can take half a minute.');
// The bar creeps while the graphics card works, which gives no word of how far along it is. Should it never answer, the game starts anyway.
void loading(0.95, $('loadText').textContent!, 20);
try {
  await Promise.race([session.prepare(), new Promise(r => setTimeout(r, 90_000))]);
} catch (err) {
  console.error('Shader warm-up failed; continuing anyway:', err);
}
// One picture behind the bar, which builds whatever is left.
try {
  session.draw(0, menuT);
} catch (err) {
  console.error('Initial menu frame failed; continuing anyway:', err);
}
await loading(1, 'Ready');
ready = true; $('menu').classList.remove('loading'); $('menuBody').querySelector<HTMLElement>('[data-first]')?.focus(); last = performance.now(); requestAnimationFrame(frame);
// For automated play-tests.
Object.assign(window, { justle: { get session() { return session; }, camera, psx, held, planOf, audio } });
