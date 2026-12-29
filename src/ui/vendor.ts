import type { Game } from '../game/game';
import { ITEMS, type Item } from '../sim/data';
import { ENERGY, me } from '../sim/needs';
import { money, type Result } from '../sim/sim';
import type { Panel, Row, View } from './panel';

export type VendorKind = 'cart' | 'vendor' | 'oils' | 'news' | 'foodline';

const ok = (text: string): Result => ({ ok: true, text });
const no = (text: string): Result => ({ ok: false, text });

function buyPocket(g: Game, item: Item, qty: number, price: number, note?: string): Result {
  const { sim } = g, s = sim.state;
  if (s.dirty < price) return no(`You need ${money(price)} in cash.`);
  if (sim.pocketRoom(item) < qty) return no('Not enough pocket room.');
  s.dirty -= price;
  s.bag[item] += qty;
  g.sfx('cash', 0.5);
  return ok(note ?? `Picked up ${qty > 1 ? `${qty} × ` : ''}${ITEMS[item].name.toLowerCase()}.`);
}

function eatHot(g: Game, price: number, energy: number, health: number, line: string): Result {
  const { sim } = g, s = sim.state;
  if (s.dirty < price) return no(`You need ${money(price)} in cash.`);
  s.dirty -= price;
  g.sfx('cash', 0.5);
  g.sfx('chew');
  me(sim).energy = Math.min(100, me(sim).energy + energy);
  s.health = Math.min(100, s.health + health);
  return ok(line);
}

const META: Record<VendorKind, { title: string; sub: string; blurb: string }> = {
  cart: { title: 'Street Food Cart', sub: 'Cash only · limited street stock', blurb: '"Fresh off the grill. Quick bite, cold water, keep moving."' },
  foodline: { title: 'Food Truck', sub: 'Cash only · hot plates to go', blurb: '"Best thing on wheels. Get the hot sauce."' },
  vendor: { title: 'Sidewalk Stand', sub: 'Cash only · street-table stock', blurb: '"Blank discs, plain tees, tarps. No receipts, no questions."' },
  oils: { title: 'Perfume Oil Table', sub: 'Cash only · small bottles & oils', blurb: '"Black musk, white musk, spare glass bottles. One drop lasts till Sunday."' },
  news: { title: 'Newsstand', sub: 'Cash only · papers & pocket essentials', blurb: '"Papers, cold drinks, snacks, and a spare SIM if you need one."' },
};

/** Opens a compact, limited-stock street stand shop panel. */
export function openVendor(g: Game, panel: Panel, kind: VendorKind) {
  panel.open((): View => {
    const { sim } = g, s = sim.state, m = META[kind];
    const rows: Row[] = [{ p: m.blurb }];
    if (kind === 'cart') {
      rows.push(
        { label: `Hot dog off the grill · ${money(6)}`, main: true, note: `+${ENERGY.snack} energy, +8 health (eat now)`, off: s.dirty < 6, run: () => eatHot(g, 6, ENERGY.snack, 8, 'Greasy, salty, and exactly right.') },
        { icon: 'snacks', label: `Wrapped snack to go · ${money(6)}`, note: 'Fits in your pockets (press Q to eat)', off: s.dirty < 6 || sim.pocketRoom('snacks') < 1, run: () => buyPocket(g, 'snacks', 1, 6, 'Wrapped up in your pocket.') },
        { icon: 'water', label: `Cold water bottle · ${money(3)}`, note: '1 water bottle in pockets', off: s.dirty < 3 || sim.pocketRoom('water') < 1, run: () => buyPocket(g, 'water', 1, 3) },
      );
    } else if (kind === 'foodline') {
      rows.push(
        { label: `Hot plate with hot sauce · ${money(10)}`, main: true, note: `+${ENERGY.snack + 14} energy, +16 health (eat now)`, off: s.dirty < 10, run: () => eatHot(g, 10, ENERGY.snack + 14, 16, 'Hot, heavy, and worth the wait.') },
        { icon: 'snacks', label: `Taco pack to go · ${money(6)}`, note: '1 snack in pockets', off: s.dirty < 6 || sim.pocketRoom('snacks') < 1, run: () => buyPocket(g, 'snacks', 1, 6) },
        { icon: 'water', label: `Cold water bottle · ${money(3)}`, note: '1 water bottle in pockets', off: s.dirty < 3 || sim.pocketRoom('water') < 1, run: () => buyPocket(g, 'water', 1, 3) },
      );
    } else if (kind === 'vendor') {
      rows.push(
        { icon: 'discs', label: `Stack of 3 blank discs · ${money(12)}`, note: 'Fits in your pockets', off: s.dirty < 12 || sim.pocketRoom('discs') < 3, run: () => buyPocket(g, 'discs', 3, 12) },
        { icon: 'tees', label: `Plain cotton tee · ${money(10)}`, note: '1 blank tee in pockets', off: s.dirty < 10 || sim.pocketRoom('tees') < 1, run: () => buyPocket(g, 'tees', 1, 10) },
        { icon: 'tarp', label: `Crate cover tarp · ${money(20)}`, note: 'Hides contraband crates in the street', off: s.dirty < 20 || sim.pocketRoom('tarp') < 1, run: () => buyPocket(g, 'tarp', 1, 20) },
      );
    } else if (kind === 'oils') {
      rows.push(
        { label: `Dab of black musk oil · ${money(8)}`, main: true, note: 'Freshens you up (+12 energy)', off: s.dirty < 8, run: () => eatHot(g, 8, 12, 0, '"Sharp. People notice when you walk in."') },
        { icon: 'empties', label: `4 empty glass bottles · ${money(5)}`, note: 'Fits in your pockets', off: s.dirty < 5 || sim.pocketRoom('empties') < 4, run: () => buyPocket(g, 'empties', 4, 5) },
        { icon: 'water', label: `Cold water bottle · ${money(3)}`, note: '1 water bottle in pockets', off: s.dirty < 3 || sim.pocketRoom('water') < 1, run: () => buyPocket(g, 'water', 1, 3) },
      );
    } else if (kind === 'news') {
      rows.push(
        { label: `Buy today's paper · ${money(2)}`, main: true, note: 'Check the latest city headline', off: s.dirty < 2, run: () => { if (s.dirty < 2) return no('You need $2.'); s.dirty -= 2; g.sfx('cash', 0.4); return ok(s.news[0] ?? 'Slow news day — nothing worth printing.'); } },
        { icon: 'snacks', label: `Pocket snacks · ${money(5)}`, note: '1 snack in pockets', off: s.dirty < 5 || sim.pocketRoom('snacks') < 1, run: () => buyPocket(g, 'snacks', 1, 5) },
        { icon: 'water', label: `Cold water bottle · ${money(3)}`, note: '1 water bottle in pockets', off: s.dirty < 3 || sim.pocketRoom('water') < 1, run: () => buyPocket(g, 'water', 1, 3) },
        { icon: 'sims', label: `Prepaid SIM card · ${money(16)}`, note: '1 SIM card in pockets', off: s.dirty < 16 || sim.pocketRoom('sims') < 1, run: () => buyPocket(g, 'sims', 1, 16) },
      );
    }
    return { title: m.title, tone: 'cash', sub: `${m.sub} · ${money(s.dirty)} cash`, rows };
  });
}
