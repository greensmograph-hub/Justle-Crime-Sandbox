import { troubleOf } from '../sim/lease';
/** A computer's desktop, late nineties: coin, clicks, render contracts, the machines on this computer and its anti-virus. */
import './computer.css';
import type { Game } from '../game/game';
import { BIZ, FURN, ONLINE } from '../sim/data';
import { HACK, addAntivirus, avBill, avLevel, computers, installed, cutAntivirus, cyberCrew, hackRisk, pcMakes, riskText } from '../sim/hacking';
import { idleRooms, isMachine, lacking, slotsFor, slotsUsed, wiring, type Machine } from '../sim/hardware';
import { buryNews, buyCoins, clickQuote, cooling, hasKiosk, hypeShop, renderPower, sellClicks, sellCoins, takeGig, workload } from '../sim/online';
import { money, type Furn, type Sim } from '../sim/sim';
import { techLabel, tierSlots } from '../sim/tiers';
import { duplicated } from '../sim/risks';
import { boardRows } from './hangouts';
import { hackerPage } from './wirechat';
import { hackerVisible } from '../sim/brokers';
import { shopPage, type Shopping } from './catalog';
import { macroCenterPage, type MacroState } from './macrocenter';
import { seersPage, type SeersState } from './seers';
import type { Panel, Row, View } from './panel';

/** What is wrong out there: no power, idle machines, hot rooms. */
export function warningRows(sim: Sim): Row[] {
  const s = sim.state, rows: Row[] = [];
  if (s.online.dark) rows.push({ p: 'The power is off. Rigs and nodes start again once you have money.' });
  for (const line of idleRooms(sim)) rows.push({ p: line });
  for (const lot of new Set(s.furn.filter(f => FURN[f.kind].runs).map(f => f.lot))) { const c = cooling(sim, lot); if (c.pace < 1) rows.push({ p: `${sim.lotName(lot)} is overheating: ${c.hot} machines, cooling for ${c.room}. Running at ${Math.round(c.pace * 100)}%.` }); }
  return rows;
}
const count = (sim: Sim, k: Machine) => sim.state.furn.filter(f => f.kind === k).length;

/** `brief` is the phone's version: the same numbers as chips, without the sentences. */
export function coinRows(sim: Sim, brief = false): Row[] {
  const s = sim.state, o = s.online, rigs = count(sim, 'rig'), change = Math.round((o.coinPrice / o.coinWas - 1) * 100);
  const rows: Row[] = [{ h: 'Coin', tone: 'bank' }, brief ? { chips: [{ text: `1 coin ${money(o.coinPrice)}` }, { text: `${change < 0 ? '▼' : '▲'} ${Math.abs(change)}%`, tone: change < 0 ? 'bad' : 'cash' }, { text: `You hold ${o.coins.toFixed(2)}` }, { text: rigs ? `${rigs} mining` : 'Needs a mining rig' }] }
    : { p: `1 coin is ${money(o.coinPrice)}, ${change < 0 ? 'down' : 'up'} ${Math.abs(change)}% since yesterday. You hold ${o.coins.toFixed(2)}. ${rigs ? `${rigs} ${rigs === 1 ? 'rig' : 'rigs'} mining.` : 'Order a mining rig to start.'}` },
    { row: [1, 5, 1e9].map(n => ({ label: n > 1e6 ? 'Sell all' : `Sell ${n}`, note: money(Math.min(n, o.coins) * o.coinPrice * (1 - ONLINE.exchangeFee)), off: o.coins < 0.01, run: () => sellCoins(sim, n) })) }];
  if (hasKiosk(sim)) rows.push({ label: `Turn ${money(ONLINE.kioskCap - o.bought)} of cash into coin`, note: `Your mine's kiosk keeps ${ONLINE.kioskFee * 100}%`, off: s.dirty < 1 || o.bought >= ONLINE.kioskCap, run: () => buyCoins(sim, ONLINE.kioskCap) });
  return rows;
}

export function clickRows(g: Game, brief = false): Row[] {
  const { sim } = g, s = sim.state, o = s.online, walls = count(sim, 'phonewall'), here = g.corner().district, place = g.city.districts[here].name;
  return [{ h: 'Clicks', tone: 'net' }, brief ? { chips: [{ text: `${o.clicks} clicks` }, { text: `Ads pay ${Math.round(o.clickRate * 100)}%` }, { text: walls ? `${walls} phone ${walls === 1 ? 'wall' : 'walls'}` : 'Needs a phone wall' }, ...(o.clicks >= ONLINE.clickCap ? [{ text: 'Full: walls paused', tone: 'bad' as const }] : [])] }
    : { p: `${o.clicks} clicks${o.clicks >= ONLINE.clickCap ? ', so your phone walls are paused until you spend some' : ''}. Ad networks pay ${Math.round(o.clickRate * 100)}% of full rate today. ${walls ? `${walls} phone ${walls === 1 ? 'wall' : 'walls'}.` : 'Order a phone wall to start.'}` },
    { row: [50, 1e9].map(n => ({ label: n > 1e6 ? 'Sell all to ad networks' : `Sell ${n}`, note: money(clickQuote(sim, Math.min(n, o.clicks)).pay), off: o.clicks < 1, run: () => sellClicks(sim, n) })) },
    { label: `Bury the news in ${place}`, note: `${ONLINE.buryCost} clicks · heat -${ONLINE.buryHeat}`, off: o.clicks < ONLINE.buryCost || s.heat[here] < 1, run: () => buryNews(sim, here) },
    ...sim.owned().filter(b => sim.kind(b) !== 'home').map(b => { const on = (o.hype[b.lot] ?? 0) > sim.now(); return { label: `Hype ${sim.lotName(b.lot)}`, note: on ? 'Talk of the town' : `${ONLINE.hypeCost} clicks · busier for ${ONLINE.hypeDays} days`, off: on || o.clicks < ONLINE.hypeCost, run: () => hypeShop(sim, b) }; })];
}

export function gigRows(sim: Sim, brief = false): Row[] {
  const o = sim.state.online, nodes = count(sim, 'node'), taken = o.gigs.filter(g => g.taken), open = o.gigs.filter(g => !g.taken);
  const rows: Row[] = [{ h: 'Render contracts', tone: 'you' }, brief ? { chips: [{ text: nodes ? `${nodes} ${nodes === 1 ? 'node' : 'nodes'} · ${Math.round(renderPower(sim))} frames a day` : 'Needs a render node' }] } : { p: nodes ? `${nodes} ${nodes === 1 ? 'node' : 'nodes'}, about ${Math.round(renderPower(sim))} frames a day. Contracts run one at a time.` : 'Order a render node to start.' },
    ...taken.map(g => ({ p: `${g.client}: ${Math.floor(g.frames - g.left)} of ${g.frames} frames, ${Math.max(0, Math.ceil(g.due - sim.now()))}h left, pays ${money(g.pay)}` })),
    ...open.map(g => ({ label: `${g.frames} frames for ${g.client}`, note: `${money(g.pay)} to the bank · ${g.days} days`, off: !nodes || taken.length >= ONLINE.maxGigs, run: () => takeGig(sim, g.id) }))];
  if (!open.length) rows.push(brief ? { chips: [{ text: 'New ones each morning' }] } : { p: 'New contracts come in every morning.' });
  return rows;
}

/** What one hooked-up machine is doing right now. */
export function machineStatus(sim: Sim, f: Furn): string {
  const b = sim.bizAt(f.lot), o = sim.state.online;
  if (!b || sim.isClosed(b)) { const t = b && troubleOf(sim, b.lot); return t ? `Stopped: ${t.toLowerCase()}` : 'Stopped: the place is smashed up'; }
  if (f.kind === 'burner') return `${f.left > 0 ? `Burning, ${Math.ceil(f.left)}h left` : 'Waiting for blank discs'}${duplicated(sim, f) ? '' : '. No duplicator: some will fail'}`;
  if (FURN[f.kind].recipe) return f.left > 0 ? `Clicking, ${Math.ceil(f.left)}h left` : o.clicks >= ONLINE.clickCap ? 'Paused: spend some clicks' : 'Waiting for SIM cards';
  if (f.kind === 'node' && !workload(sim)) return 'Idle: no contract';
  if (o.dark) return 'No power';
  const c = cooling(sim, f.lot), doing = f.kind === 'rig' ? 'Mining' : 'Rendering';
  return c.pace < 1 ? `${doing} at ${Math.round(c.pace * 100)}%: overheating` : BIZ[sim.kind(b)].works === f.kind ? `${doing}, faster in this shop` : doing;
}

function machineRows(sim: Sim, pc: Furn): Row[] {
  const { on, host } = wiring(sim), used = slotsUsed(sim, pc.id), here = sim.state.furn.filter(f => f.lot === pc.lot && isMachine(f.kind));
  const line = (f: Furn, note: string): Row => ({ p: `${techLabel(f.kind, f.tier)}: ${note}` });
  const mine = here.filter(f => host.get(f.id) === pc.id), own = here.filter(f => on.has(f.id) && !host.has(f.id)), idle = here.filter(f => !on.has(f.id));
  return [{ h: `On this ${techLabel('computer', pc.tier).toLowerCase()}`, tone: 'net', n: `${used} / ${tierSlots(pc.tier)} slots` },
    ...(mine.length ? mine.map(f => line(f, `${machineStatus(sim, f)} (${slotsFor(f.kind as Machine)} slots)`)) : [{ p: 'Nothing is hooked up. Put rigs, phone walls, render nodes or disc towers in this room.' }]),
    { p: 'A mining rig, render node or disc tower takes 3 slots, a phone wall 4.' },
    ...(own.length ? [{ h: 'Running on their own', tone: 'plain' } as Row, ...own.map(f => line(f, machineStatus(sim, f)))] : []),
    ...(idle.length ? [{ h: 'Not connected', tone: 'bad' } as Row, ...idle.map(f => line(f, lacking(sim, f)))] : []),
    { h: 'All your computers', tone: 'goal', n: computers(sim).length },
    ...computers(sim).map((c): Row => ({ p: `${sim.lotName(c.lot)} · ${techLabel('computer', c.tier)}${c.id === pc.id ? ' (this one)' : ''}: ${slotsUsed(sim, c.id)} / ${tierSlots(c.tier)} slots, ${riskText(hackRisk(sim, c))} hack risk, anti-virus level ${avLevel(c)}` }))];
}

function riskRows(sim: Sim, pc: Furn): Row[] {
  const level = avLevel(pc), risk = hackRisk(sim, pc), makes = pcMakes(sim, pc), crew = cyberCrew(sim, pc.lot), bill = avBill(sim);
  return [{ h: 'Hack risk', tone: risk >= 0.08 ? 'bad' : 'cash', n: `${riskText(risk)} a day` },
    { p: `Machines on this computer make about ${money(makes)} a day. The more they make, the more hackers want in. They take coin, clicks or rendered frames.` },
    { p: crew ? `${Math.min(crew, HACK.hacker.most)} of your crew on Cyber here ${crew === 1 ? 'is' : 'are'} helping.` : 'Nobody is on Cyber here. Give a crew member the Cyber job at this place to lower the risk.' },
    { h: 'Anti-virus', tone: level ? 'cash' : 'bad', n: `level ${level} of ${HACK.av.levels}` },
    { p: `Each level halves the risk and costs ${money(HACK.av.fee)} a day. It never gets to zero.${pc.av ? ' Your old licence is the first level, free for good.' : ''}` },
    { label: level >= HACK.av.levels ? 'Fully protected' : `Add a level · ${money(HACK.av.fee)} a day`, note: 'This computer only. The first day is paid now', off: level >= HACK.av.levels || sim.state.bank + sim.state.dirty < HACK.av.fee, run: () => addAntivirus(sim, pc.id) },
    ...(pc.subs ? [{ label: 'Cancel a level', run: () => cutAntivirus(sim, pc.id) }] : []),
    ...(bill ? [{ p: `All your computers together: ${money(bill)} a day.` }] : [])];
}

function virusRows(sim: Sim, pc: Furn): Row[] {
  const h = sim.state.x.hacking, alert = h.unseen[pc.id];
  return [...(alert ? [{ h: 'Intrusion detected', tone: 'bad' } as Row, { p: alert }, { label: 'OK', run: () => { delete h.unseen[pc.id]; } }] : []),
    ...riskRows(sim, pc),
    { h: 'Break-ins', tone: 'plain' }, ...(h.log.length ? h.log.map((l): Row => ({ p: `Day ${l.day}: ${l.text}` })) : [{ p: 'None so far.' }])];
}

const chart = (prices: number[]): Row[] => {
  if (typeof document === 'undefined') return [];
  const c = document.createElement('canvas'), W = 460, H = 150; c.width = W; c.height = H; c.className = 'chart';
  const x = c.getContext('2d'); if (!x) return [];
  const lo = Math.min(...prices) * 0.9, hi = Math.max(...prices) * 1.1, at = (p: number, i: number) => [prices.length < 2 ? W - 6 : 6 + (i / (prices.length - 1)) * (W - 70), H - 8 - ((p - lo) / (hi - lo || 1)) * (H - 16)] as const;
  x.fillStyle = '#000'; x.fillRect(0, 0, W, H); x.strokeStyle = '#0b4a0b';
  for (let gx = 0; gx < W; gx += 46) x.strokeRect(gx + 0.5, -1, 46, H + 2);
  for (let gy = 0; gy < H; gy += 30) x.strokeRect(-1, gy + 0.5, W + 2, 30);
  x.strokeStyle = x.fillStyle = '#3cff5a'; x.lineWidth = 2; x.beginPath(); prices.forEach((p, i) => { const [px, py] = at(p, i); if (i) x.lineTo(px, py); else x.moveTo(px, py); }); x.stroke();
  const [px, py] = at(prices[prices.length - 1], prices.length - 1); x.fillRect(px - 3, py - 3, 6, 6); x.font = '20px "Jersey 10", sans-serif'; x.textAlign = 'right'; x.fillText(`$${Math.round(prices[prices.length - 1])}`, W - 6, Math.max(18, py - 6));
  return [{ el: c }];
};

/** Little 16 by 16 pictures for the desktop. */
const art = (body: string) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges">${body}</svg>`)}`;
const APPS = {
  shop: { name: 'Orders', title: 'SupplyNet 98', art: art('<path fill="#000" d="M1 3h14v12H1z"/><path fill="#c89050" d="M2 4h12v10H2z"/><path fill="#8a5a28" d="M2 7h12v1H2z"/><path fill="#ffe8a0" d="M6 4h4v5H6z"/>') },
  macro: { name: 'Circuit', title: 'Circuit Shack · BYOPC 99', art: art('<path fill="#000" d="M1 2h14v12H1z"/><path fill="#0b2447" d="M2 3h12v5H2z"/><path fill="#cc1422" d="M2 8h12v5H2z"/><path fill="#ffdf2b" d="M4 5h8v2H4z"/><path fill="#fff" d="M4 9h8v2H4z"/>') },
  seers: { name: 'Seers', title: 'Seers & Buck · HomeDirect 99', art: art('<path fill="#000" d="M1 2h14v12H1z"/><path fill="#0a4c9a" d="M2 3h12v10H2z"/><path fill="#fff" d="M3 5h10v2H3zM4 8h8v3H4z"/><path fill="#ff8c1a" d="M10 9h2v2h-2z"/>') },
  coin: { name: 'Coin', title: 'CoinTrader 98', art: art('<path fill="#000" d="M4 1h8v1h2v2h1v8h-1v2h-2v1H4v-1H2v-2H1V4h1V2h2z"/><path fill="#ffd23c" d="M4 2h8v2h2v8h-2v2H4v-2H2V4h2z"/><path fill="#8a6500" d="M6 4h4v2H8v4h2v2H6z"/>') },
  clicks: { name: 'Clicks', title: 'ClickBroker', art: art('<path fill="#000" d="M3 1h2v1h1v1h1v1h1v1h1v1h1v1h1v1h1v2h-4v1h1v2h1v3H7v-2H6v-2H5v1H4v1H3z"/><path fill="#fff" d="M4 3h1v1h1v1h1v1h1v1h1v1h1v1H7v2h1v2h1v2H8v-2H7v-2H5v1H4z"/>') },
  gigs: { name: 'Contracts', title: 'RenderMail', art: art('<path fill="#000" d="M0 3h16v11H0z"/><path fill="#fff" d="M1 4h14v9H1z"/><path fill="#808080" d="M1 4h2v1h2v1h2v1h2V6h2V5h2V4h2v1h-2v1h-2v1H9v1H7V7H5V6H3V5H1z"/>') },
  machines: { name: 'Machines', title: 'My Machines', art: art('<path fill="#000" d="M1 1h14v11H1zM5 13h6v1h2v2H3v-2h2z"/><path fill="#c0c0c0" d="M2 2h12v9H2zM4 14h8v1H4z"/><path fill="#000080" d="M3 3h10v7H3z"/><path fill="#3cff5a" d="M4 4h4v1H4zM4 6h6v1H4zM4 8h3v1H4z"/>') },
  board: { name: 'Board', title: 'LocalBoard', art: art('<path fill="#000" d="M1 2h14v12H1z"/><path fill="#b88850" d="M2 3h12v10H2z"/><path fill="#fff" d="M3 4h4v4H3zM9 5h4v3H9zM5 9h5v3H5z"/><path fill="#c83828" d="M4 4h1v1H4zM10 5h1v1h-1zM7 9h1v1H7z"/>') },
  virus: { name: 'Anti-virus', title: 'ShieldGuard 2000', art: art('<path fill="#000" d="M1 1h14v7h-1v2h-1v2h-2v2H9v2H7v-2H5v-2H3v-2H2V8H1z"/><path fill="#1c8cff" d="M2 2h12v6h-1v2h-1v1h-2v2H9v1H7v-1H6v-2H4v-1H3V8H2z"/><path fill="#fff" d="M11 4h2v2h-2v2H9v2H7V8H5V6h2v2h2V6h2z"/>') },
  wire: { name: 'WireChat', title: 'WireChat 98 (IRC)', art: art('<path fill="#000" d="M1 2h14v12H1z"/><path fill="#0b2410" d="M2 3h12v10H2z"/><path fill="#3cff5a" d="M3 5h2v1H3zM5 6h1v1H5zM3 7h2v1H3zM7 7h4v1H7zM3 10h6v1H3z"/>') },
};
export type App = keyof typeof APPS;


export function computerView(g: Game, id: number, state: { app: App } & Partial<Shopping> & Partial<SeersState> & Partial<MacroState>, panel?: Panel): View {
  const { sim } = g, s = sim.state, pc = computers(sim).find(f => f.id === id);
  if (!pc) return { title: 'No signal', skin: 'pc', close: 'Step away', rows: [{ p: 'This computer is gone.' }] };
  const h = Math.floor(s.hour), clock = `${h % 12 || 12}:${String(Math.floor((s.hour % 1) * 60)).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
  const apps = (Object.keys(APPS) as App[]).filter(k => k === 'wire' ? hackerVisible(sim) : (k !== 'coin' && k !== 'clicks' && k !== 'gigs' && k !== 'virus') || installed(sim, k));
  if (!apps.includes(state.app)) state.app = 'shop';
  const rows = state.app === 'shop' ? [{ el: shopPage(g, Object.assign(state, { lot: state.lot ?? pc.lot, shelf: state.shelf ?? 'Machines' }), panel) }] : state.app === 'macro' ? [{ el: macroCenterPage(g, Object.assign(state, { lot: state.lot ?? pc.lot, dept: state.dept ?? 'All Tech' }), panel) }] : state.app === 'seers' ? [{ el: seersPage(g, Object.assign(state, { lot: state.lot ?? pc.lot, dept: state.dept ?? 'All Furnishings' }), panel) }] : state.app === 'coin' ? [...coinRows(sim), ...chart(s.x.hacking.prices)] : state.app === 'clicks' ? clickRows(g) : state.app === 'gigs' ? [...gigRows(sim), ...warningRows(sim)] : state.app === 'machines' ? machineRows(sim, pc) : state.app === 'board' ? boardRows(sim) : state.app === 'wire' ? [{ el: hackerPage(g, panel) }] : virusRows(sim, pc);
  return { title: APPS[state.app].title, skin: 'pc', close: 'Shut down', sub: `${clock} · Day ${s.day} · ${money(s.bank)} banked · ${money(s.dirty)} cash`, msg: avLevel(pc) || !installed(sim, 'virus') ? '' : 'Warning: this computer has no anti-virus.',
    tabs: apps.map(k => ({ name: APPS[k].name, art: APPS[k].art, on: k === state.app, go: () => { state.app = k; if (k === 'gigs' && sim.state.online.gigs.some(j => !j.taken)) g.sfx('mail'); } })), rows };
}
