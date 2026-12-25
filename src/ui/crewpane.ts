/** The crew on the new Empire page: compact rows that can be dragged, and a short card with no assignment forms on it. */
import type { Game } from '../game/game';
import { CREW, POSTS, POST_KEYS, SKILLS, SKILL_KEYS, bail, bailCost, callDoctor, doctorCost, memberOf, missing, promote, teach } from '../sim/crew';
import { cornerOf } from '../sim/corners';
import { COFFEE, HAIRCUT, WASH, fatigueOf } from '../sim/needs';
import { covered } from '../sim/orders';
import { crewUsed, shiftOf } from '../sim/schedule';
import { money, type Person } from '../sim/sim';
import { vanOf } from '../sim/routes';
import { WELLBEING, answerRaise, bodyOf, buyCoffee, cleanUp, kitchens, nightOff, resting } from '../sim/wellbeing';
import { SPECS, type CarKind } from '../game/carPhysics';
import { HANDFUL, jobOf } from '../sim/posts';
import { ROLE_WORD, byUrgency, cycleRole, cycleShift, cycleVan, mood } from './assign';
import { ordersRows } from './orders';
import { el, press } from './hubdom';
import type { Action, Panel } from './panel';

export const initials = (p: Person) => `${p.first[0]}${p.last[0]}`;
/** Lets somebody be picked up and put down somewhere else. */
export function draggable(node: HTMLElement, p: Person) {
  node.draggable = true; node.ondragstart = e => { e.dataTransfer!.setData('text/crew', String(p.id)); e.dataTransfer!.effectAllowed = 'move'; };
}
/** Somewhere somebody can be put down. */
export function target(g: Game, panel: Panel, node: HTMLElement, run: (p: Person) => ReturnType<Action['run']>) {
  node.ondragover = e => { if (!e.dataTransfer?.types.includes('text/crew')) return; e.preventDefault(); node.classList.add('over'); };
  node.ondragleave = () => node.classList.remove('over');
  node.ondrop = e => { e.preventDefault(); const p = g.sim.state.people[Number(e.dataTransfer!.getData('text/crew'))]; if (p?.crew) panel.act(() => run(p)); };
}

function micro(n: number) { const i = el('i'); i.style.width = `${Math.max(0, Math.min(100, n))}%`; return el('span', `micro ${n < 35 ? 'bad' : n < 60 ? 'bank' : 'cash'}`, i); }
/** `where` is shown beside the status when the list is of everybody. */
export function crewRow(g: Game, panel: Panel, p: Person, on: boolean, pickIt: () => void, where = false) {
  const { sim } = g, m = mood(sim, p), j = jobOf(sim, p), v = vanOf(sim, p);
  const hint = p.crew === 'operator' ? (j?.idle ? 'unassigned' : !j ? `auto ${HANDFUL}` : j.chain ? 'on a line' : `${j.at?.length ?? 0}/${HANDFUL} pinned`) : '';
  const role = press(panel, 'pill', () => cycleRole(sim, p), ROLE_WORD[p.crew ?? 'idle']); role.title = 'Click to change the job';
  const name = el('span', 'line', el('b', '', sim.name(p)), role);
  if (p.crew === 'runner') { const b = press(panel, 'pill', () => cycleVan(sim, p), v ? `🚐 ${SPECS[v.kind as CarKind].name}` : '🚐 None'); b.title = 'Click to change the vehicle'; name.append(b); }
  const shift = press(panel, 'pill', () => cycleShift(sim, p), { day: '☀ Day', night: '🌙 Night', all: 'All' }[shiftOf(sim, p)]); shift.title = 'Click to change the shift';
  const row = el('div', `crewrow ${m.level}${on ? ' on' : ''}`, el('span', 'grip', '⋮⋮'), el('i', 'face', m.emoji),
    el('span', 'mid', name, el('span', 'line', el('small', m.level, m.word), ...(where ? [el('small', 'where', sim.lotName(p.post))] : []), ...(hint ? [el('small', 'where', hint)] : []))),
    el('span', 'side', shift, micro(memberOf(sim, p).health), micro(bodyOf(sim, p).energy)));
  row.tabIndex = 0; row.onclick = () => panel.act(() => { pickIt(); }); row.onkeydown = e => { if (e.key === 'Enter' && e.target === row) panel.act(() => { pickIt(); }); }; draggable(row, p);
  return row;
}

const act = (panel: Panel, a: Action & { bad?: boolean }) => { const b = press(panel, a.bad ? 'act bad' : a.main && !a.off ? 'act main' : 'act', a.run, el('span', '', el('b', '', a.label), ...(a.note ? [el('small', '', a.note)] : []))); b.disabled = !!a.off; return b; };
const head = (text: string, cls = '') => el('h4', cls, text);
export interface CardDoors { /** The whole card, with everything on it. */ full(): void; /** To the place they are at, when the card was opened from everybody. */ jump?(): void }
export function crewCard(g: Game, panel: Panel, p: Person, doors: CardDoors) {
  const { sim } = g, m = memberOf(sim, p), b = bodyOf(sim, p), cash = sim.state.dirty, out: Node[] = [], shut = !kitchens(sim);
  const fix: HTMLElement[] = [];
  if (m.jail && !m.captain) fix.push(act(panel, { label: `Pay the bail · ${money(bailCost(sim, p))}`, note: 'In jail', bad: true, off: cash < bailCost(sim, p), run: () => bail(sim, p) }));
  if (!m.jail && m.health < 100 && !m.doctor) fix.push(act(panel, { label: `Send a doctor · ${money(doctorCost(sim, p))}`, note: m.health < CREW.fit ? 'Too hurt to work' : 'Hurt', bad: true, off: cash < doctorCost(sim, p), run: () => callDoctor(sim, p) }));
  if (b.waiting) fix.push(act(panel, { label: `Pay ${Math.round(WELLBEING.raise * 100)}% more`, note: 'Wants a word', run: () => answerRaise(sim, p, true) }), act(panel, { label: 'Night off', note: 'Send them to bed', run: () => nightOff(sim, p) }), act(panel, { label: 'Say no', run: () => answerRaise(sim, p, false) }));
  if (fix.length) out.push(el('div', 'careacts', ...fix));
  const bar = (label: string, n: number) => { const i = el('i'); i.style.width = `${Math.max(0, Math.min(100, n))}%`; return el('div', `fact ${n < 35 ? 'bad' : n < 60 ? 'bank' : 'cash'}`, el('small', '', label), el('span', `hbar ${n < 35 ? 'bad' : n < 60 ? 'bank' : 'cash'}`, i, el('b', '', `${Math.round(n)}%`))); };
  out.push(el('div', 'vitals', bar('Health', m.health), bar(['Energy', 'Tired', 'Worn out'][fatigueOf(b.energy)], b.energy)));
  const corner = cornerOf(sim, p), v = vanOf(sim, p), chip = (text: string, cls = '') => el('em', cls, text);
  const chips = el('div', 'chips', chip(`Level ${m.level}${m.captain ? ` · ${POSTS[m.captain].label}` : ''}`), chip(`${money(sim.wage(p))} a day`), ...(corner >= 0 ? [chip(`Corner: ${sim.city.corners[corner].name}`)] : []), ...(v ? [chip(SPECS[v.kind as CarKind].name)] : []), ...(covered(sim, p) ? [chip('Standing orders', 'you')] : []));
  if (doors.jump) chips.append(press(panel, 'pill', () => { doors.jump!(); }, `→ ${sim.lotName(p.post)}`));
  out.push(chips);
  if (m.points) out.push(head(`Learn a skill · ${m.points}`, 'cash'), el('div', 'careacts', ...SKILL_KEYS.filter(k => (m.skills[k] ?? 0) < CREW.steps).map(k => act(panel, { label: `${SKILLS[k].label} ${m.skills[k] ?? 0}/${CREW.steps}`, note: SKILLS[k].note, run: () => teach(sim, p, k) }))));
  if (!m.captain && m.level >= CREW.captain) {
    const can = POST_KEYS.filter(k => !missing(sim, p, k) && !sim.crew().some(q => memberOf(sim, q).captain === k));
    if (can.length) out.push(head('Make captain', 'cash'), el('div', 'careacts', ...can.map(k => act(panel, { label: POSTS[k].label, note: POSTS[k].note, run: () => promote(sim, p, k) }))));
  }
  out.push(head('Care'), el('div', 'careacts',
    act(panel, { label: 'Night off', off: resting(sim, p) || b.energy > 85, run: () => nightOff(sim, p) }),
    act(panel, { label: `Coffee · ${money(COFFEE)}`, off: shut || cash < COFFEE || b.energy > 95, run: () => buyCoffee(sim, p) }),
    act(panel, { label: `Wash · ${money(WASH + HAIRCUT)}`, off: cash < WASH + HAIRCUT, run: () => cleanUp(sim, p) }),
    act(panel, { label: 'Let them go', bad: true, run: () => { sim.dismiss(p); return `${p.first} is off the payroll.`; } })));
  out.push(act(panel, { label: 'Everything else →', note: 'Meals, corner, vehicle, schemes and the rest', run: () => { doors.full(); } }));
  return el('div', 'crewcard', ...out);
}

/** The bar over everybody: what they cost, how many, how full the shifts are and the standing orders. */
export function crewBar(g: Game, panel: Panel) {
  const { sim } = g, crew = sim.crew(), used = crewUsed(sim), cap = sim.crewCap(), i = el('i'); i.style.width = `${cap ? Math.min(100, (used / cap) * 100) : 0}%`;
  const fig = (label: string, value: string, tone: string) => el('div', `fig ${tone}`, el('small', '', label), el('span', '', value));
  const bar = el('div', 'crewbar', fig('Daily payroll', money(sim.payroll()), 'bad'), fig('Crew', String(crew.length), 'you'), el('div', 'shifts', el('small', '', 'Shifts filled'), el('span', 'hbar you', i, el('b', '', `${used} / ${cap}`))));
  const orders = ordersRows(g, panel, () => panel.back())[0];
  if (orders && 'run' in orders) { const on = crew.some(p => covered(sim, p)); bar.append(press(panel, `orders ${on ? 'cash' : ''}`, orders.run, el('b', '', `Standing orders: ${on ? 'ON' : 'OFF'}`), el('small', '', 'Food, rest and washing'))); }
  return bar;
}
export const crewRows = (g: Game, panel: Panel, list: Person[], picked: number, pickIt: (p: Person) => void, where = false) => byUrgency(g.sim, list).map(p => crewRow(g, panel, p, p.id === picked, () => pickIt(p), where));
