import { ITEMS, type Item } from '../sim/data';
import type { WeaponId } from '../sim/arms';
import { FINDS, FIND_KEYS, type Find } from '../sim/street';

export type Icon = Item | Find | 'boxed' | 'fist' | WeaponId | 'top' | 'shoes' | 'chain' | 'car';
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
  clay: '46882 55673 64452 4a811 67224 97114 7a224',
  lumber: '29c32 29c14 25c32 25c14 2dc22 26211 2a211 c6211 5b711',
  bricks: '26532 86532 2b332 6b532 cb232 26514 86514 6b514 2b314',
  pipes: '24c33 24c14 28c33 28c14 2cc22 24131 28131 d4131 d8131',
  sheet: '35a81 44a82 53a83 53a14 65114 87114 a9114',
  neon: '54624 44813 3a9a2 3a913 58624 5d612',
  slab: '26c62 26c23 2bc11 48322 88422',
  brick: '24c82 24c23 2bc11 64283 a4283 78222',
  chip: '39552 39513 86442 86413 7a441 7a412',
  shimmer: '72213 63432 55652 6a432 7e213 65174 2a333 c9333',
  sparkle: '62513 63412 54663 67433 5a842 5e811 2a213 d4213',
  inhaler: '62512 63413 54662 5a842 5e811',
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
  whisky: '71221 72232 55612 46892 48854 59631 4e811 6a210',
  cigars: '25c92 25c13 38a21 49132 69133 89132 a9133 49111 69111 89111 a9111 3c811',
  watches: '61412 62413 45863 46842 57624 78120 78310 6d412 6e411',
  guns: '24c92 24c13 36a30 37622 87112 48221 3aa30 3b622 8b112 4c121',
  strongbox: '25c82 25c13 37a43 66224 74211 b6111 3d211 bd211',
  parcel: '34a92 34a13 74291 74213 57211 9a313',
  ride: '45722 55511 27c43 28c12 3a331 aa331 4b113 bb113 27114 d7114',
  cash: '17e72 17e13 77254 33a41 33a13 74233',
  bars: '24c82 24c13 36474 87474 36411 87411 1cc11',
  cognac: '71221 72213 55612 3a892 4b854 59631 4e811 68214',
  saffron: '44a82 43a13 35962 56883 68944 65111 95111 4d811',
  emeralds: '63412 54632 47852 66423 2a332 35223 a9332 b8223 8b432',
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
  crowbar: 'b1312 d2222 b3222 95232 77232 59232 3b232 1d322 1d113',
  blade: '1a622 29513 6a122 78324 96324 b4224 d3114 88112',
  baton: 'c2223 a4223 86222 68222 4a222 2c222 1e121 88321',
  snub: '35843 35812 47513 b5122 88342 89413 9b241 67221 5a111',
  shotgun: '05b22 05b13 07b22 07b11 a6432 b8332 ca241 77221',
  smg: '25a43 25a12 06212 c5321 88242 57342 5a241 47111 89113',
  rifle: '08b12 07b13 89732 b8332 da222 55513 56321 78111',
  ...(Object.fromEntries(FIND_KEYS.map(k => [k, FINDS[k].art])) as Record<Find, string>),
};
const OTHER: Record<Exclude<Icon, Item | Find>, number> = { boxed: 0xc89050, fist: 0xe0a070, bat: 0xd08a48, pistol: 0x9aa8bc, crowbar: 0xc04848, blade: 0xb8c4d0, baton: 0x586478, snub: 0xb0a898, shotgun: 0xb08050, smg: 0x788498, rifle: 0xa86a3c, top: 0x5a86c8, shoes: 0xe0523c, chain: 0xf0b830, car: 0x3d7ac8 };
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
