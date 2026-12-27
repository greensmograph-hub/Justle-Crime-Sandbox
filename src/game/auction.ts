import { worthOf, type Thing } from '../sim/storage';

/**
 * The bidding for a storage unit, without any drawing. First a short look from the doorway, then three regulars, each with
 * habits to be read: one chases furniture, one pushes the price up and then drops out, and one quits early.
 */
export type Habit = 'furniture' | 'bluffer' | 'early';
export interface Bidder { name: string; habit: Habit; /** The most they will pay. */ limit: number; out: boolean; say: string; /** Seconds the words stay up, and since they last raised a paddle. */ said: number; raised: number }
export type AuctionSound = 'tick' | 'bid' | 'going' | 'gavel' | 'out';
export const LOOK = 9, OPENING = 20, /** Quiet seconds before each call. */ CALLS = [2.2, 1.3, 1.3];
export const stepAt = (price: number) => (price < 100 ? 10 : price < 400 ? 25 : 50);
export const REGULARS: { name: string; habit: Habit; colour: number; lines: { in: string; high: string; out: string } }[] = [
  { name: 'Dot', habit: 'furniture', colour: 0xd8589a, lines: { in: 'Mine.', high: 'That sideboard is going in my shop.', out: 'Not for that.' } },
  { name: 'Marcus', habit: 'bluffer', colour: 0x4a90d8, lines: { in: 'Oh, I want this one.', high: 'You do not know what I know.', out: '...all yours.' } },
  { name: 'Lou', habit: 'early', colour: 0xc8a03a, lines: { in: 'Sure.', high: 'Keep it sensible, people.', out: "I'm done." } },
];
/** What each of them would go to, from what can be seen. */
export function limits(things: Thing[], random: () => number): Record<Habit, number> {
  const seen = things.filter(t => !t.hidden), jitter = () => 0.8 + random() * 0.45;
  const value = seen.reduce((n, t) => n + worthOf(t), 0), furniture = seen.filter(t => t.furn).reduce((n, t) => n + worthOf(t), 0);
  return {
    furniture: Math.round((value * 0.45 + furniture * 1.3 + 20) * jitter()),
    // Pushes up to near what it is worth whether they want it or not, and now and then well past.
    bluffer: Math.round((value * 0.7 + 40) * jitter() * (random() < 0.15 ? 1.7 : 1)),
    early: Math.round((value * 0.35 + 25) * jitter()),
  };
}

export class AuctionRules {
  readonly bidders: Bidder[]; price = OPENING; /** -2 nobody yet, -1 the player, else a bidder. */ leader = -2; calls = 0;
  look: number = LOOK; /** Seconds since the hammer last moved. */ slam = 9; state: 'look' | 'open' | 'won' | 'lost' = 'look'; sounds: AuctionSound[] = [];
  private quiet = 0; private wait: number; /** Whether the player has walked away from it. */ passed = false;
  constructor(things: Thing[], readonly cash: number, private random: () => number = Math.random) {
    const top = limits(things, random);
    this.bidders = REGULARS.map(r => ({ name: r.name, habit: r.habit, limit: top[r.habit], out: false, say: '', said: 0, raised: 9 }));
    this.wait = 1;
  }
  /** What the next bid would be, `jump` steps at once. */
  next(jump = 1) { return this.leader === -2 ? this.price + (jump - 1) * stepAt(this.price) : this.price + jump * stepAt(this.price); }
  can(jump = 1) { return this.state === 'open' && !this.passed && this.leader !== -1 && this.next(jump) <= this.cash; }
  private raise(who: number, amount: number) { this.price = amount; this.leader = who; this.calls = 0; this.quiet = 0; this.wait = 0.7 + this.random() * 1.1; this.sounds.push('bid'); }
  bid(jump = 1) {
    if (this.state === 'look') { this.look = 0; return; }
    if (this.can(jump)) this.raise(-1, this.next(jump));
  }
  pass() { if (this.state === 'look') this.look = 0; this.passed = true; }
  private speak(b: Bidder, text: string) { b.say = text; b.said = 1.8; }
  step(dt: number) {
    for (const b of this.bidders) { b.said -= dt; b.raised += dt; }
    this.slam += dt;
    if (this.state === 'look') { const was = Math.ceil(this.look); if ((this.look -= dt) <= 0) this.state = 'open'; else if (Math.ceil(this.look) !== was && this.look < 3) this.sounds.push('tick'); return; }
    if (this.state !== 'open') return;
    this.quiet += dt;
    const need = this.next(), ready = this.bidders.map((b, i) => ({ b, i })).filter(q => !q.b.out && q.i !== this.leader);
    for (const { b, i } of ready) if (b.limit < need) { b.out = true; this.speak(b, REGULARS[i].lines.out); this.sounds.push('out'); }
    const able = ready.filter(q => !q.b.out);
    if (able.length && this.quiet >= this.wait && this.calls < 2) {
      const { b, i } = able[Math.floor(this.random() * able.length)];
      // The bluffer jumps while there is room, to frighten the others off.
      const jump = b.habit === 'bluffer' && need + 2 * stepAt(this.price) <= b.limit * 0.8 && this.random() < 0.6 ? 3 : 1;
      this.raise(i, this.next(jump)); b.raised = 0; this.speak(b, this.random() < 0.3 || jump > 1 ? REGULARS[i].lines.high : REGULARS[i].lines.in);
      return;
    }
    if (this.quiet < CALLS[this.calls]) return;
    this.quiet = 0;
    if (this.leader === -2) { if (++this.calls >= 3) this.state = 'lost'; else { this.slam = 0; this.sounds.push('going'); } return; }
    if (++this.calls >= 3) { this.state = this.leader === -1 ? 'won' : 'lost'; this.sounds.push('gavel'); } else this.sounds.push('going');
    this.slam = 0;
  }
}
