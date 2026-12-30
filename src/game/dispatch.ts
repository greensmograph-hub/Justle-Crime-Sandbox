import type { ResponseMod } from '../sim/dispatch';
import { breakingDispatch } from './breaking';
import type { Game } from './game';
import { securityDispatch } from './security';
import { streetDispatch } from './street';

export interface ActiveDispatch {
  label: string;
  sub: string;
  left: number;
  total: number;
  mods: ResponseMod[];
}

/** Returns the most urgent active police response countdown (if any) for the animated HUD & audio ticker. */
export function activeDispatch(g: Game): ActiveDispatch | null {
  if (g.wanted) return null;
  const list: ActiveDispatch[] = [];
  const st = streetDispatch(g); if (st) list.push(st);
  const sec = securityDispatch(g); if (sec) list.push(sec);
  const brk = breakingDispatch(g); if (brk) list.push(brk);
  const h = g.sim.state.x.heist;
  if (h && h.police !== null && h.police > 0) {
    list.push({ label: 'BANK ALARM · POLICE INBOUND', sub: 'Finish the job and get out', left: h.police, total: Math.max(h.police, 45), mods: [] });
  }
  if (!list.length) return null;
  list.sort((a, b) => a.left - b.left);
  return list[0];
}
