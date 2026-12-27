import type { Game } from '../game/game';
import { looks, startWreck, wreckNote } from '../game/fronts';
import { groundOf, knows, wonOver } from '../sim/squeeze';
import { around, canPush, closeFront, dailyTake, errandOf, frontAt, grow, growTime, letOff, payersOf, promised, pullBack, refusalOf, sendCrew, settle, tillOf } from '../sim/fronts';
import { isBackroom } from '../sim/risks';
import { away } from '../sim/crew';
import { crewAt, low } from '../sim/rivals';
import { called } from '../sim/rise';
import { money, type Biz } from '../sim/sim';
import { lotOf, lotPoint } from '../world/city';
import type { Screen } from './features';
import type { Row } from './panel';

const signed = (n: number) => `${n < 0 ? '-' : '+'}${money(Math.abs(n))}`;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** Which way a corner lies from a shop, as people would say it. */
function heading(g: Game, lot: number, corner: number) {
  const a = g.city.corners[g.city.lots[lotOf(lot)].corner], b = g.city.corners[corner], x = b.x - a.x, z = b.z - a.z, far = Math.max(Math.abs(x), Math.abs(z)) * 0.4;
  return [z < -far ? 'north' : z > far ? 'south' : '', x > far ? 'east' : x < -far ? 'west' : ''].join('');
}
function purse(g: Game, lot: number): Row[] {
  const n = Math.round(tillOf(g.sim, lot)), all = payersOf(g.sim, lot).length, shops = all ? `from ${plural(all, 'shop')} nearby` : 'nobody nearby pays yet';
  const rows: Row[] = [{ h: 'Envelopes', tone: 'cash', n: `${signed(dailyTake(g.sim, lot))} a day` }];
  if (n) rows.push({ label: n > 0 ? `Pick up ${money(n)}` : `Cover the ${money(-n)} they are short`, tone: n < 0 ? 'bad' : undefined, main: n > 0, note: n > 0 ? shops : 'Leave it too long and you lose the front', run: () => { const r = settle(g.sim, lot); if (r.ok) g.sfx('cash'); return r; } });
  else rows.push({ p: all ? `Nothing waiting. Envelopes come in at midnight ${shops}.` : 'Nothing waiting, and nobody nearby pays you yet.' });
  const b = g.sim.bizAt(lot);
  if (n > 0 && b && isBackroom(g.sim, b)) rows.push({ p: 'Envelopes left lying here overnight can be stolen. A camera or a guard makes that rarer, and money in a safe stays.' });
  return rows;
}
/** Growing a front, for the talk with its owner. */
function corners(g: Game, b: Biz): Row[] {
  const { sim } = g, f = frontAt(sim, b.lot); if (!f) return [];
  const rows: Row[] = [{ h: 'Grow into the next corner', tone: 'you', n: `${f.grown.length} / ${f.most}` }];
  if (f.next >= 0) rows.push({ label: `Moving into ${g.city.corners[f.next].name}`, note: `About ${Math.ceil(f.left)} hours left. Press to call it off`, run: () => pullBack(sim, b.lot, f.next) });
  for (const c of around(sim, b.lot)) {
    const name = `${g.city.corners[c.id].name}, ${heading(g, b.lot, c.id)}`, shops = c.shops.length ? plural(c.shops.length, 'shop') : 'no shops';
    if (c.is === 'growing') continue;
    if (f.grown.includes(c.id)) rows.push({ label: `Leave ${name}`, note: `${c.is === 'rival' ? `The ${sim.factionName(sim.control(c.id))} hold it now · ` : ''}costs ${money(c.cost)} a day · ${shops}`, run: () => pullBack(sim, b.lot, c.id) });
    else rows.push({ label: name, note: c.is === 'rival' ? `Held by the ${sim.factionName(sim.control(c.id))}` : c.is === 'yours' ? 'Already yours' : c.is === 'crew' ? `Deal with ${called(sim, crewAt(sim, c.id)!)} first` : c.is === 'deal' ? `You promised ${low(sim, promised(sim, c.id)!)} to stay away` : `${money(c.cost)} a day · ${shops} · about ${growTime(f)} hours`, off: c.is !== 'open' || f.next >= 0 || f.grown.length >= f.most, run: () => grow(sim, b.lot, c.id) });
  }
  rows.push({ label: 'Hand the front back', tone: 'bad', note: 'You keep the envelopes and lose its corners', run: () => closeFront(sim, b.lot) });
  return rows;
}

export const frontsScreen: Screen = {
  shop(g, b, p, panel) {
    const { sim } = g, mine = sim.control(sim.lot(b).corner) === 0, ground = groundOf(sim, b), paid = !!ground?.client && knows(sim, b.lot);
    if (b.faction === 0) return [...purse(g, b.lot), ...corners(g, b)];
    if (b.faction !== -1 || b.status === 'shut' || sim.kind(b) === 'bank') return [];
    const rows: Row[] = [{ h: 'Protection', tone: 'bad', n: `${money(sim.protection(b))} a day` }], said = refusalOf(sim, b.lot);
    if (b.protect) return [...rows, { p: `${p.first} pays you, as long as ${wonOver(sim, b.lot) ? 'the gang on this corner lets it be' : 'you hold the corner'}.${b.till < sim.protection(b) ? ' Business is bad, so the envelope is thin.' : ''}` }, { label: 'Let them off paying', note: 'Trust +2', run: () => letOff(sim, b) }];
    if (!mine && !ground) return [...rows, { label: 'Ask for protection money', note: 'Only on a corner you hold', off: true, run: () => {} }];
    rows.push({ label: paid ? 'Ask them to pay you instead' : said ? 'Ask again for protection money' : 'Ask for protection money', tone: ground ? 'bad' as const : undefined, note: ground ? `${paid ? 'They pay the gang here' : 'On a gang\'s corner'}. Needs real trust, or force, and word gets back` : said ? `They want ${sim.trustFor('protect', p)} trust, or a reason to be scared` : 'They may refuse', run: () => sim.askProtection(b) });
    if (said) rows.push({ label: 'Smash the place up', tone: 'bad', off: !canPush(sim, b), note: canPush(sim, b) ? `${looks(g, b)}. Loud, and it brings police` : 'They have had enough for one day', run: () => { panel.close(); startWreck(g, b); } });
    return rows;
  },
  crew(g, p) {
    const { sim } = g, e = errandOf(sim, p); if (p.crew !== 'guard' || away(sim, p)) return [];
    if (e) return [{ p: `On the way to ${sim.lotName(e.lot)} to have a word.` }];
    const all = sim.state.biz.filter(b => canPush(sim, b)).slice(0, 5); if (!all.length) return [];
    return [{ h: 'Send them to smash up', tone: 'bad' }, ...all.map(b => ({ label: sim.lotName(b.lot), note: `${sim.state.people[b.owner].first} won't pay`, run: () => sendCrew(sim, p, b) }))];
  },
  page: {
    Empire(g) {
      const { sim } = g, spots = sim.owned().filter(b => frontAt(sim, b.lot) || tillOf(sim, b.lot) || payersOf(sim, b.lot).length); if (!spots.length) return [];
      const go = (lot: number) => () => { g.waypoint = { ...lotPoint(g.city.lots[lotOf(lot)], 0), label: sim.lotName(lot) }; return 'Marked on your map.'; };
      const no = sim.state.biz.filter(b => refusalOf(sim, b.lot) && !b.protect);
      return [{ h: 'Fronts and envelopes', tone: 'cash', n: signed(spots.reduce((n, b) => n + dailyTake(sim, b.lot), 0)) },
        ...spots.map(b => { const n = Math.round(tillOf(sim, b.lot)), f = frontAt(sim, b.lot); return { label: sim.lotName(b.lot), tone: n < 0 ? 'bad' as const : undefined, note: [n > 0 ? `${money(n)} waiting` : n < 0 ? `${money(-n)} short` : 'empty', `${signed(dailyTake(sim, b.lot))} a day`, f?.next !== undefined && f.next >= 0 ? `moving into ${g.city.corners[f.next].name}` : f ? plural(1 + f.grown.length, 'corner') : ''].filter(Boolean).join(' · '), run: go(b.lot) }; }),
        ...(no.length ? [{ h: 'Refuse to pay', tone: 'bad' as const, n: no.length }, ...no.map(b => ({ label: sim.lotName(b.lot), note: `${sim.name(sim.state.people[b.owner])}${refusalOf(sim, b.lot)!.pushed ? ' · shaken' : ''}`, run: go(b.lot) }))] : [])];
    },
  },
  hud: g => { const t = wreckNote(g); return t ? [{ text: t, tone: 'bad' }] : []; },
};
