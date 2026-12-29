/**
 * The firms that rent the offices. Like addresses they are worked out from the city and never stored. A building with
 * several of them has no one sign: a board by the street door says who is in which suite.
 */
import { isWhole, lotOf, own, shopLevel, vacant, type City, type Lot } from './city';
import { firmFloors, planOf, rented, unitOf, wardOffices } from './interior';

export interface Tenant { place: number; suite: string; name: string }

const TRADES = ['& Co, Attorneys', 'Dental', 'Accounting', 'Insurance', 'Travel', 'Architects', 'Talent Agency', 'Imports', 'Optometry', 'Realty', 'Staffing', 'Photography', 'Investigations', 'Consulting', 'Tax Service', 'Music Management', 'Freight', 'Design Studio', 'Software', 'NetWorks', 'Telecom', 'Interactive', 'Data Systems'];
const SURNAMES = ['Okafor', 'Delgado', 'Petrov', 'Moretti', 'Nguyen', 'Brooks', 'Haddad', 'Kowalski', 'Reyes', 'Coleman', 'Silva', 'Chen', 'Baptiste', 'Murphy', 'Ellis', 'Santos', 'Abdi', 'Grant', 'Romano', 'Park', 'Mensah', 'Vega', 'Doyle', 'Khan', 'Pierce', 'Osei', 'Novak', 'Tran', 'Costa', 'Walsh', 'Diaz', 'Webb', 'Bell'];
const BIG = ['Holdings', 'Industries', 'Group', 'Financial', 'Systems', 'Media', 'Logistics', 'Pharmaceuticals', 'Technologies', 'Telecom', 'Interactive'];
export interface Corporation { name: string; /** The first and last level it fills. Level 1 is the second floor. */ from: number; to: number }
/** The firm that fills several floors of an office building, if one does. It takes every suite on them, from the second floor up. */
export function corporationOf(city: City, l: Lot): Corporation | null {
  const run = firmFloors(l); if (!run || planOf(city, l.id).use !== 'offices') return null;
  const pick = (list: string[], n: number) => list[Math.floor(own(l, n) * list.length)];
  return { name: `${pick(SURNAMES, 8)} ${pick(BIG, 9)}`, ...run };
}

/** Who rents this office, or null if it is empty or is not an office. */
export function tenantOf(city: City, place: number): Tenant | null {
  return place >= 1000 && vacant(city.lots[lotOf(place)], place) ? null : lessee(city, place);
}
/** The firm an office is let to, whether or not they have moved in yet. */
export function lessee(city: City, place: number): Tenant | null {
  if (place < 1000) return null;
  const l = city.lots[lotOf(place)], u = unitOf(city, place);
  if (u?.kind !== 'office' || l.mark || l.civic || l.former || isWhole(l)) return null;
  const firm = corporationOf(city, l);
  if (firm && u.level >= firm.from && u.level <= firm.to) return { place, suite: u.name, name: firm.name };
  if (!rented(l, place)) return null;
  // Suites that are open to each other are one tenant's.
  const pick = (list: string[], n: number) => list[Math.floor(own(l, (u.with ?? place) + n) * list.length)];
  return { place, suite: u.name, name: `${pick(SURNAMES, 1)} ${pick(TRADES, 2)}` };
}
/** The office tenants of a building, lowest suite first. */
export const officeTenants = (city: City, l: Lot): Tenant[] => [...planOf(city, l.id).units.values()].sort((a, b) => a.level - b.level || a.name.localeCompare(b.name)).flatMap(u => tenantOf(city, u.place) ?? []);
/** What the board by the door lists: the offices, and a business up a floor beside them. Empty where one sign will do. */
export function directory(city: City, l: Lot): { suite: string; name: string }[] {
  const firm = corporationOf(city, l), all = officeTenants(city, l), seats = [...planOf(city, l.id).units.values()].filter(u => wardOffices.get(city)?.has(u.place)).map(u => ({ suite: u.name, name: 'Council office' })); if (!all.length && !seats.length) return [];
  // A firm on several floors has one line, by floor.
  // One in two suites has one line as well.
  const theirs = all.reduce<{ suite: string; name: string }[]>((list, t) => { const same = list.find(q => q.name === t.name); if (same) same.suite += `, ${t.suite}`; else list.push({ suite: t.suite, name: t.name }); return list; }, []);
  const offices = firm && all.some(t => t.name === firm.name) ? [{ suite: `${firm.from + 1}-${firm.to + 1}`, name: firm.name }, ...theirs.filter(t => t.name !== firm.name)] : theirs;
  return [...seats, ...(l.biz && shopLevel(l) && !vacant(l, l.id) ? [{ suite: '2', name: l.name }] : []), ...offices];
}
/** Whether a business has its sign on the front of the building. One upstairs that shares with offices is on the board instead. */
export const ownSign = (city: City, l: Lot) => !!l.biz && !vacant(l, l.id) && !(shopLevel(l) && officeTenants(city, l).length);
