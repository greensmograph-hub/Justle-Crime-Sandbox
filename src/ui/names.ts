import type { Screen } from './features';
import type { Row } from './panel';
import type { Game } from '../game/game';
import { NAME_LENGTH, customName, rename } from '../sim/names';

const cap = (t: string) => t[0].toUpperCase() + t.slice(1);

/** A box to type a name in, with the button that keeps it. Enter does the same. */
function box(value: string, save: (text: string) => void) {
  const el = document.createElement('form'), input = document.createElement('input'), ok = document.createElement('button');
  el.className = 'rename'; input.type = 'text'; input.maxLength = NAME_LENGTH; input.value = value; input.placeholder = 'Name this place'; input.setAttribute('aria-label', 'Name this place'); ok.textContent = 'Save';
  el.append(input, ok); el.onsubmit = e => { e.preventDefault(); save(input.value); };
  setTimeout(() => input.select());
  return el;
}

/** Renaming the places the player rents or owns, on the phone's Empire page. */
function namesPage(): Screen {
  let editing = -1, last: Game | null = null;
  return {
    page: {
      Empire: (g, panel) => {
        const { sim } = g; if (last !== g) { last = g; editing = -1; }
        const places = sim.owned().filter(b => b.status !== 'front'); if (!places.length) return [];
        const rows: Row[] = [{ h: 'Your places' }];
        for (const b of places) {
          const name = cap(sim.lotName(b.lot)), own = customName(sim, b.lot);
          if (editing === b.lot) rows.push({ p: `${name}. Leave it empty for the old name.` }, { el: box(own ?? '', text => panel.act(() => { editing = -1; return rename(sim, b.lot, text); })) });
          else rows.push({ label: name, note: 'Rename', run: () => { editing = b.lot; } });
        }
        return rows;
      },
    },
  };
}
export const namesScreen = namesPage();
