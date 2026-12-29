/**
 * Seers & Buck (HomeDirect 99) — late-90s Sears-inspired department store satire for apartment furnishings.
 * Orders go through the standard `sim.order(kind, lot)` crate delivery pipeline.
 */
import './seers.css';
import { FURN, type FurnKind } from '../sim/data';
import { money } from '../sim/sim';
import type { Game } from '../game/game';
import { el } from './hubdom';
import type { Panel } from './panel';

export interface SeersState { lot: number; dept: string; bought?: { name: string; at: number } }

const svg = (body: string) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges">${body}</svg>`)}`;
const PIC: Record<string, string> = {
  bed: svg('<path fill="#6a4424" d="M1 4h2v10H1zM13 8h2v6h-2zM2 9h12v3H2z"/><path fill="#fff3d6" d="M3 6h4v3H3z"/><path fill="#364e73" d="M7 6h6v3H7z"/><path fill="#b85538" d="M10 6h2v3h-2z"/>'),
  night: svg('<path fill="#8a5a32" d="M3 4h10v10H3z"/><path fill="#b57d4d" d="M2 3h12v2H2zM4 6h8v3H4z"/><path fill="#ffd23c" d="M7 7h2v1H7z"/>'),
  sofa: svg('<path fill="#5a6e46" d="M1 7h14v5H1z"/><path fill="#82946a" d="M2 5h12v4H2z"/><path fill="#8a5a32" d="M1 12h2v2H1zM13 12h2v2h-2z"/>'),
  plum: svg('<path fill="#602942" d="M1 7h14v6H1z"/><path fill="#a74767" d="M2 4h12v5H2z"/><path fill="#f4b16c" d="M4 6h1v1H4zM8 5h1v1H8zM11 6h1v1h-1z"/>'),
  lamp: svg('<path fill="#d4a457" d="M6 12h4v2H6zM7 8h2v4H7z"/><path fill="#227475" d="M5 9h6v3H5z"/><path fill="#ffda94" d="M4 3h8v5H4z"/>'),
  tree: svg('<path fill="#282a30" d="M7 2h2v12H7zM5 13h6v2H5z"/><path fill="#a03427" d="M3 4h4v2H3z"/><path fill="#226265" d="M9 6h4v2H9z"/><path fill="#d18b33" d="M3 8h4v2H3z"/>'),
  media: svg('<path fill="#5a3c24" d="M2 10h12v4H2z"/><path fill="#3a3c42" d="M3 3h10v7H3z"/><path fill="#80c8f0" d="M4 4h7v5H4z"/>'),
  denim: svg('<path fill="#3a5e96" d="M1 7h14v5H1z"/><path fill="#527fba" d="M2 5h12v4H2z"/><path fill="#deb169" d="M3 6h3v2H3z"/><path fill="#a54932" d="M12 6h2v4h-2z"/>'),
  recline: svg('<path fill="#86402c" d="M3 4h10v9H3z"/><path fill="#b15838" d="M4 3h8v7H4z"/><path fill="#262830" d="M4 13h8v2H4z"/>'),
  stereo: svg('<path fill="#50352a" d="M1 4h4v10H1zM11 4h4v10h-4z"/><path fill="#262830" d="M5 4h6v10H5z"/><path fill="#ef9f44" d="M6 5h4v1H6z"/><path fill="#5badbc" d="M6 7h4v1H6z"/><path fill="#8bca9a" d="M6 9h4v1H6z"/>'),
  dinette: svg('<path fill="#338282" d="M2 5h12v2H2z"/><path fill="#ffedc5" d="M3 4h10v2H3z"/><path fill="#d2d5d4" d="M7 7h2v6H7zM4 13h8v2H4z"/>'),
  rug: svg('<path fill="#354a68" d="M1 3h14v10H1z"/><path fill="#af4734" d="M2 4h12v8H2z"/><path fill="#f0c685" d="M4 6h8v4H4z"/><path fill="#45818b" d="M6 7h4v2H6z"/>'),
};

interface CatalogItem { kind: FurnKind; dept: 'Bedroom' | 'Living Room' | 'Lighting' | 'Tables & Media' | 'Dining & Rugs'; sku: string; pic: string; blurb: string; fakeWas: number }

const ITEMS: CatalogItem[] = [
  { kind: 'twinbed', dept: 'Bedroom', sku: 'SB-1042-OAK', pic: PIC.bed, fakeWas: 399, blurb: 'Solid oak-adjacent frame with "Dormitory Chic" striped quilt. Sleeps one hustler or two very polite roommates.' },
  { kind: 'bed', dept: 'Bedroom', sku: 'SB-1001-STD', pic: PIC.bed, fakeWas: 299, blurb: 'Standard full mattress on pine slats. Guaranteed to stop squeaking once you stop moving.' },
  { kind: 'nightstand', dept: 'Bedroom', sku: 'SB-1088-NST', pic: PIC.night, fakeWas: 159, blurb: 'One-drawer bedside stand with genuine brass-colored knob. Ideal for receipts you should probably shred.' },
  { kind: 'denimsofa', dept: 'Living Room', sku: 'SB-2301-DNM', pic: PIC.denim, fakeWas: 599, blurb: 'Washed-denim Manhattan three-seater with woven arm runner. Looks like a sitcom apartment you cannot afford.' },
  { kind: 'recliner', dept: 'Living Room', sku: 'SB-2308-RCL', pic: PIC.recline, fakeWas: 449, blurb: 'Rust suede lounge chair with solid-wood kickback lever. Tested for 14-hour Sundays.' },
  { kind: 'railsofa', dept: 'Living Room', sku: 'SB-2110-ASH', pic: PIC.sofa, fakeWas: 549, blurb: 'Exposed ash rails, moss-green cushions, and one mustard throw pillow sewn with quiet resentment.' },
  { kind: 'railchair', dept: 'Living Room', sku: 'SB-2112-CHR', pic: PIC.sofa, fakeWas: 299, blurb: 'Matching ash-rail armchair. Sit like a man who owns two laundromats and reports one.' },
  { kind: 'chsofa', dept: 'Living Room', sku: 'SB-2204-PLM', pic: PIC.plum, fakeWas: 699, blurb: 'Scalloped 1978 parlor velvet loveseat with brass tufting. Guests will assume you know a guy.' },
  { kind: 'chchair', dept: 'Living Room', sku: 'SB-2206-PLC', pic: PIC.plum, fakeWas: 389, blurb: 'Plum channel-back armchair. Plush enough to nap off a bad Tuesday.' },
  { kind: 'sofa', dept: 'Living Room', sku: 'SB-2002-CLB', pic: PIC.sofa, fakeWas: 279, blurb: 'No-nonsense rust-brown apartment sofa. Stain-resistant against almost every 1999 beverage.' },
  { kind: 'uplighter', dept: 'Lighting', sku: 'SB-3071-HAL', pic: PIC.tree, fakeWas: 199, blurb: '300-watt halogen torchiere with swing-arm reading cone. Warms the ceiling and doubles as a fire-code conversation starter.' },
  { kind: 'cerlamp', dept: 'Lighting', sku: 'SB-3015-TEL', pic: PIC.lamp, fakeWas: 129, blurb: 'Glazed teal earthenware table lamp with warm parchment shade. Tastefully hides water rings.' },
  { kind: 'treelamp', dept: 'Lighting', sku: 'SB-3044-MID', pic: PIC.tree, fakeWas: 229, blurb: 'Three-arm mid-century floor lamp. Point three colored cones at whichever corner you forgot to sweep.' },
  { kind: 'lamp', dept: 'Lighting', sku: 'SB-3009-LAV', pic: PIC.lamp, fakeWas: 89, blurb: 'Hypnotic purple lava column. UL listing pending since 1994.' },
  { kind: 'vidconsole', dept: 'Tables & Media', sku: 'SB-4120-VHS', pic: PIC.media, fakeWas: 499, blurb: 'Honey-oak entertainment unit with Hi-Fi VCR, ten unlabeled tapes, and a 27-inch tube TV on top. Tracking knob sold pre-drifted.' },
  { kind: 'stereorack', dept: 'Tables & Media', sku: 'SB-4145-HIF', pic: PIC.stereo, fakeWas: 459, blurb: 'Triple-deck receiver tower flanked by twin wood-grain speakers and a bottom shelf of records nobody admits owning.' },
  { kind: 'ovaltable', dept: 'Tables & Media', sku: 'SB-4055-OVL', pic: PIC.night, fakeWas: 229, blurb: 'Pedestal oval coffee table, pre-staged with yesterday\'s paper, a jade mug, and a remote with dead batteries.' },
  { kind: 'phonestand', dept: 'Tables & Media', sku: 'SB-4062-TEL', pic: PIC.night, fakeWas: 179, blurb: 'Hallway telephone stand complete with cream desk phone and a 1,400-page Yellow Pages you will only use as a doorstop.' },
  { kind: 'table', dept: 'Tables & Media', sku: 'SB-4010-TBL', pic: PIC.night, fakeWas: 129, blurb: 'Sturdy four-leg utility table. Officially for dining; realistically for stacking unmarked crates.' },
  { kind: 'tv', dept: 'Tables & Media', sku: 'SB-4088-CRT', pic: PIC.media, fakeWas: 249, blurb: '27-inch curved glass CRT with rabbit ears. Weighs 94 lbs—free curb drop, stairs are your problem.' },
  { kind: 'bftable', dept: 'Dining & Rugs', sku: 'SB-5012-DIN', pic: PIC.dinette, fakeWas: 269, blurb: 'Retro chrome-pedestal breakfast table with jade edge banding and a complimentary diner condiment caddy.' },
  { kind: 'vinylchair', dept: 'Dining & Rugs', sku: 'SB-5014-VNY', pic: PIC.dinette, fakeWas: 139, blurb: 'Tubular chrome dinette chair upholstered in wipe-clean jade vinyl. Tucks right under the breakfast table.' },
  { kind: 'diamondrug', dept: 'Dining & Rugs', sku: 'SB-5090-RUG', pic: PIC.rug, fakeWas: 289, blurb: 'Navy, rust, and sand geometric area rug. Covers hardwood scuffs and ties any safehouse together.' },
];

const DEPTS = ['All Furnishings', 'Bedroom', 'Living Room', 'Lighting', 'Tables & Media', 'Dining & Rugs'] as const;

export function seersPage(g: Game, state: SeersState, panel?: Panel): HTMLElement {
  const { sim } = g, places = sim.owned().filter(b => b.status === 'owned');
  if (!places.some(b => b.lot === state.lot)) state.lot = sim.home().lot;
  if (!DEPTS.includes(state.dept as typeof DEPTS[number])) state.dept = 'All Furnishings';

  const wrap = el('div', 'seers');
  wrap.append(
    el('div', 'seers-top',
      el('span', '', 'Seers & Buck Online · Est. 1893 · "Better Than Sitting on Milk Crates"'),
      el('div', 'links', el('span', '', 'Seers Credit Card (Denied)'), el('span', '', 'Find a Store (Closed)'), el('span', '', 'Customer Service (Busy)'))),
    el('div', 'seers-head',
      el('div', 'seers-logo', el('b', '', 'SEERS & BUCK'), el('small', '', 'Life. Adequately Furnished.')),
      el('div', 'seers-note', el('div', '', 'Cash on Curb-Drop Delivery · ', el('b', '', 'No Returns')), el('div', '', `Cash on hand: ${money(sim.state.dirty)}`))),
  );

  // Blue deliver-to bar with orange GO button
  const bar = el('div', 'seers-bar', el('span', 'lbl', 'Deliver to:'));
  for (const b of places) {
    const btn = el('button', 'place', sim.lotName(b.lot));
    btn.type = 'button';
    btn.setAttribute('aria-pressed', String(b.lot === state.lot));
    btn.onclick = () => { g.sfx('click'); panel?.act(() => { state.lot = b.lot; }); };
    bar.append(btn);
  }
  bar.append(el('span', 'go', 'GO'));
  wrap.append(bar);

  // Left department sidebar + flaming Deal of the Day
  const nav = el('div', 'seers-nav', el('h4', '', 'View All Departments'));
  for (const d of DEPTS) {
    const btn = el('button', '', el('span', '', d), el('span', '', '+'));
    btn.type = 'button';
    btn.setAttribute('aria-pressed', String(state.dept === d));
    btn.onclick = () => { g.sfx('click'); panel?.act(() => { state.dept = d; }); };
    nav.append(btn);
  }
  const deal = ITEMS[sim.state.day % ITEMS.length], dealSpec = FURN[deal.kind];
  nav.append(el('div', 'seers-deal',
    el('div', 'flame', '🔥 DEAL OF THE DAY 🔥'),
    el('b', '', dealSpec.name),
    el('div', '', el('span', 'was', `WAS ${money(deal.fakeWas)}`), ' ', el('span', 'now', money(dealSpec.cost))),
    el('small', '', 'Save on a list price we invented this morning!')));

  // Right body: classic Sears 15% OFF hero + grid
  const body = el('div', 'seers-body');
  body.append(el('div', 'seers-hero',
    el('div', 'big', '15%*', el('span', '', 'OFF NOTHING')),
    el('div', 'copy',
      el('b', '', 'All Apartment Furnishings & Questionable Velvet On Sale'),
      el('p', '', 'Plus extra 5% off with a Seers Card (which you do not qualify for) and FREE CURB-DROP DELIVERY. *15% promotion expired Thursday, 1997.'),
      el('span', 'badge', 'ends Thursday'))));

  if (state.bought && performance.now() - state.bought.at < 8000) {
    body.append(el('div', 'seers-toast', `Order confirmed: ${state.bought.name} dropped outside ${sim.lotName(state.lot)}. Haul it inside yourself—our union stops at the curb.`));
  }

  const list = state.dept === 'All Furnishings' ? ITEMS : ITEMS.filter(q => q.dept === state.dept);
  const grid = el('div', 'seers-grid');
  for (const it of list) {
    const spec = FURN[it.kind], canAfford = sim.state.dirty >= spec.cost;
    const img = el('img'); img.src = it.pic; img.alt = '';
    const buy = el('button', 'buy', canAfford ? 'Order Now' : 'Need Cash');
    buy.type = 'button'; buy.disabled = !canAfford;
    buy.onclick = () => {
      panel?.act(() => {
        const r = sim.order(it.kind, state.lot);
        g.sfx(r.ok ? 'mail' : 'deny');
        if (r.ok) state.bought = { name: spec.name, at: performance.now() };
        return r;
      });
    };
    grid.append(el('div', 'seers-card',
      el('div', 'top',
        el('div', 'pic', img),
        el('div', '', el('span', 'name', spec.name), el('span', 'sku', `Item #${it.sku} · ${it.dept}`), el('p', 'blurb', it.blurb))),
      el('div', 'foot',
        el('div', 'price', el('b', '', money(spec.cost)), el('s', '', money(it.fakeWas))),
        buy)));
  }
  body.append(grid);
  wrap.append(el('div', 'seers-main', nav, body));
  return wrap;
}
