import { money } from '../core/money';
import type { Game } from '../game/game';
import { toolOut } from '../game/dirt';
import { CLEAN_TOOLS, DIRT, buyTool, cleanFloor, cleanRate, cleanersAt, cleaningPlace, dirtAt, dirtOf, dirtPlaces, dirtRates, dirtWord, isDirtPlace, placeAt, setCleaner, toolOf, type CleanTool } from '../sim/dirt';
import { memberOf } from '../sim/crew';
import { lotOf, lotPoint } from '../world/city';
import { levelAt } from '../world/interior';
import type { Screen } from './features';
import type { Row } from './panel';

const mark = (g: Game, place: number) => {
  const p = lotPoint(g.city.lots[lotOf(place)], 0.8);
  g.waypoint = { x: p.x, z: p.z, label: g.sim.lotName(place) };
};

const shown = (g: Game) =>
  g.sim.state.x.unlocks.all || dirtOf(g.sim).seen || dirtPlaces(g.sim).some(b => dirtAt(g.sim, b.lot) >= 10);

function whyDirty(g: Game, place: number): string {
  const r = dirtRates(g.sim, place);
  const parts: string[] = [];
  if (r.machines >= 0.08) parts.push('machines');
  if (r.traffic >= 0.08) parts.push('foot traffic');
  if (r.waste >= 0.08) parts.push('waste');
  return parts.length ? parts.join(', ') : 'idle dust';
}

export const dirtScreen: Screen = {
  shop(g, b) {
    const { sim } = g, kind = sim.kind(b);
    if (!DIRT.shops.includes(kind) || b.faction > 0 || b.status === 'shut') return [];
    const have = toolOf(sim);
    const items: CleanTool[] = ['broom', 'mop'];
    return [
      { h: 'Cleaning', tone: 'goal' },
      ...items.map(k => {
        const spec = CLEAN_TOOLS[k], owned = have === k || (have === 'mop' && k === 'broom');
        return {
          label: owned ? `${spec.name}: owned` : spec.name,
          note: `${money(spec.price)} · ${spec.note}`,
          off: owned || sim.state.dirty < spec.price,
          run: () => buyTool(sim, k),
        };
      }),
    ];
  },
  page: {
    Bag(g) {
      const tool = toolOf(g.sim);
      if (!tool) return [];
      const spec = CLEAN_TOOLS[tool];
      return [{ h: 'Cleaning gear', tone: 'plain' }, { p: `${spec.name}: ${spec.note.toLowerCase()}.` }];
    },
    Empire(g) {
      if (!shown(g)) return [];
      const { sim } = g, tool = toolOf(sim), places = dirtPlaces(sim);
      const dirty = places
        .map(b => ({ place: b.lot, d: dirtAt(sim, b.lot), crew: cleanersAt(sim, b.lot) }))
        .filter(x => x.d >= 10 || x.crew.length > 0)
        .sort((a, b) => b.d - a.d);
      const rows: Row[] = [
        { h: 'Cleanliness', tone: 'goal', n: tool ? CLEAN_TOOLS[tool].name : 'no broom or mop' },
        { tip: 'Running machines, foot traffic and waste build up dirt. Filthy places attract pests and lose a few shop customers. Indoors, press B to take out your mop or broom, then hold the left button and wipe. Hold the right button to see what you missed. Or tell a crew member to keep the place clean.' },
      ];
      for (const { place, d, crew } of dirty) {
        const who = crew.length ? ` · cleaned by ${crew.map(p => p.first).join(', ')}` : '';
        rows.push({
          label: `${sim.lotName(place)} · ${dirtWord(d)} (${Math.round(d)}%)`,
          note: `From ${whyDirty(g, place)}${who}`,
          tone: d >= DIRT.filthy ? 'bad' : undefined,
          run: () => { mark(g, place); return 'Marked on your map.'; },
        });
      }
      if (!dirty.length) rows.push({ p: 'All your places are clean.' });
      return rows;
    },
  },
  crew(g, p) {
    if (!shown(g)) return [];
    const { sim } = g, assigned = cleaningPlace(sim, p), rate = Math.round(cleanRate(sim, p)), floor = cleanFloor(sim, p);
    const m = memberOf(sim, p), exp = dirtOf(sim).exp[p.id] ?? 0;
    const rows: Row[] = [
      { h: 'Cleaning', tone: 'goal', ...(assigned !== null && { n: sim.lotName(assigned) }) },
      { p: `Level ${m.level}${exp ? `, ${exp}h cleaning` : ''}: clears ~${rate} dirt/h${floor > 0 ? ` (down to ${floor}%)` : ' (spotless)'}. Gets better with experience.` },
    ];
    if (assigned !== null) {
      rows.push({ label: `Take ${p.first} off cleaning ${sim.lotName(assigned)}`, run: () => setCleaner(sim, p, null) });
    } else if (p.crew && p.crew !== 'idle' && isDirtPlace(sim, p.post)) {
      const d = Math.round(dirtAt(sim, p.post));
      rows.push({
        label: `Keep ${sim.lotName(p.post)} clean`,
        note: `${dirtWord(d)} (${d}%) · posted here`,
        run: () => setCleaner(sim, p, p.post),
      });
    } else {
      rows.push({ p: `Post ${p.first} at one of your places first to have them keep it clean.` });
    }
    return rows;
  },
  hud(g) {
    const r = g.roomAt(g.player.x, g.player.z, g.player.y);
    if (!r) return [];
    const d = dirtAt(g.sim, placeAt(g.sim, r.building, levelAt(g.player.y), r.lot));
    if (d < 20) return [];
    const tool = toolOf(g.sim), out = toolOut(g)?.kind;
    const hint = out && out !== 'sprayer'
      ? 'hold click to wipe, right button shows what is left'
      : tool
        ? `B takes out your ${tool}`
        : 'buy a broom or mop at a corner store or garden supply';
    return [{ text: `${dirtWord(d)} here (${Math.round(d)}%) · ${hint}`, tone: d >= DIRT.filthy ? 'bad' : 'goal' }];
  },
};
