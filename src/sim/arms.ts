import { pushed } from './dolly';
import type { Feature } from './features';
import { arrestTerms } from './needs';
import type { Result, Sim } from './sim';

/**
 * Weapons. The player has three slots: fists, something to swing and something to fire, which is what `game.weapon` counts.
 * This file says what is in the last two. The bat and the pistol came first and stay in `state.weapons`, where old saves have them.
 * All guns share one pool of rounds, `state.weapons.ammo`.
 */
export type WeaponId = 'bat' | 'crowbar' | 'cutters' | 'shovel' | 'blade' | 'machete' | 'baton' | 'pistol' | 'snub' | 'magnum' | 'shotgun' | 'smg' | 'rifle' | 'carbine';
export interface WeaponSpec {
  name: string; slot: 'melee' | 'gun'; /** At a pawn shop, or 0 when none of them sells it. */ price: number; note: string;
  /** For each hit, or each pellet. */ damage: number; /** To the head. */ head: number; /** Seconds between uses. */ pause: number; /** Metres. */ reach: number;
  /** Rounds each shot takes, how many pellets leave the barrel, and how far they stray, in radians. */ rounds: number; pellets: number; stray: number;
  /** Keeps firing while the button is held. */ auto?: boolean; /** How far the barrel jumps. */ kick: number; /** How far away people hear it, in metres. */ loud: number;
}
const swing = (name: string, price: number, damage: number, pause: number, reach: number, note: string): WeaponSpec => ({ name, slot: 'melee', price, note, damage, head: damage, pause, reach, rounds: 0, pellets: 1, stray: 0, kick: 0, loud: 0 });
const fire = (name: string, price: number, damage: number, head: number, pause: number, reach: number, kick: number, loud: number, note: string, more: Partial<WeaponSpec> = {}): WeaponSpec => ({ name, slot: 'gun', price, note, damage, head, pause, reach, rounds: 1, pellets: 1, stray: 0, kick, loud, ...more });
export const WEAPONS: Record<WeaponId, WeaponSpec> = {
  bat: swing('Baseball bat', 80, 30, 0.6, 2, 'Slow and heavy'),
  crowbar: swing('Crowbar', 110, 34, 0.66, 1.9, 'Hits hardest, swings slowest. Forces locked doors (loud)'),
  cutters: swing('Bolt cutters', 75, 26, 0.7, 1.8, 'Cuts chains off doors. Clumsy in a fight'),
  shovel: swing('Shovel', 35, 28, 0.72, 2.0, 'Digs rough yard dirt in parks & fields. Heavy swing'),
  blade: swing('Switchblade', 140, 25, 0.36, 1.7, 'Quick, but you have to get close'),
  machete: swing('Machete', 190, 36, 0.48, 2.05, 'Heavy street blade. Fast and brutal up close'),
  baton: swing('Police baton', 0, 29, 0.46, 2, 'Fast for its weight. Only officers carry one'),
  pistol: fire('Pistol', 600, 38, 90, 0.28, 70, 0.035, 25, 'Steady and quick'),
  snub: fire('Snub revolver', 380, 34, 75, 0.42, 28, 0.05, 20, 'Cheap, short range and not very straight', { stray: 0.022 }),
  magnum: fire('.357 Magnum', 820, 58, 125, 0.55, 55, 0.075, 34, 'Heavy revolver. Punches hard through vests', { stray: 0.01 }),
  shotgun: fire('Sawn-off shotgun', 0, 15, 24, 0.95, 20, 0.11, 34, 'Clears a doorway. Takes 2 rounds a shot', { rounds: 2, pellets: 8, stray: 0.075 }),
  smg: fire('Submachine gun', 0, 24, 48, 0.095, 45, 0.018, 32, 'Hold the button down. Eats rounds', { auto: true, stray: 0.028 }),
  rifle: fire('Hunting rifle', 0, 85, 160, 1.15, 120, 0.09, 45, 'One shot is usually enough'),
  carbine: fire('Assault carbine', 0, 34, 72, 0.13, 85, 0.028, 38, 'Automatic war rifle. High velocity and loud', { auto: true, stray: 0.018 }),
};
export const WEAPON_KEYS = Object.keys(WEAPONS) as WeaponId[];
/** True for bulky long guns that cannot be hidden under a jacket on foot. */
export const isLongGun = (id: WeaponId | null | undefined): boolean => id === 'shotgun' || id === 'smg' || id === 'rifle' || id === 'carbine';
export interface Arms {
  /** Everything owned besides the bat and the pistol. */ own: WeaponId[];
  /** What is in the hand when that slot is drawn. */ melee: WeaponId; gun: WeaponId;
  /** Weapons stowed out of sight in the player's car trunk. */ trunk?: WeaponId[];
  /** Weapons stored at owned properties (keyed by lot id). */ stash?: Record<number, WeaponId[]>;
}

export const hasWeapon = (sim: Sim, id: WeaponId) => { const w = sim.state.weapons; return id === 'bat' ? w.bat : id === 'pistol' ? w.pistol : sim.state.x.arms.own.includes(id); };
export const weaponsOwned = (sim: Sim, slot: WeaponSpec['slot']) => WEAPON_KEYS.filter(k => WEAPONS[k].slot === slot && hasWeapon(sim, k));
/** First bulky long gun currently carried on the player's person (visible even when holstered/slung). */
export const carriedLongGun = (sim: Sim): WeaponId | null => weaponsOwned(sim, 'gun').find(isLongGun) ?? null;
export const trunkWeapons = (sim: Sim): WeaponId[] => sim.state.x.arms.trunk ?? [];
export const lotWeapons = (sim: Sim, lot: number): WeaponId[] => sim.state.x.arms.stash?.[lot] ?? [];

/** Moves a carried weapon into the car trunk (shares the 8 trunk slots) so it is hidden from street view. */
export function stashWeaponInTrunk(sim: Sim, id: WeaponId): Result {
  if (!hasWeapon(sim, id)) return { ok: false, text: `You aren't carrying a ${WEAPONS[id].name.toLowerCase()}.` };
  const a = sim.state.x.arms; a.trunk ??= [];
  if (sim.state.trunk.length + a.trunk.length >= 8) return { ok: false, text: 'The trunk is full.' };
  dropWeapon(sim, id);
  a.trunk.push(id);
  return { ok: true, text: `Stowed ${WEAPONS[id].name.toLowerCase()} in the trunk.` };
}
/** Pulls a stowed weapon back out of the car trunk onto your person. */
export function takeWeaponFromTrunk(sim: Sim, index: number): Result {
  const list = sim.state.x.arms.trunk; if (!list || index < 0 || index >= list.length) return { ok: false, text: 'Nothing there.' };
  const id = list[index];
  if (hasWeapon(sim, id)) return { ok: false, text: `You already carry a ${WEAPONS[id].name.toLowerCase()}.` };
  list.splice(index, 1);
  giveWeapon(sim, id, 0);
  return { ok: true, text: `Took ${WEAPONS[id].name.toLowerCase()} from the trunk.` };
}
/** Stores a carried weapon at an owned property's rack. */
export function stashWeaponAtLot(sim: Sim, lot: number, id: WeaponId): Result {
  if (!hasWeapon(sim, id)) return { ok: false, text: `You aren't carrying a ${WEAPONS[id].name.toLowerCase()}.` };
  const a = sim.state.x.arms; a.stash ??= {}; a.stash[lot] ??= [];
  if (a.stash[lot].length >= 12) return { ok: false, text: 'Weapon rack here is full.' };
  dropWeapon(sim, id);
  a.stash[lot].push(id);
  return { ok: true, text: `Stored ${WEAPONS[id].name.toLowerCase()} on the rack.` };
}
/** Takes a stored weapon off a property's rack onto your person. */
export function takeWeaponFromLot(sim: Sim, lot: number, index: number): Result {
  const list = sim.state.x.arms.stash?.[lot]; if (!list || index < 0 || index >= list.length) return { ok: false, text: 'Nothing there.' };
  const id = list[index];
  if (hasWeapon(sim, id)) return { ok: false, text: `You already carry a ${WEAPONS[id].name.toLowerCase()}.` };
  list.splice(index, 1);
  giveWeapon(sim, id, 0);
  return { ok: true, text: `Took ${WEAPONS[id].name.toLowerCase()} off the rack.` };
}
/** What a slot holds: 0 fists, 1 something to swing, 2 a gun. Null for fists and empty slots. */
export function inSlot(sim: Sim, slot: number): WeaponId | null {
  if (!slot) return null;
  const a = sim.state.x.arms, want = slot === 1 ? a.melee : a.gun; if (hasWeapon(sim, want)) return want;
  return weaponsOwned(sim, slot === 1 ? 'melee' : 'gun')[0] ?? null;
}
export const slotOf = (id: WeaponId): 1 | 2 => (WEAPONS[id].slot === 'melee' ? 1 : 2);
/** Puts a weapon in its slot. */
export function choose(sim: Sim, id: WeaponId) { if (hasWeapon(sim, id)) sim.state.x.arms[WEAPONS[id].slot] = id; }
/** The next weapon in a slot, for pressing its key again. */
/** Bolt cutters are the thing in the player's hands: drawn, and not behind a crate. */
export const cuttersOut = (sim: Sim, slot: number) => slot === 1 && !sim.state.hand && !pushed(sim) && inSlot(sim, 1) === 'cutters';
export const crowbarOut = (sim: Sim, slot: number) => slot === 1 && !sim.state.hand && !pushed(sim) && inSlot(sim, 1) === 'crowbar';
export const shovelOut = (sim: Sim, slot: number) => slot === 1 && !sim.state.hand && !pushed(sim) && inSlot(sim, 1) === 'shovel';
export function cycle(sim: Sim, slot: 1 | 2) { const all = weaponsOwned(sim, slot === 1 ? 'melee' : 'gun'), now = inSlot(sim, slot); if (now && all.length > 1) choose(sim, all[(all.indexOf(now) + 1) % all.length]); }
/** Hands the player a weapon, with rounds if it needs them. Somebody who has one already keeps the rounds. */
export function giveWeapon(sim: Sim, id: WeaponId, rounds = 0): Result {
  const w = sim.state.weapons, had = hasWeapon(sim, id), name = WEAPONS[id].name; w.ammo += rounds;
  if (had) return { ok: rounds > 0, text: rounds ? `You have one already. ${rounds} rounds taken.` : `You have a ${name.toLowerCase()} already.` };
  if (id === 'bat') w.bat = true; else if (id === 'pistol') w.pistol = true; else sim.state.x.arms.own.push(id);
  choose(sim, id); return { ok: true, text: `${name}${rounds ? ` and ${rounds} rounds` : ''}. Press ${slotOf(id) + 1} to hold it.` };
}
/** Takes a weapon away, as when somebody borrows it. */
export function dropWeapon(sim: Sim, id: WeaponId) { const w = sim.state.weapons, a = sim.state.x.arms; if (id === 'bat') w.bat = false; else if (id === 'pistol') w.pistol = false; else a.own = a.own.filter(k => k !== id); }
export function buyWeapon(sim: Sim, id: WeaponId): Result {
  const { price, slot, name } = WEAPONS[id]; if (!price) return { ok: false, text: "They don't sell those." };
  if (hasWeapon(sim, id)) return { ok: false, text: `You have a ${name.toLowerCase()} already.` };
  if (sim.state.dirty < price) return { ok: false, text: `You need $${price}.` };
  sim.state.dirty -= price; return giveWeapon(sim, id, slot === 'gun' ? 12 : 0);
}
export const arms = {
  fresh: (): Arms => ({ own: [], melee: 'bat', gun: 'pistol' }),
  busted: sim => { if (arrestTerms(sim).takes === 'all') sim.state.x.arms.own = []; },
} satisfies Feature<Arms>;
