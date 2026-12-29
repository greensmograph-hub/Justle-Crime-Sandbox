import type { Rng } from '../core/rng';

export const MALE_FIRST = [
  'Marcus', 'Tyrell', 'Vince', 'Omar', 'Hector', 'Yusuf', 'Paulie', 'Andre', 'Ivan', 'Luis',
  'Reggie', 'Curtis', 'Mateo', 'Dmitri', 'Kwame', 'Terrence', 'Eddie', 'Silvio', 'Raj', 'Desmond',
  'Tito', 'Walt', 'Jamal', 'Bobby', 'Felix', 'Dante', 'Sal', 'Tariq', 'Ray', 'Viktor',
  'Malik', 'Gino', 'Kieran', 'Chico', 'Benoit', 'Rocco', 'Darius', 'Arjun', 'Lenny', 'Samir',
  'Frankie', 'Cesar', 'Devon', 'Artie', 'Otis', 'Manny', 'Gabe', 'Vaughn', 'Jules', 'Cedric',
  'Bennie', 'Tomas', 'Quincy', 'Alvin', 'Niko', 'Ramon', 'Ernie', 'Milo', 'Rashid', 'Lou',
  'Devin', 'Harvey', 'Gerry', 'Troy', 'Soren', 'Cliff', 'Kofi', 'Paco', 'Vernon', 'Bram',
] as const;

export const FEMALE_FIRST = [
  'Dee', 'Rosa', 'Nadia', 'Keisha', 'Lena', 'Tasha', 'Mei', 'Carmen', 'Simone', 'Fatima',
  'Anya', 'Jade', 'Bianca', 'Alicia', 'Sofia', 'Priya', 'Naomi', 'Imani', 'Gloria', 'Vera',
  'Monique', 'Esme', 'Ines', 'Zora', 'Opal', 'Mireille', 'Aaliyah', 'Celine', 'Marisol', 'Daria',
  'Nora', 'Sonia', 'Yvette', 'Kendra', 'Farah', 'Tessa', 'Lourdes', 'Mona', 'Bridget', 'Valerie',
  'Amara', 'Helen', 'Mina', 'Paloma', 'Hana', 'Renee', 'Talia', 'Beatriz', 'Sasha', 'Lidia',
  'Nia', 'Eileen', 'Amina', 'Giselle', 'Klara', 'Wendy', 'Zainab', 'Patty', 'Sabrina', 'Estelle',
  'Carina', 'Laila', 'Miriam', 'Yolanda', 'Chantal', 'Denise', 'Gwen', 'Sylvie', 'Tamika', 'Colette',
] as const;

export const WOMEN: ReadonlySet<string> = new Set(FEMALE_FIRST);
const FIRST = [...MALE_FIRST, ...FEMALE_FIRST];

const LAST = [
  'Okafor', 'Delgado', 'Petrov', 'Washington', 'Moretti', 'Nguyen', 'Brooks', 'Haddad', 'Kowalski', 'Reyes',
  'Coleman', 'Silva', 'Chen', 'Baptiste', 'Murphy', 'Volkov', 'Ellis', 'Santos', 'Abdi', 'Grant',
  'Romano', 'Park', 'Mensah', 'Vega', 'Doyle', 'Khan', 'Pierce', 'Lombardi', 'Osei', 'Fuentes',
  'Novak', 'Tran', 'Banks', 'Costa', 'Ibrahim', 'Walsh', 'Diaz', 'Webb', 'Sokolov', 'Bell',
  'Castillo', 'Bauer', 'Khoury', 'Mendez', 'Olsen', 'Russo', 'Tadesse', 'Kim', 'Serrano', 'Brennan',
  'Alvarez', 'Katz', 'Diallo', 'Morales', 'Ferraro', 'Cho', 'Boateng', 'Gallagher', 'Vargas', 'Popov',
  'Simmons', 'Ndiaye', 'DeLuca', 'Flores', 'Sato', 'Cunningham', 'Ortega', 'Mikhailov', 'Gomez', 'Rizzo',
  'Benson', 'Farooq', 'Navarro', 'Keller', 'Adebayo', 'Quinn', 'Esposito', 'Cruz', 'Lin', 'Kerr',
  'Valdez', 'Hoffman', 'Suleiman', 'Pacheco', 'Conti', 'Hwang', 'Dixon', 'Molina', 'Byrne', 'Nasser',
  'Vitale', 'Sanchez', 'Oconnor', 'Bhatia', 'Dominguez', 'Koval', 'Greco', 'Cardenas', 'Fletcher', 'Yamamoto',
  'Marino', 'Salazar', 'Kramer', 'Owusu', 'Ramos', 'Ziegler', 'Barrett', 'Arias', 'Sorrentino', 'Leung',
  'Chavez', 'McAllister', 'Bianchi', 'Guevara', 'Sutton', 'Farrell', 'Bello', 'Aguilar', 'Tavares', 'Vance',
];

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
