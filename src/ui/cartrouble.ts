import { JACK, answerJack, canDraw, jackAsking, type Answer } from '../game/cartrouble';
import { money } from '../core/money';
import type { Screen } from './features';

/** The window that opens when the hijackers reach the car. Shutting it is giving up the keys. */
export const carjackScreen: Screen = {
  meet(g, a, panel) {
    const j = jackAsking(g); if (!j?.who.includes(a)) return null;
    const pick = (how: Answer) => () => { answerJack(g, how); panel?.close(); };
    const two = j.who.length > 1, cash = g.sim.state.dirty;
    return {
      title: 'They have the drop on you', tone: 'bad', single: true, close: 'Hand over the keys',
      sub: two ? 'A bat at your window, and another at the far door' : 'A bat raised at your window',
      rows: [
        { p: `“Out. Now. Leave it running.” ${two ? 'Neither of them is' : 'They are not'} going to ask twice.` },
        { h: 'What do you do?', tone: 'bad' },
        { label: 'Get out swinging', note: 'They hit first. Beat them and the car stays yours', main: true, run: pick('fight') },
        ...(canDraw(g) ? [{ label: 'Show them your gun', note: 'Usually enough. If not, it is a fight', tone: 'goal' as const, run: pick('gun') }] : []),
        { label: 'Stamp on the gas', note: `About even odds (${Math.round(JACK.floor * 100)}%). Fail and you are hurt, and the car is gone`, tone: 'bank', run: pick('floor') },
        { label: `Pay them ${money(JACK.pay)} to walk`, note: cash < JACK.pay ? `You have ${money(cash)} on you` : 'Cash on you. They leave you and the car alone', off: cash < JACK.pay, tone: 'cash', run: pick('pay') },
        { label: 'Hand it over', note: 'Nobody gets hurt. It turns up later, a little scratched', run: pick('give') },
      ],
    };
  },
};
