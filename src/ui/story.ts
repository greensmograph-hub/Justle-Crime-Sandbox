import { FURN } from '../sim/data';
import { money } from '../sim/sim';
import { ANYWHERE, CITIES, CITY_KEYS, HOMES, HOME_KEYS, KIN, PASTS, PAST_KEYS, PLAIN, RANKS, TROPHIES, TROPHY_KEYS, VERDICT, around, fame, goalsOf, isMet, met, progress, sendAgain, tale, worth, type Start } from '../sim/story';
import type { Game } from '../game/game';
import type { Screen } from './features';
import type { Panel, Row, View } from './panel';

const KINFOLK = `People from places like it warm to you ${Math.round((KIN - 1) * 100)}% faster.`;
/** Goals, trophies and where the player came from, on a page behind the Empire page. */
function open(g: Game, panel: Panel) {
  const was = panel.view; panel.open((): View => {
    const { sim } = g, t = tale(sim), n = met(sim), all = goalsOf(sim), next = RANKS.find(r => r.at > n), day = sim.state.day, won = TROPHY_KEYS.filter(k => t.trophies[k]);
    const line = (q: (typeof all)[number]): Row => ({ mem: [progress(sim, q), isMet(sim, q) ? q.text : `${q.text}. ${q.hint}`] }), shared = all.filter(q => !q.only), own = all.filter(q => q.only);
    const rows: Row[] = [
      { h: 'Where you stand', tone: 'you', n: `${n} / ${all.length}` },
      { p: `${fame(n).name}.${next ? ` ${next.at - n} more ${next.at - n === 1 ? 'goal makes' : 'goals make'} you ${next.name === 'Legend' ? 'a legend' : next.name.toLowerCase()}.` : ''} You are worth ${money(worth(sim))}.` },
      { p: t.judged ? 'The paper has looked back on your first hundred days. Goals still count.' : `The paper looks back in ${VERDICT - day} ${VERDICT - day === 1 ? 'day' : 'days'}. The game goes on after that.` },
      { h: 'Legacy goals', tone: 'goal' }, { p: 'Pick any, in any order. Once met, they stay met.' }, ...shared.map(line),
      { h: 'Yours alone', tone: 'net' }, ...own.map(line),
      { h: 'Who you are', tone: 'you' }, { p: `${CITIES[t.city].name}. ${CITIES[t.city].note}` }, { p: `${PASTS[t.past].name}. ${PASTS[t.past].note}` }, ...(t.from ? [{ p: `From ${HOMES[t.from].name.toLowerCase()}. ${HOMES[t.from].note} ${KINFOLK}` }] : []),
      { h: 'Trophies', tone: 'bank', n: `${won.length} / ${TROPHY_KEYS.length}` }, { p: 'They turn up boxed at your place. Put them wherever people will see them.' },
      ...won.filter(k => !around(sim, k)).map(k => ({ label: `Send for another ${FURN[k].name.toLowerCase()}`, note: 'Yours is gone', run: () => sendAgain(sim, k) })),
      ...TROPHY_KEYS.map((k): Row => ({ mem: [t.trophies[k] ? 'Won' : '', `${FURN[k].name}. ${TROPHIES[k].why}`] })),
      { h: '' }, { label: 'Back', run: () => { if (was) panel.open(was); } },
    ];
    return { title: 'Your story', tone: 'you', sub: `Day ${day} · ${fame(n).name}`, rows };
  });
}
export const storyScreen: Screen = {
  page: { Empire: (g, panel) => { const n = met(g.sim); return [{ h: 'Your story', tone: 'you', n: `${n} / ${goalsOf(g.sim).length}` }, { label: 'Legacy goals and trophies', note: `${fame(n).name} · ${Object.keys(tale(g.sim).trophies).length} trophies`, run: () => open(g, panel) }]; } },
};

/** The choices in the new game wizard. Fills the three boxes and returns a way to read them and to pick at random. */
export function startPicker(boxes: { city: HTMLElement; from: HTMLElement; past: HTMLElement }) {
  const group = (el: HTMLElement, name: string, list: [string, { name: string; note: string }][]) => {
    const chips = document.createElement('div'), says = document.createElement('p'), radios: HTMLInputElement[] = []; chips.className = 'chips'; says.setAttribute('aria-live', 'polite');
    const show = () => { says.textContent = list[radios.findIndex(r => r.checked)][1].note; };
    list.forEach(([k, c], i) => { const l = document.createElement('label'), r = document.createElement('input'); r.type = 'radio'; r.name = name; r.value = k; r.checked = !i; r.onchange = show; l.append(r, c.name); chips.append(l); radios.push(r); });
    el.append(chips, says); show();
    return { get: () => radios.find(r => r.checked)!.value, random: () => { radios[Math.floor(Math.random() * radios.length)].checked = true; show(); } };
  };
  const city = group(boxes.city, 'type', CITY_KEYS.map(k => [k, CITIES[k]])), from = group(boxes.from, 'from', [['', ANYWHERE], ...HOME_KEYS.map((k): [string, typeof ANYWHERE] => [k, { ...HOMES[k], note: `${HOMES[k].note} ${KINFOLK}` }])]), past = group(boxes.past, 'past', PAST_KEYS.map(k => [k, PASTS[k]]));
  return { read: (): Start => ({ ...PLAIN, city: city.get() as Start['city'], from: (from.get() || null) as Start['from'], past: past.get() as Start['past'] }), surprise: () => { city.random(); from.random(); past.random(); } };
}
