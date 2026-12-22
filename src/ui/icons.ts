import { ITEMS, type Item } from '../sim/data';
import { FINDS, FIND_KEYS, type Find } from '../sim/street';

export type Icon = Item | Find | 'boxed' | 'fist' | 'bat' | 'pistol' | 'top' | 'shoes' | 'chain' | 'car';
/**
 * Inventory pictures on a 16 by 16 grid, painted in shades of the item's own colour. Each one is a list of blocks, painted in order:
 * five hex digits for left, top, width, height and shade (0 black, 4 white).
 */
const ART: Record<Icon, string> = {
  soil: '34a92 53612 34a13 3ca11 57632 66411 88421',
  seeds: '42892 42823 5e811 66441 75224 87212 58613',
  water: '61421 62414 54613 46893 47894 49832 4e811',
  snacks: '32ad2 32a13 3ea13 56643 67421 41121 a1121',
  sugar: '43aa4 53813 33113 c3113 5d812 57631 68431',
  paper: '53a92 44a93 35a94 57611 59611 5b411',
  ink: '61412 53612 45894 47832 5b613 67211',
  cards: '54a72 36a74 38a21 4b412',
  shells: '42762 53541 57312 84863 95641 99412',
  discs: '536a2 44882 35a62 55213 46123 76243 77220',
  tees: '53724 24c34 46794 63311 26122 d6122',
  stones: '44814 35a23 47832 58632 69422 7a222 55231 95231 74224 68114',
  sims: '436b2 a5292 a4112 57553 77151 59511 45313',
  weed: '71294 35223 46223 57223 b5223 a6223 97223 29322 4a322 b9322 9a322 7a252',
  jars: '52612 42812 53614 44893 45862 5a613 46213 6c211',
  edibles: '34892 25a72 34813 56221 96221 78221 5a211 aa121',
  vapes: '64592 63513 72314 71211 78334 7d311',
  hooch: '61412 62413 54613 46894 48852 59211 4e811',
  topshelf: '71221 72232 55612 46892 48854 5a611 4e811',
  sheets: '23c41 38c41 24b33 39b33 64333 69333 73112 7a112',
  ids: '23ca2 23c14 35443 45231 95411 97411 3b812',
  bootlegs: '536a3 44883 35a63 76241 77220 2ac44 3b711 3c511',
  hot: '34a82 45861 46423 6c421 5d613 b5113',
  parts: '52121 72121 92121 5c121 7c121 9c121 25211 27211 29211 c5211 c7211 c9211 44883 66441 55114',
  dtgink: '61412 53612 45894 47832 5b613 67211',
  burners: '52692 5b632 63431 68114 88114 a8111 6a114 8a114 a1122',
  knockoffs: '53722 24c32 46792 63310 78234 69433 26121 d6121',
  gold: '64413 55622 75214 29413 1a632 99413 8a632 39214 a9214',
  chains: '43122 b3122 34132 c4132 47122 b7122 59122 a9122 6b412 6b434 7c222',
  carparts: '54682 45a62 63a21 66441 77223 45113 d5113 4a113 da113',
  j_fake: '43122 b3122 34132 c4132 47122 b7122 59122 a9122 6b412 6b434 7c222', j_silver: '43122 b3122 34132 c4132 47122 b7122 59122 a9122 6b412 6b434 7c222', j_gold: '43122 b3122 34133 c4133 47122 b7122 59123 a9123 6b412 6b434 7c222', j_diamond: '43122 b3122 34132 c4132 47122 b7122 59122 a9122 6a634 7c424 7b214',
  j_digital: '61432 6c432 45882 56663 68341 89141', j_steel: '61432 6c432 45882 56663 78111 76121', j_goldwatch: '61432 6c432 45883 56664 78111 76121', j_iced: '61432 6c432 45884 56663 78111 76121 45114 c5114 4c114 cc114',
  j_ring: '56662 67440 74222 72224', j_necklace: '33122 c3122 45122 b5122 57222 97222 79222 7b223', j_watch: '61432 6c432 45882 56663 78111 76121',
  parcel: '34a92 34a13 74291 74213 57211 9a313',
  ride: '45722 55511 27c43 28c12 3a331 aa331 4b113 bb113 27114 d7114',
  cash: '17e72 17e13 77254 33a41 33a13 74233',
  bars: '24c82 24c13 36474 87474 36411 87411 1cc11',
  loot: '24c82 24c13 36474 87474 36411 87411 1cc11 53121 93121',
  drill: '34872 34813 b5232 d6323 47341 48232 3b531 95111',
  jammer: '57693 57612 91162 61142 7a111 9a111 7c411',
  file: '24513 25c93 25c14 48811 4a611 4c711',
  boxed: '25c92 25c13 65431 24c12 4a321 9b413',
  fist: '45863 34832 54121 74121 94121 38321 5b522 5c621',
  bat: 'b2224 a3322 94333 85333 76332 67332 58222 49222 3a221 2b231 1d221',
  top: '53724 24c34 46793 26122 d6122 76134 79134 7c134',
  shoes: '24542 36634 77423 28c42 2bd14 2cd11 57111 78111',
  chain: '43122 b3122 34132 c4132 47122 b7122 59122 a9122 6b412 6b434 7c222',
  car: '45722 55511 27c43 28c12 3a331 aa331 4b113 bb113 27114 d7114',
  pistol: '24c33 24c12 36a21 88342 87413 9a241 57221 48111',
  ...(Object.fromEntries(FIND_KEYS.map(k => [k, FINDS[k].art])) as Record<Find, string>),
};
const OTHER: Record<Exclude<Icon, Item | Find>, number> = { boxed: 0xc89050, fist: 0xe0a070, bat: 0xd08a48, pistol: 0x9aa8bc, top: 0x5a86c8, shoes: 0xe0523c, chain: 0xf0b830, car: 0x3d7ac8 };
/** Dark, middle and light steps of one colour, pushed bolder than the goods look in the city. */
function shades(k: Icon) {
  const c = k in ITEMS ? ITEMS[k as Item].color : k in FINDS ? FINDS[k as Find].color : OTHER[k as keyof typeof OTHER], rgb = [c >> 16, (c >> 8) & 255, c & 255], mid = (rgb[0] + rgb[1] + rgb[2]) / 3;
  const step = (dark: number, white: number) => `rgb(${rgb.map(v => { const b = Math.max(0, Math.min(255, mid + (v - mid) * 1.8)) * dark; return Math.round(b + (255 - b) * white); }).join(' ')})`;
  return ['#0a0a0a', step(0.42, 0), step(0.82, 0), step(1, 0.35), step(1, 0.85)];
}
const made = new Map<Icon, string>();
export function icon(k: Icon) {
  let url = made.get(k); if (url) return url;
  const c = document.createElement('canvas'), g = c.getContext('2d')!, tint = shades(k); c.width = c.height = 16;
  for (const b of ART[k].split(' ')) { const [x, y, w, h, s] = [...b].map(d => parseInt(d, 16)); g.fillStyle = tint[s]; g.fillRect(x, y, w, h); }
  made.set(k, url = c.toDataURL()); return url;
}
