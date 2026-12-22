import type { Rng } from '../core/rng';

const FIRST = 'Marcus,Dee,Rosa,Tyrell,Nadia,Vince,Keisha,Omar,Lena,Hector,Yusuf,Tasha,Paulie,Mei,Andre,Carmen,Ivan,Simone,Luis,Fatima,Reggie,Anya,Curtis,Jade,Mateo,Bianca,Dmitri,Alicia,Kwame,Sofia,Terrence,Priya,Eddie,Naomi,Silvio,Imani,Raj,Gloria,Desmond,Vera,Tito,Monique,Walt,Esme,Jamal,Ines,Bobby,Zora,Felix,Opal'.split(',');
const LAST = 'Okafor,Delgado,Petrov,Washington,Moretti,Nguyen,Brooks,Haddad,Kowalski,Reyes,Coleman,Silva,Chen,Baptiste,Murphy,Volkov,Ellis,Santos,Abdi,Grant,Romano,Park,Mensah,Vega,Doyle,Khan,Pierce,Lombardi,Osei,Fuentes,Novak,Tran,Banks,Costa,Ibrahim,Walsh,Diaz,Webb,Sokolov,Bell'.split(',');
const STREET = 'Mercer,Halsey,Gates,Fulton,Dekalb,Putnam,Marcy,Tompkins,Lorimer,Kosciusko,Bergen,Dean,Pacific,Sterling,Union,Carroll,Hoyt,Bond,Nevins,Clinton,Orchard,Ludlow,Essex,Rivington,Delancey,Varick,Desbrosses,Vestry,Laight,Beach'.split(',');
const DISTRICT = 'Ironside,Eastgate,Harrow Hill,Saltmarsh,Kingsway,Lowtown,The Flats,Brickfield,Cannery Row,Northend,Pike Point,Gallows Green'.split(',');
const GANG = 'Saltmen,Ninth Ward Kings,Rook Street Crew,Vipers,Tallow Boys,Night Shift,Dockside Union,Pale Horses'.split(',');

export function makeNamer(rng: Rng) {
  const streets = rng.shuffle([...STREET]);
  const districts = rng.shuffle([...DISTRICT]);
  const gangs = rng.shuffle([...GANG]);
  const surnames = rng.shuffle([...LAST]);
  let si = 0;
  return {
    first: () => rng.pick(FIRST),
    surname: () => surnames[si++ % surnames.length],
    street: () => streets.pop() ?? 'Main',
    district: () => districts.pop() ?? 'Midtown',
    gang: () => gangs.pop() ?? 'Outfit',
  };
}
export const ordinal = (n: number) => n + (['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] ?? 'th');
