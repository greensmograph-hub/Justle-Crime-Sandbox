/** Dollars as the player reads them. On its own so that features can use it without loading the simulation, which loads them. */
export const money = (n: number) => (n < 0 ? '-$' : '$') + Math.abs(Math.round(n)).toLocaleString('en-US');
