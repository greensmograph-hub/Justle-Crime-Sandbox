/**
 * Macro Center · BYOPC 99 — late-90s Micro Center computer & tech superstore satire.
 * Houses all computer hardware, rigs, servers, surveillance tech, and cooling.
 */
import './macrocenter.css';
import { DRONE_COST, FURN, ITEMS, type FurnKind, type Item } from '../sim/data';
import { drawOf, powerCap, powerShort, powerUsed } from '../sim/power';
import { HAZARDS, hazardOf } from '../sim/risks';
import { money, type Result } from '../sim/sim';
import type { Game } from '../game/game';
import { el } from './hubdom';
import { icon } from './icons';
import type { Panel } from './panel';

export interface MacroState { lot: number; dept: string; bought?: { name: string; at: number } }

const svg = (body: string) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges">${body}</svg>`)}`;
const PIC = {
  pc: svg('<path fill="#000" d="M1 1h14v11H1zM5 13h6v1h2v2H3v-2h2z"/><path fill="#d8d4c8" d="M2 2h12v9H2zM4 14h8v1H4z"/><path fill="#0b2447" d="M3 3h10v7H3z"/><path fill="#3cff5a" d="M4 4h4v1H4zM4 6h6v1H4z"/>'),
  rack: svg('<path fill="#000" d="M3 1h10v14H3z"/><path fill="#303640" d="M4 2h8v12H4z"/><path fill="#5a6575" d="M5 3h6v2H5zM5 6h6v2H5zM5 9h6v2H5z"/><path fill="#3cff5a" d="M6 4h1v1H6zM6 7h1v1H6z"/><path fill="#cc1422" d="M9 10h1v1H9z"/>'),
  rig: svg('<path fill="#000" d="M1 3h14v11H1z"/><path fill="#454d59" d="M2 4h12v9H2z"/><path fill="#20242b" d="M3 5h3v7H3zM7 5h3v7H7zM11 5h2v7h-2z"/><path fill="#ffdf2b" d="M4 6h1v1H4zM8 6h1v1H8z"/><path fill="#cc1422" d="M4 9h1v1H4zM8 9h1v1H8z"/>'),
  cam: svg('<path fill="#000" d="M2 5h10v6H2zM12 6h2v4h-2zM5 11h2v3H5z"/><path fill="#d6dce4" d="M3 6h8v4H3z"/><path fill="#0b2447" d="M9 7h2v2H9z"/><path fill="#cc1422" d="M4 7h1v1H4z"/>'),
  drone: svg('<path fill="#000" d="M1 3h5v2H1zM10 3h5v2h-5zM3 5h1v3H3zM12 5h1v3h-1zM3 7h10v2H3zM5 9h6v4H5z"/><path fill="#cc1422" d="M7 10h2v2H7z"/>'),
  cool: svg('<path fill="#000" d="M2 2h12v12H2z"/><path fill="#dfe6ee" d="M3 3h10v10H3z"/><path fill="#5b7aa6" d="M4 4h8v1H4zM4 6h8v1H4zM4 8h8v1H4z"/><path fill="#3cff5a" d="M10 10h2v2h-2z"/>'),
  arcade: svg('<path fill="#000" d="M3 1h10v14H3z"/><path fill="#1b4b8a" d="M4 2h8v12H4z"/><path fill="#ffdf2b" d="M5 3h6v2H5z"/><path fill="#111" d="M5 6h6v4H5z"/><path fill="#cc1422" d="M6 11h2v1H6z"/>'),
};

type Dept = 'Systems & Servers' | 'Rigs & Farms' | 'Security & Gadgets' | 'Peripherals & Cooling';
const DEPTS = ['All Tech', 'Systems & Servers', 'Rigs & Farms', 'Security & Gadgets', 'Peripherals & Cooling'] as const;

interface TechSpec {
  id: FurnKind | 'drone';
  dept: Dept;
  sku: string;
  aisle: string;
  pic: string;
  blurb: string;
  tag?: string;
}

/** Everything moved from SupplyNet to Macro Center (exported so SupplyNet filters them out cleanly). */
export const MACRO_FURN: FurnKind[] = [
  'computer', 'netrack', 'drives', 'server',
  'rig', 'node', 'phonewall', 'burner',
  'camera', 'fobdoor', 'scanner',
  'duplicator', 'simcheck', 'cooler', 'gamedesk', 'arcade',
];

const CATALOG: TechSpec[] = [
  { id: 'computer', dept: 'Systems & Servers', sku: 'MC-486-BEIGE', aisle: 'Aisle 2 · BYOPC', pic: PIC.pc, tag: 'HOT BUY', blurb: 'Beige mid-tower workstation with 12 expansion slots, turbo button, and a sticker that says "Y2K Probably Fine".' },
  { id: 'netrack', dept: 'Systems & Servers', sku: 'MC-42U-RACK', aisle: 'Aisle 4 · Enterprise', pic: PIC.rack, blurb: 'Full-height steel server rack. Feeds frame jobs to up to 4 render nodes without melting the carpet.' },
  { id: 'drives', dept: 'Systems & Servers', sku: 'MC-SCSI-ARRAY', aisle: 'Aisle 4 · Storage', pic: PIC.rack, blurb: 'Stack of 10,000 RPM SCSI drives in a loud metal cage. Holds footage for 3 render nodes.' },
  { id: 'server', dept: 'Systems & Servers', sku: 'MC-990-LDGR', aisle: 'Locked Cage · Ask Matt', pic: PIC.rack, tag: 'LIMIT 1', blurb: 'Autonomous accounting mainframe ("Ledger AI"). Quietly washes cash kept on-site every single day.' },

  { id: 'rig', dept: 'Rigs & Farms', sku: 'MC-GPU-MINE', aisle: 'Aisle 7 · Open Box', pic: PIC.rig, tag: 'CASH ONLY', blurb: 'Open-frame multi-card hash rig. Mines ~2 coins/day, draws serious watts, and doubles as a winter space heater.' },
  { id: 'node', dept: 'Rigs & Farms', sku: 'MC-RND-240', aisle: 'Aisle 7 · Workstations', pic: PIC.rig, blurb: 'Dedicated 240-frame/day render blade. Needs a server rack and hard drives in the same room.' },
  { id: 'phonewall', dept: 'Rigs & Farms', sku: 'MC-SIM-WALL', aisle: 'Aisle 9 · Telecom', pic: PIC.rig, blurb: 'Rack of 36 refurbished handsets wired to one hub. Turns 4 SIM cards into 30 ad clicks.' },
  { id: 'burner', dept: 'Rigs & Farms', sku: 'MC-CDR-10X', aisle: 'Aisle 6 · Optical', pic: PIC.rack, blurb: 'Ten-bay CD-R tower. Burns blank discs into bootlegs—pair with a duplicator to stop coastering batches.' },

  { id: 'camera', dept: 'Security & Gadgets', sku: 'MC-CCTV-AI', aisle: 'Aisle 11 · Loss Prev', pic: PIC.cam, tag: 'IN-STORE', blurb: 'Wide-angle smart security cam. Spots raids early, helps defend the room, and catches table cheats.' },
  { id: 'fobdoor', dept: 'Security & Gadgets', sku: 'MC-RFID-99', aisle: 'Aisle 11 · Access', pic: PIC.cam, blurb: 'Wall-mounted RFID key-fob door controller. Keeps casual burglars out and slows down raids.' },
  { id: 'scanner', dept: 'Security & Gadgets', sku: 'MC-RF-SWEEP', aisle: 'Aisle 11 · Counter-Surv', pic: PIC.cam, blurb: 'Wideband RF tracker sweeper. Finds hidden GPS bugs on stolen cars before they hit your lift.' },
  { id: 'drone', dept: 'Security & Gadgets', sku: 'MC-UAV-SCOUT', aisle: 'Front Counter', pic: PIC.drone, tag: 'NO RETURNS', blurb: 'Pocketable camera drone you carry on you. Fly ahead to scout rooftops and tag guards.' },

  { id: 'duplicator', dept: 'Peripherals & Cooling', sku: 'MC-DUP-PRO', aisle: 'Aisle 6 · Optical', pic: PIC.rack, blurb: 'Hardware verify bridge that plugs into one computer so your disc towers stop burning duds.' },
  { id: 'simcheck', dept: 'Peripherals & Cooling', sku: 'MC-SIM-TST', aisle: 'Aisle 9 · Telecom', pic: PIC.pc, blurb: 'Benchtop SIM & IMEI tester. Stops burner phones built in this room from bricking.' },
  { id: 'cooler', dept: 'Peripherals & Cooling', sku: 'MC-BTU-18K', aisle: 'Aisle 12 · Thermal', pic: PIC.cool, tag: 'BUNDLE SAVE', blurb: 'Commercial room chiller. Cools 6 extra rigs, render nodes, or crystal tanks before thermal throttling hits.' },
  { id: 'gamedesk', dept: 'Peripherals & Cooling', sku: 'MC-LAN-99', aisle: 'Aisle 14 · Gaming', pic: PIC.pc, blurb: 'CRT LAN battle station. Turns your place into a gaming den and attracts local hackers looking for work.' },
  { id: 'arcade', dept: 'Peripherals & Cooling', sku: 'MC-JAMMA-01', aisle: 'Aisle 14 · Gaming', pic: PIC.arcade, blurb: 'Coin-op cabinet that pulls in hustlers and quarters. Pairs cleanly with LAN desks or gambling tables.' },
];

const lower = (k: Item) => ITEMS[k].name.toLowerCase();
const goods = (o: Partial<Record<Item, number>>) => (Object.keys(o) as Item[]).map(k => `${o[k]} ${lower(k)}`).join(' + ');

export function macroCenterPage(g: Game, state: MacroState, panel?: Panel): HTMLElement {
  const { sim } = g, cash = sim.state.dirty;
  const places = sim.owned().filter(b => b.status === 'owned');
  if (!places.some(b => b.lot === state.lot)) state.lot = sim.home().lot;
  if (!DEPTS.includes(state.dept as typeof DEPTS[number])) state.dept = 'All Tech';

  const used = powerUsed(sim, state.lot), cap = powerCap(sim, state.lot);
  const meter = el('span', `meter${used >= cap ? ' full' : ''}`, el('i'), el('b', '', `${used} / ${cap} kW`));
  meter.querySelector('i')!.style.width = `${Math.min(100, cap ? (used / cap) * 100 : 100)}%`;

  const wrap = el('div', 'mc');
  wrap.append(
    el('div', 'mc-top',
      el('span', '', 'Macro Center · 25+ Aisles of Beige Metal & Thermal Paste · Walk-In Only* (*We Drone It)'),
      el('div', 'links', el('span', '', 'BYOPC Builder'), el('span', '', 'Yellow Sticker Open-Box'), el('span', '', 'Rebate Forms (Lost)'))),
    el('div', 'mc-head',
      el('div', 'mc-logo', el('b', '', 'MACRO ', el('em', '', 'CENTER')), el('small', '', 'COMPUTERS · RIGS · SURVEILLANCE · OVERCLOCKING')),
      el('div', 'mc-meta',
        el('span', 'tag', 'LIMIT 1 PER HOUSEHOLD (UNLESS CASH)'),
        el('div', '', `Cash on hand: ${money(cash)} · Curbsided in ~1 hr`))),
  );

  // Deliver-to bar + live power meter
  const bar = el('div', 'mc-bar', el('span', 'lbl', 'Ship / Drone to:'));
  for (const b of places) {
    const btn = el('button', 'place', sim.lotName(b.lot));
    btn.type = 'button';
    btn.setAttribute('aria-pressed', String(b.lot === state.lot));
    btn.onclick = () => { g.sfx('click'); panel?.act(() => { state.lot = b.lot; }); };
    bar.append(btn);
  }
  bar.append(el('span', 'pwr', el('span', '', 'Room Power:'), meter));
  wrap.append(bar);

  // Department tabs
  const tabs = el('div', 'mc-tabs');
  for (const d of DEPTS) {
    const btn = el('button', '', d);
    btn.type = 'button';
    btn.setAttribute('aria-pressed', String(state.dept === d));
    btn.onclick = () => { g.sfx('click'); panel?.act(() => { state.dept = d; }); };
    tabs.append(btn);
  }
  wrap.append(tabs);

  // Hero banner
  wrap.append(el('div', 'mc-hero',
    el('div', 'left',
      el('b', '', 'BYOPC · BUILD YOUR OWN OPERATION'),
      el('p', '', 'Free 32MB thumb drive with any $800 rig purchase* (*Out of stock since Tuesday). Check your room kW meter before stacking rigs & nodes!')),
    el('div', 'right',
      el('strong', '', 'IN-STORE PRICE'),
      el('span', '', 'No mail-in rebates'), el('br'),
      el('span', '', 'Ask a guy in a blue vest'))));

  if (sim.state.orders.length) {
    wrap.append(el('div', 'mc-track', `🛸 Drone dispatch en route: ${sim.state.orders.map(o => `${FURN[o.furn].name} (${sim.lotName(o.lot)})`).join(', ')}`));
  }
  if (state.bought && performance.now() - state.bought.at < 8000) {
    wrap.append(el('div', 'mc-toast', `Receipt printed: ${state.bought.name} dispatched to ${sim.lotName(state.lot)}. Keep the box for our 15-minute warranty.`));
  }

  // Product grid
  const grid = el('div', 'mc-grid');
  const shown = state.dept === 'All Tech' ? CATALOG : CATALOG.filter(c => c.dept === state.dept);
  for (const item of shown) {
    let name: string, price: number, pic: string, specLine: string | undefined, off: string | undefined, buyRun: () => Result;
    const tags: { text: string; bad?: boolean; good?: boolean }[] = [];

    if (item.id === 'drone') {
      name = 'Camera drone';
      price = DRONE_COST;
      pic = item.pic;
      off = sim.state.drone ? 'Already owned' : cash < DRONE_COST ? 'Need cash' : undefined;
      buyRun = () => sim.buyDrone();
      tags.push({ text: 'carried gadget', good: true });
    } else {
      const k = item.id, f = FURN[k], kw = drawOf(k), risk = hazardOf(k), r = f.recipe;
      const out = r && (Object.keys(r.out)[0] as Item | undefined);
      const stops = HAZARDS.filter(h => h.guard.includes(k)).map(h => h.risk);
      name = f.name;
      price = f.cost;
      pic = out ? icon(out) : item.pic;
      specLine = r ? `${goods(r.needs)} → ${r.clicks ? `${r.clicks} clicks` : r.cash ? money(r.cash) : goods(r.out)}` : f.note;
      if (kw) tags.push({ text: powerShort(sim, state.lot, k) ? `${kw} kW (over cap!)` : `${kw} kW`, bad: !!powerShort(sim, state.lot, k) });
      if (risk) tags.push({ text: `⚠ ${risk.risk}` });
      for (const s of stops) tags.push({ text: `stops ${s}`, good: true });
      off = cash < f.cost ? 'Need cash' : undefined;
      buyRun = () => sim.order(k, state.lot);
    }

    const img = el('img'); img.src = pic; img.alt = '';
    const buy = el('button', 'buy', off ?? 'Buy now');
    buy.type = 'button';
    buy.disabled = !!off;
    buy.onclick = () => {
      panel?.act(() => {
        const res = buyRun();
        g.sfx(res.ok ? 'mail' : 'deny');
        if (res.ok) state.bought = { name, at: performance.now() };
        return res;
      });
    };

    grid.append(el('div', 'mc-card',
      el('div', 'top', img, el('div', '',
        el('div', 'sku', item.sku),
        el('div', 'name', name),
        el('div', 'aisle', `● In Stock · ${item.aisle}`))),
      el('p', 'blurb', item.blurb),
      ...(specLine ? [el('div', 'spec', specLine)] : []),
      ...(tags.length ? [el('div', 'tags', ...tags.map(t => el('span', t.bad ? 'bad' : t.good ? 'good' : '', t.text)))] : []),
      el('div', 'foot',
        el('div', 'price', ...(item.tag ? [el('span', 'save', item.tag)] : []), el('b', '', money(price))),
        buy)));
  }

  wrap.append(grid);
  wrap.append(el('p', 'mc-fine', 'Macro Center is not responsible for blown breakers, melted thermal paste, or federal subpoenas. All computer & rig orders drop outside your selected property.'));
  return wrap;
}
