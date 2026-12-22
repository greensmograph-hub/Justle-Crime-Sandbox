import type { Actor } from '../src/game/actors';
import type { Game } from '../src/game/game';
import { postOf } from '../src/game/politics';
import { politicsScreen as S } from '../src/ui/politics';

/** Every screen about politics that can be open right now, without a page to draw it on. */
export const screens = (g: Game) => ({
  meet: (a: Actor) => S.meet!(g, a),
  all: () => [S.tab!.rows(g, null as never), ...g.crowd.list.filter(a => postOf(a) && postOf(a)!.kind !== 'crowd').map(a => S.meet!(g, a)), S.hud!(g)],
});
