/** What each colour in the interface stands for. The CSS classes of the same names in src/style.css set --tone. */
export const TONES = { cash: '#45e36b', bank: '#ffcb2e', bad: '#ff5252', goal: '#ff9420', you: '#3d9bff', gang1: '#ff4fa0', gang2: '#18dcc0', gang3: '#d6ee4a', gang4: '#d2a070', crewTurf: '#9ea4ad', crew1: '#f08a6c', crew2: '#8fc1ff', crew3: '#a8dc8c', crew4: '#e3a3e8', crew5: '#e8cf7a', net: '#a97bff', plain: '#ffffff' };
export type Tone = keyof typeof TONES;
/** Sentinel turf code for corners held by an independent or satellite corner crew. */
export const CREW_TURF = 5;
/** Whose turf or place it is. Rivals match the clothes their people wear. */
export const sideTone = (f: number): Tone => (f === 0 ? 'you' : f === 1 ? 'gang1' : f === 2 ? 'gang2' : f === 3 ? 'gang3' : f === 4 ? 'gang4' : f === CREW_TURF ? 'crewTurf' : 'plain');

const WORTH = /(\$[\d,]+(?:\.\d+)?)( in the bank| banked| in your account| to the bank)?|((?:^|(?<=[\s(]))[+-]\d+%?)|(\bheat (?:here )?(?:is )?)(-?\d+)|(wants a word)/gi;
/** Text with its money, gains, losses and police heat picked out in colour. Safe for any text. */
export function rich(text: string) {
  const out = document.createDocumentFragment(); let at = 0;
  const paint = (t: string, tone: Tone) => { const s = document.createElement('span'); s.className = `worth ${tone}`; s.textContent = t; out.append(s); };
  for (const m of text.matchAll(WORTH)) {
    out.append(text.slice(at, m.index)); at = m.index + m[0].length;
    if (m[1]) { paint(m[1], m[2] ? 'bank' : 'cash'); out.append(m[2] ?? ''); }
    else if (m[3]) paint(m[3], m[3][0] === '-' ? 'bad' : 'cash');
    // A heading that starts with it is coloured by its own box.
    else if (m[6]) { if (m[6][0] === 'w') paint(m[6], 'bad'); else out.append(m[6]); }
    else { const n = Number(m[5]); out.append(m[4]); if (n < 0) paint(m[5], 'cash'); else if (n > 35) paint(m[5], 'bad'); else out.append(m[5]); }
  }
  out.append(text.slice(at)); return out;
}
