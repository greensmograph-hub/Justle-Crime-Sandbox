/** A cash machine up close, late nineties: a green screen with soft keys down both sides of it and a keypad under it. */
import './atm.css';
import { money } from '../core/money';
import type { Result, Sim } from '../sim/sim';
import type { Panel, View } from './panel';

type Page = 'menu' | 'withdraw' | 'deposit' | 'balance' | 'receipt';
/** One line of the screen with a key beside it. */
interface Option { label: string; off?: boolean; run: () => void }
/** The most digits the keypad takes. */
const DIGITS = 7;

const h = <K extends keyof HTMLElementTagNameMap>(t: K, c = '', text = '') => { const e = document.createElement(t); e.className = c; if (text) e.textContent = text; return e; };

export function atmView(sim: Sim, panel: Panel): () => View {
  let page: Page = 'menu', entry: string | null = null, receipt: Result = { ok: true, text: '' };
  const go = (to: Page) => () => { page = to; entry = null; };
  const move = (n: number) => () => { receipt = page === 'deposit' ? sim.deposit(n) : sim.withdraw(n); page = 'receipt'; entry = null; };
  const card: Option = { label: 'Return card', run: () => panel.close() }, back: Option = { label: 'Main menu', run: go('menu') };

  return () => {
    const s = sim.state, left = Math.max(0, sim.depositCap() - s.deposited), moving = page === 'withdraw' || page === 'deposit';
    const amount = (n: number, label = money(n)): Option => ({ label, off: page === 'deposit' ? left < 1 || s.dirty < 1 : s.bank < 1, run: move(n) });
    const other: Option = { label: 'Other amount', off: page === 'deposit' ? left < 1 || s.dirty < 1 : s.bank < 1, run: () => { entry = ''; } };
    let title = 'Please select a transaction', lines: string[] = [], keys: [(Option | null)[], (Option | null)[]] = [[], []];
    if (page === 'menu') keys = [[null, null, { label: 'Withdraw cash', run: go('withdraw') }, { label: 'Deposit cash', run: go('deposit') }], [null, null, { label: 'Balance inquiry', run: go('balance') }, card]];
    else if (moving && entry !== null) {
      title = 'Enter amount'; lines = [`$${entry ? Number(entry).toLocaleString('en-US') : ''}_`, 'Use the keypad, then press Enter'];
      keys = [[], [null, null, null, back]];
    } else if (page === 'withdraw') { title = 'Withdraw how much?'; keys = [[null, amount(20), amount(100), amount(500)], [null, amount(1000), other, back]]; }
    else if (page === 'deposit') {
      title = 'Deposit how much?'; lines = [`We accept ${money(left)} more today`, 'without a report'];
      keys = [[null, null, amount(100), amount(500)], [null, amount(1e9, 'The limit'), other, back]];
    } else if (page === 'balance') { title = 'Balance inquiry'; lines = [`Available: ${money(s.bank)}`, `Deposited today: ${money(s.deposited)}`, `Still accepted today: ${money(left)}`]; keys = [[], [null, null, back, card]]; }
    else { title = receipt.ok ? 'Transaction complete' : 'Unable to process'; lines = [receipt.text, `Balance: ${money(s.bank)}`, 'Another transaction?']; keys = [[], [null, null, back, card]]; }

    const press = (o: Option) => () => panel.press(o.run);
    const unit = h('div', 'atm'), sign = h('div', 'atmsign'); sign.append(h('b', '', 'City Savings'), h('span', '', '24 hour banking'));
    const face = h('div', 'atmface'), screen = h('div', 'atmscreen'), top = h('div', 'atmtop'), status = h('div', 'atmstatus');
    top.append(h('h4', '', title), ...lines.map(t => h('p', entry !== null && t.startsWith('$') ? 'sum' : '', t)));
    status.append(h('span', '', `Cash on you ${money(s.dirty)}`), h('span', '', `Account ${money(s.bank)}`));
    face.append(screen, top, status);
    keys.forEach((side, k) => {
      for (let row = 0; row < 4; row++) {
        const o = side[row], key = h('button', 'atmkey'), place = (e: HTMLElement, col: number) => { e.style.gridArea = `${row + 2} / ${col}`; face.append(e); };
        key.disabled = !o || !!o.off; key.tabIndex = -1; key.setAttribute('aria-hidden', 'true'); key.append(h('i'));
        place(key, k ? 4 : 1); if (!o) continue;
        const label = h('button', k ? 'atmopt right' : 'atmopt', o.label); label.disabled = !!o.off;
        key.onclick = label.onclick = press(o); place(label, k ? 3 : 2);
      }
    });

    const lower = h('div', 'atmlower'), pad = h('div', 'atmpad'), slots = h('div', 'atmslots');
    const type = (d: string) => { if (entry !== null && moving && (entry + d).replace(/^0+/, '').length <= DIGITS) entry = (entry + d).replace(/^0+/, ''); };
    const enter = () => { if (entry && moving) move(Number(entry))(); };
    const button = (label: string, cls: string, run: () => void, off = false) => { const b = h('button', cls, label); b.disabled = off; b.onclick = () => panel.press(run); pad.append(b); };
    const typing = entry !== null && moving;
    for (const [i, d] of ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', ''].entries()) {
      if (d) button(d, 'num', () => type(d), !typing); else pad.append(h('span', 'blank'));
      if (i === 2) button('Cancel', 'fn cancel', () => (page === 'menu' ? panel.close() : go('menu')()));
      if (i === 5) button('Clear', 'fn clear', () => { if (entry !== null) entry = ''; }, !typing);
      if (i === 8) button('Enter', 'fn enter', enter, !typing || !entry);
      if (i === 11) pad.append(h('span', 'blank'));
    }
    for (const [name, c] of [['Card', 'card'], ['Cash', 'cash'], ['Receipt', 'slip']] as const) { const d = h('div', `atmslot ${c}`); d.append(h('i'), h('small', '', name)); slots.append(d); }
    lower.append(pad, slots); unit.append(sign, face, lower);

    // The number keys of the keyboard work the keypad while this screen is the one up.
    const typed = (e: KeyboardEvent) => {
      if (!unit.isConnected) { removeEventListener('keydown', typed, true); return; }
      if (!typing) return;
      const d = /^(?:Digit|Numpad)(\d)$/.exec(e.code)?.[1];
      if (d) panel.press(() => type(d)); else if (e.code === 'Backspace') panel.press(() => { entry = entry!.slice(0, -1); }); else if (e.code === 'Enter' || e.code === 'NumpadEnter') panel.press(enter); else return;
      e.preventDefault(); e.stopImmediatePropagation(); removeEventListener('keydown', typed, true);
    };
    if (typeof addEventListener === 'function') addEventListener('keydown', typed, true);
    return { title: 'Cash machine', skin: 'atm', close: 'Step away', rows: [{ el: unit }] };
  };
}
