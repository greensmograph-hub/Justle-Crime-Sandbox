import type { Actor } from '../game/actors';
import type { Bubble } from '../game/chatter';
import type { Game } from '../game/game';
import { quirksOf } from '../sim/persona';
import { energyOf } from '../sim/wellbeing';
import type { Mood } from './prosody';

/** Map an actor's current game state and line to a delivery mood. */
export function moodFor(g: Game, a: Actor, text: string, tone?: Bubble['tone']): Mood {
  if (a.mode === 'flee' || a.mode === 'held') return 'scared';
  if (a.mode === 'fight') return 'angry';
  if (tone === 'alarm' && (text.includes('💢') || /back off|wrong corner|stop right there|you.re done|get out/i.test(text))) {
    return 'angry';
  }
  if (a.person) {
    const gState = g.sim.state.x.gambling;
    if (gState?.regulars.some(r => r.who === a.person!.id && r.here && r.drunk)) return 'drunk';
    if (energyOf(g.sim, a.person) < 30) return 'tired';
  }
  if (/one more drink|had too much/i.test(text)) return 'drunk';
  if (text.includes('💤') || /\byawn\b|\bi.m beat\b|need my bed/i.test(text)) return 'tired';
  if (a.kind === 'goon' && a.gang && g.sim.state.hostility[a.gang] > 40) return 'angry';
  if (a.person && a.mode === 'walk' && quirksOf(a.person).includes('hothead') && tone === 'alarm') return 'angry';
  return 'calm';
}
