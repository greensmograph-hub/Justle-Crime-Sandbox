/** The Jobs page of the new phone: a list, and beside it the one picked, laid out for its kind and how far along it is. */
import type { Game } from '../game/game';
import { BUST, claimBust, targetsAt, bustWhy } from '../sim/bust';
import { BANK_HOURS, HEIST, ITEMS } from '../sim/data';
import { away } from '../sim/crew';
import { EXPORT, clock, of as exporterOf, paintName, whereIs } from '../sim/exporter';
import { INTEL, banksOf, boxCount, hire, inBox, isFull, lootIn, type Hand } from '../sim/heist';
import { HOTEL, hotelPrice, quitHotel } from '../sim/hotels';
import { bigWhy, claimBig, rewardText, rewardsOf } from '../sim/missions';
import { PESTS, kindOfPlace, pestsOf, sendPestControl, takeCall } from '../sim/pests';
import { ROUGH, WORK, odds, oddsWord, refuses, send, worksOf } from '../sim/rough';
import { crewName, crewsHere } from '../sim/rivals';
import { money } from '../sim/sim';
import { DRY, buyerOf, dryBuyer, dryHeld } from '../sim/drybuyer';
import { PAINTS } from '../sim/tune';
import { knownCrew } from '../sim/unlocks';
import { SPECS, type CarKind } from '../game/carPhysics';
import { lotPoint, type Lot } from '../world/city';
import { el, press } from './hubdom';
import { left, payText, canSend, crewOn, SOON, type Entry, type Spot, type Stage } from './jobs';
import type { Action, Panel } from './panel';
import type { Level } from './stations';

/** What the player has picked on the pages here. Kept while the game is open, never saved. */
export interface Planning {
  /** Jobs they have said they will see to themselves. */ going: Set<string>; /** By job: whether a crew goes, and which one. */ choice: Record<string, { crew: boolean; who: number }>;
  heist: { target: number; loud: boolean; locked: boolean; notes: boolean };
}
export const freshPlanning = (): Planning => ({ going: new Set(), choice: {}, heist: { target: -1, loud: false, locked: false, notes: false } });

type Act = Action & { bad?: boolean };
const button = (panel: Panel, a: Act) => { const b = press(panel, a.bad ? 'act bad' : a.main && !a.off ? 'act main' : 'act', a.run, el('span', '', el('b', '', a.label), ...(a.note ? [el('small', '', a.note)] : []))); b.disabled = !!a.off; return b; };
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const fact = (label: string, value: string, tone: Level = 'you') => el('div', `fact ${tone}`, el('small', '', label), el('b', '', value));
const card = (level: Level, head: string, note: string) => el('div', `jobcard ${level}`, el('b', '', head), el('small', '', note));
function stages(at: Stage) {
  const step = (n: Stage, label: string) => el('span', n === at ? 'now' : (['plan', 'underway', 'done'].indexOf(n) < ['plan', 'underway', 'done'].indexOf(at) ? 'past' : ''), label);
  return el('div', 'stagebar', step('plan', '1. Plan'), step('underway', '2. Underway'), step('done', '3. Outcome'));
}
/** A step of a plan: a heading and a row of choices, one of them down. */
function step(panel: Panel, head: string, hint: string, choices: { label: string; note: string; on: boolean; off?: boolean; run: Action['run'] }[]) {
  return el('div', 'planstep', el('div', 'phead', el('b', '', head), el('small', '', hint)), el('div', 'picks', ...choices.map(c => { const b = press(panel, 'opt', c.run, el('b', '', c.label), el('small', '', c.note)); b.disabled = !!c.off; b.setAttribute('aria-pressed', String(c.on)); return b; })));
}
function pane(level: Level, emoji: string, title: string, status: string, at: Stage, strip: HTMLElement[], body: (Node | string)[], acts: Act[], panel: Panel) {
  return el('div', `inspect jobpane ${level}`, el('header', '', el('i', '', emoji), el('b', '', title), el('em', '', status)), stages(at), ...(strip.length ? [el('div', 'jobstrip', ...strip)] : []), el('div', 'jobbody', ...body), el('div', 'inacts', ...acts.map(a => button(panel, a))));
}
const markAct = (g: Game, to: Spot, label = '📍 Set marker on Map', main = true): Act => { const on = !!g.waypoint && g.waypoint.x === to.x && g.waypoint.z === to.z; return { label: on ? '📍 Marked ✓' : label, main, run: () => { g.waypoint = { ...to }; return 'Marked on your map.'; } }; };
const mapAct = (g: Game, to: Spot, open: () => void): Act => ({ label: 'Set & open Map', run: () => { g.waypoint = { ...to }; open(); } });

export interface JobDoors { openMap(): void }
/** The pane for one job. */
export function jobPane(g: Game, panel: Panel, plans: Planning, e: Entry, doors: JobDoors): HTMLElement {
  const { sim } = g, s = sim.state, w = e.work, to = e.at, mark = (main = true, label?: string): Act[] => (to ? [markAct(g, to, label, main), mapAct(g, to, doors.openMap)] : []);
  const time = (due: number) => fact('Time left', `${left(g, due)}h`, left(g, due) < SOON ? 'bad' : 'you'), pays = () => fact('Pays', payText(g, e), 'cash');
  const show = (strip: HTMLElement[], body: (Node | string)[], acts: Act[]) => pane(e.level, e.emoji, e.title, e.status, e.stage, strip, body, acts, panel);
  if (w.kind === 'errand') {
    const j = w.job, next = j.kind === 'deliver' ? 'Take the parcel to the door marked.' : j.kind === 'collect' ? 'Ask for the money at the counter.' : `You have ${sim.carrying(j.item)} of ${j.n} on you. Take them to ${s.people[j.giver].first}.`;
    return show([pays(), time(j.due), fact('Where', sim.directions(j.target)), fact('From', sim.name(s.people[j.giver]))], [card(e.level, 'Next', next)], mark());
  }
  if (w.kind === 'bust') {
    const j = w.bust, giver = s.people[j.giver], strip = [pays(), j.done ? fact('Time left', 'Done', 'cash') : time(j.due), fact('Target', sim.directions(j.lot)), fact('From', sim.name(giver))];
    if (j.done) return show(strip, [card('cash', `${sim.lotName(j.lot)} is wrecked`, j.hurt ? `Somebody got hurt, so ${giver.first} pays ${Math.round(BUST.hurt * 100)}%.` : `${giver.first} is waiting to hear.`)], [{ label: `Collect ${money(Math.round(j.pay * (j.hurt ? BUST.hurt : 1)))}`, main: true, run: () => { const r = claimBust(sim, j); if (r.ok) g.sfx('cash'); return r; } }, ...mark(false, `📍 Mark ${giver.first}`).slice(0, 1)]);
    const out = crewOn(g, j);
    if (out) return show(strip, [card('you', `👥 ${cap(crewName(sim, out))} is on it`, 'They do it overnight and tell you how it went.')], mark());
    if (plans.going.has(e.id)) return show(strip, [card('you', 'You are doing this one', `Smash the ${targetsAt(sim, j.lot)} before time runs out.`)], [...mark(true, '📍 Mark target'), { label: '← Change plan', run: () => { plans.going.delete(e.id); } }]);
    const crews = canSend(g, j) ? crewsHere(sim).filter(c => !c.hustle && knownCrew(sim, c.corner) && s.people[c.boss].met && worksOf(c).includes('bust')) : [];
    const pick = (plans.choice[e.id] ??= { crew: false, who: -1 }); if (!crews.length) pick.crew = false; if (pick.crew && !crews.some(c => c.corner === pick.who)) pick.who = (crews.find(c => !refuses(sim, c, 'bust')) ?? crews[0]).corner;
    const crew = crews.find(c => c.corner === pick.who), why = pick.crew && crew ? refuses(sim, crew, 'bust') : null;
    const body: Node[] = [step(panel, 'How do you want to hit it?', `Smash the ${targetsAt(sim, j.lot)}`, [
      { label: '🔨 Do it yourself', note: 'All the pay. Watch for police', on: !pick.crew, run: () => { pick.crew = false; } },
      { label: '👥 Send a corner crew', note: crews.length ? `${money(WORK.bust.cost)} up front, and they take a cut` : 'You know no crew that does this', on: pick.crew, off: !crews.length, run: () => { pick.crew = true; } }])];
    if (pick.crew && crew) body.push(step(panel, 'Which crew?', `You keep ${Math.round(ROUGH.share * 100)}%`, crews.map(c => { const no = refuses(sim, c, 'bust'); return { label: cap(crewName(sim, c)), note: no ?? `${oddsWord(odds(sim, c, 'bust', []))}`, on: c.corner === pick.who, run: () => { pick.who = c.corner; } }; })));
    else body.push(card('bank', 'Do not hurt anybody inside', `${bustWhy(j)} Hurt somebody and the pay is cut.`));
    const go: Act = pick.crew && crew ? { label: `Send ${crewName(sim, crew)}`, note: why ?? undefined, main: true, off: !!why, run: () => send(sim, crew, 'bust', 0, [], -1, `bust:${j.id}`) } : { label: 'Start & mark target', main: true, run: () => { plans.going.add(e.id); if (to) g.waypoint = { ...to }; return 'Marked on your map.'; } };
    return show(strip, body, [go]);
  }
  if (w.kind === 'pest') {
    const c = w.call, P = pestsOf(sim), days = c.due - s.day + 1, strip = [pays(), fact('Time left', `${days} ${days === 1 ? 'day' : 'days'}`, days <= 1 ? 'bad' : 'you'), fact('Where', sim.directions(c.place)), fact('Spray on you', String(s.bag.bugspray), s.bag.bugspray ? 'cash' : 'bank')];
    const sent = Object.entries(P.errands).find(([, q]) => q.place === c.place);
    if (sent) return show(strip, [card('you', `${sim.name(s.people[+sent[0]])} is out spraying`, `${c.who} pays when the place is clean.`)], mark());
    const hands = sim.crew().filter(p => !away(sim, p) && !P.errands[p.id]), pick = (plans.choice[e.id] ??= { crew: false, who: -1 });
    if (!hands.length) pick.crew = false; if (pick.crew && !hands.some(p => p.id === pick.who)) pick.who = hands[0].id;
    const who = hands.find(p => p.id === pick.who);
    const body: Node[] = [step(panel, 'Who handles this call?', 'Takes one can of spray', [
      { label: '🪳 Go yourself', note: 'Look at a pest and press E', on: !pick.crew, run: () => { pick.crew = false; } },
      { label: '👤 Send crew', note: hands.length ? `${PESTS.hours} hours, hands off` : 'Nobody is free', on: pick.crew, off: !hands.length, run: () => { pick.crew = true; } }])];
    if (pick.crew) body.push(step(panel, 'Who goes?', 'Free crew', hands.map(p => ({ label: sim.name(p), note: p.crew ?? '', on: p.id === pick.who, run: () => { pick.who = p.id; } }))));
    else body.push(card('you', `${c.who}, ${kindOfPlace(sim, c.place).toLowerCase()}`, c.taken ? 'You said yes. They are expecting you.' : 'They have asked for you.'));
    const go: Act = pick.crew && who ? { label: `Send ${who.first}`, main: true, run: () => sendPestControl(sim, who, c.place) } : { label: c.taken ? '📍 Mark it' : 'Take the call & mark', main: true, run: () => { const r = c.taken ? null : takeCall(sim, c.place); if (to) g.waypoint = { ...to }; return r ?? 'Marked on your map.'; } };
    return show(strip, body, [go, ...(c.taken && !pick.crew ? [] : mark(false, '📍 Mark it').slice(1))]);
  }
  if (w.kind === 'hotel') {
    const h = w.desk, d = h.deal!, price = hotelPrice(sim, h, d.item), bar = el('span', `hbar ${d.got >= d.n ? 'cash' : 'you'}`), fill = el('i'); fill.style.width = `${Math.min(100, (d.got / d.n) * 100)}%`; bar.append(fill, el('b', '', `${d.got} / ${d.n} ${ITEMS[d.item].name.toLowerCase()}`));
    const runners = (on: boolean) => () => { d.runners = on; return !on ? 'You deliver it yourself.' : sim.crew().some(p => p.crew === 'runner') ? 'Your runners know the way.' : 'You have no runners yet.'; };
    return show([fact('Pays each', money(price), 'cash'), fact(d.got >= d.n ? 'Next order' : 'Due in', `${left(g, d.due)}h`, left(g, d.due) < SOON * 2 && d.got < d.n ? 'bad' : 'you'), fact('Drop', 'Service door at the back'), fact('Missed', `${d.missed} / ${HOTEL.strikes}`, d.missed ? 'bad' : 'cash')],
      [el('div', 'planstep', el('div', 'phead', el('b', '', 'This order')), bar), step(panel, 'Delivery plan', 'Switch any time', [
        { label: '🤝 Deliver by hand', note: 'The full price', on: !d.runners, run: runners(false) },
        { label: '🚐 Runners deliver', note: `From their racks, ${Math.round(HOTEL.runnersCut * 100)}% less`, on: d.runners, run: runners(true) }])],
      [...mark(true, '📍 Mark service door'), { label: 'Cancel deal', note: 'Trust -5', bad: true, run: () => quitHotel(sim, h) }]);
  }
  if (w.kind === 'exporter') {
    const x = exporterOf(sim), now = sim.now(), top = Math.max(0, ...x.list.filter(q => q.state === 'open' || q.state === 'taken').map(q => q.pay));
    const cars = x.list.map(q => {
      const sw = el('i', 'swatch'); sw.style.background = `#${PAINTS[q.paint].hex.toString(16).padStart(6, '0')}`; const name = `${paintName(q.paint)} ${SPECS[q.kind as CarKind].name}`;
      const state = q.state === 'done' ? 'Shipped' : q.state === 'gone' || q.due <= now ? 'Too late' : q.state === 'taken' ? 'You have it' : whereIs(sim, q);
      const row = el('div', `carrow ${q.state}`, sw, el('span', '', el('b', '', name[0].toUpperCase() + name.slice(1)), el('small', '', `${q.wear ? 'A few marks are fine' : 'Not a scratch'} · ${state}`)), el('b', 'cpay', money(q.pay)));
      if (q.state === 'open' && q.due > now) row.append(press(panel, 'mark', () => { g.waypoint = { x: q.x, z: q.z, label: name }; return 'Marked on your map.'; }, '📍 Mark car'));
      return row;
    });
    return show([fact('Top price', top ? money(top) : '–', 'cash'), fact(x.shut > now ? 'Lot opens' : 'New list', x.shut > now ? `${left(g, x.shut)}h` : `${left(g, x.next)}h, at ${clock(Math.floor(x.next % 24))}`, x.shut > now ? 'bad' : 'you'), fact('Drop', 'The lot on the quay'), fact('Rule', `No chase (-${EXPORT.chase * 100}%) or dents`, 'bank')],
      cars.length ? cars : [card('you', 'No list at the moment', 'A new one comes soon.')], to ? [markAct(g, to, '📍 Mark quay yard'), mapAct(g, to, doors.openMap)] : []);
  }
  if (w.kind === 'pillows') {
    const q = dryBuyer(sim).offer!, days = q.until - s.day + 1, p = buyerOf(sim)!;
    return show([pays(), fact('Waits', `${days} ${days === 1 ? 'day' : 'days'}`, days <= 1 ? 'bad' : 'you'), fact('Where', `Outside ${sim.lotName(q.lot)}`), fact('From', sim.name(p))], [card(e.level, 'Next', `Carry dry weed to ${p.first}. They will take ${q.left} more, at ${money(DRY.each)} each. You have ${dryHeld(sim)} on you and on your racks.`)], mark());
  }
  if (w.kind === 'big') {
    const j = w.big, giver = s.people[j.giver], strip = [fact('Status', j.ready ? 'Done' : 'On it', j.ready ? 'cash' : 'you'), j.ready ? fact('Reward', 'Pick one', 'cash') : fact(j.kind === 'guard' ? 'They come in' : 'Time left', `${left(g, j.due)}h`, left(g, j.due) < SOON ? 'bad' : 'you'), fact('Where', to!.label), fact('From', sim.name(giver))];
    if (j.ready) return show(strip, [step(panel, `Pick your thanks from ${giver.first}`, 'Choose one', rewardsOf(sim, j).map(r => { const [label, note] = rewardText(sim, r, j); return { label, note, on: false, run: () => { const q = claimBig(sim, j, r); if (q.ok) g.sfx('cash'); return q; } }; }))], mark(false, `📍 Mark ${giver.first}`));
    return show(strip, [card(e.level, e.title, bigWhy[j.kind])], mark());
  }
  const q = w.gig, done = Math.floor(q.frames - q.left), bar = el('span', 'hbar you'), fill = el('i'); fill.style.width = `${(done / q.frames) * 100}%`; bar.append(fill, el('b', '', `${done} / ${q.frames} frames`));
  return show([fact('Pays', `${money(q.pay)} to bank`, 'cash'), time(q.due), fact('Where', 'Your render nodes'), fact('From', q.client)], [el('div', 'planstep', el('div', 'phead', el('b', '', 'Progress')), bar)], []);
}

// ---------- the heist board ----------
const lootOf = (g: Game, l: Lot) => (isFull(g.sim, l) ? `${boxCount(g.sim, l)} boxes · ${money(boxCount(g.sim, l) * inBox(g.sim, l) * ITEMS.loot.price)}` : 'Emptied, filling again');
/** Planning a bank job. It only marks the way and pays the help: the job itself is done on foot, as ever. */
export function heistPane(g: Game, panel: Panel, plans: Planning): HTMLElement {
  const { sim } = g, s = sim.state, h = s.x.heist, plan = plans.heist, banks = banksOf(g.city), cashers = g.city.lots.filter(l => l.biz === 'checks'), targets = [...banks, ...cashers];
  const target = targets.find(l => l.id === plan.target) ?? targets[0]; plan.target = target.id;
  const bank = !!banks.find(l => l.id === target.id), drill = sim.carrying('drill') > 0 || s.trunk.some(c => c.item === 'drill'), to = { ...lotPoint(target, 0), label: target.name };
  const at: Stage = h.live || plan.locked ? 'underway' : 'plan', intel = `${h.cased.length} / ${INTEL.length}`;
  const notes: Act = { label: 'Full notes →', note: 'What you know, and the tools', run: () => { plan.notes = true; } };
  const head = (body: Node[], strip: HTMLElement[], acts: Act[]) => { const p = pane('bad', '🏦', 'Heist planner', `Intel ${intel}`, at, strip, body, acts, panel); p.querySelector('header em')!.className = heistStatus(g)[0]; return p; };
  if (at === 'underway') {
    const hired = h.hired.map(k => (k === 'lookout' ? 'Lookout' : 'Packer')).join(' + ') || 'On your own', loot = lootIn(sim) * ITEMS.loot.price, hot = h.marked > sim.now();
    return head([card(h.live ? 'bad' : 'cash', h.live ? 'The job is on' : `Ready to hit ${target.name}`, plan.loud ? 'Walk up to the counter by day with a weapon in your hand.' : bank ? 'Side door at night, cut the alarm downstairs, pick the strongroom, drill the boxes.' : 'Work the dial of the safe behind the counter, or drill it.')],
      [fact('Target', target.name, 'cash'), fact('Approach', plan.loud ? '🔫 Loud, by day' : '🌙 Quiet, at night', 'bank'), fact('Crew', hired), fact('Stolen money', loot ? `${money(loot)}${hot ? ` · hot ${Math.ceil(h.marked - sim.now())}h` : ''}` : 'None', hot ? 'bad' : 'cash')],
      [markAct(g, to, `📍 Mark ${target.name}`), ...(h.live ? [] : [{ label: '← Edit plan', run: () => { plan.locked = false; } }]), notes]);
  }
  const hand = (who: Hand, label: string, note: string) => ({ label, note: h.hired.includes(who) ? `Paid · ${note}` : `${money(HEIST.hire[who])} up front · ${note}`, on: h.hired.includes(who), off: h.hired.includes(who), run: () => hire(sim, who) });
  const body: Node[] = [
    step(panel, 'Step 1 · Pick a target', `${BANK_HOURS[0]} AM to ${BANK_HOURS[1] - 12} PM`, targets.map(l => ({ label: l.name, note: banks.includes(l) ? lootOf(g, l) : 'A small safe, no strongroom', on: l.id === plan.target, run: () => { plan.target = l.id; } }))),
    step(panel, 'Step 2 · Approach', plan.loud ? 'Day, at the counter' : 'Night, side door', [{ label: '🌙 Quiet', note: 'Slow and unseen', on: !plan.loud, run: () => { plan.loud = false; } }, { label: '🔫 Loud', note: 'Weapon in hand, fast and hot', on: plan.loud, run: () => { plan.loud = true; } }]),
    step(panel, 'Step 3 · Crew and tools', `${drill ? 'Drill ✓' : 'No drill'} · ${s.bag.jammer} ${s.bag.jammer === 1 ? 'jammer' : 'jammers'}`, [hand('lookout', '👁️ Lookout', `police ${HEIST.lookout}s later`), hand('packer', '🎒 Packer', `+${Math.round((HEIST.packed - 1) * 100)}% a box`)]),
  ];
  return head(body, [], [{ label: `Lock plan & mark ${target.name}`, main: true, run: () => { plan.locked = true; g.waypoint = { ...to }; return 'Marked on your map.'; } }, notes]);
}
/** The line under the board in the list. */
export const heistStatus = (g: Game): [Level, string] => { const n = g.sim.state.x.heist.cased.length; return n >= INTEL.length ? ['cash', 'Ready to hit'] : ['bank', `${n} / ${INTEL.length} intel`]; };
