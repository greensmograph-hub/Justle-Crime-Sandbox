import { SELL, type Good, type Habit, type Mood } from './corners';

/** A moonshine corner is a relaxed one, and looks like it. */
const lookAs = (g: Good): Habit => (g === 'hooch' ? 'weed' : g);
import { wareOf, gangOn } from './pressure';
import type { Sim } from './sim';

/**
 * What the block round a corner looks like. Nothing here touches prices, sales or police, though a block run down by Brick
 * does gate shops and close streets (rundown.ts). The product
 * that has sold most there lately sets the look, and `level`, out of 100, says how far it has built up. It grows a step a
 * day, wears off as the corner does, and a new product's look only starts once the old one is gone.
 */
export interface Scene { good: Habit; level: number; /** Units of each sold lately, older days counting for less. */ sold: Partial<Record<Good, number>> }
export const SCENE = { /** Points of level a day, up, and down when another product has taken over. */ rise: 20, drop: 34, /** What is left of a day's sales the next day. */ memory: 0.4 };

/** The corner's look as saved, or as told by what the corner has turned into, for a save from before looks. */
export function sceneOf(sim: Sim, corner: number): Scene | null {
  const had = sim.state.x.corners.scenes?.[corner]; if (had) return had.level > 0 ? had : null;
  const m = sim.state.x.corners.moods[corner]; if (!m) return null;
  const good = (Object.keys(SELL) as Good[]).reduce((a, b) => (m[SELL[b].mood] > m[SELL[a].mood] ? b : a));
  return m[SELL[good].mood] > 0 ? { good: lookAs(good), level: m[SELL[good].mood], sold: {} } : null;
}
/** A day on a corner: `was` is the look before today, `today` what was sold, and `moods` what the corner has turned into since. */
export function stepScene(sim: Sim, corner: number, was: Scene | null, today: Partial<Record<Good, number>>, moods: Record<Mood, number> | undefined) {
  const x = sim.state.x.corners, scenes = (x.scenes ??= {}), sold: Scene['sold'] = {};
  for (const k of Object.keys(SELL) as Good[]) { const n = (was?.sold[k] ?? 0) * SCENE.memory + (today[k] ?? 0); if (n >= 0.5) sold[k] = n; }
  // A gang's own corner has no sales of ours to count, so what they deal in is what shows.
  const gang = x.pitches[corner] ? 0 : gangOn(sim, corner), most = (Object.keys(sold) as Good[]).sort((a, b) => sold[b]! - sold[a]!)[0], next: Habit | undefined = gang ? wareOf(sim, gang) : most && lookAs(most);
  let good = was?.good ?? next; if (!good) { delete scenes[corner]; return; }
  let level = was?.level ?? 0;
  if (next && next !== good) { level -= SCENE.drop; if (level <= 0) { good = next; level = Math.min(moods?.[SELL[good].mood] ?? 0, SCENE.rise); } }
  else { const to = moods?.[SELL[good].mood] ?? 0; level = to > level ? Math.min(to, level + SCENE.rise) : to; }
  if (level <= 0 && !most) delete scenes[corner]; else scenes[corner] = { good, level: Math.max(0, level), sold };
}
