/**
 * A small game played over the street view, such as picking a lock or hot-wiring a car. Only one runs at a time. While it
 * does, the player stands still, the world keeps moving, and the mouse and keys go here instead of to the player.
 * Escape, getting hurt or being cuffed ends it as 'quit'. Draw into the element given to `mount`; it is emptied afterwards.
 * Style it from the shared colours in src/style.css.
 */
export type Outcome = 'won' | 'lost' | 'quit';
export interface MiniGame {
  mount(el: HTMLElement): void;
  /** Runs every frame. Return an outcome to finish. */
  step(dt: number): Outcome | null;
  /** A key by its `KeyboardEvent.code`, or 'Mouse0' for the left button. */
  key(code: string, down: boolean): void;
  /** Mouse movement in pixels. */
  move(dx: number, dy: number): void;
  /** The city's clock stands still for as long as it runs, for the ones that would eat up a night. */ readonly still?: boolean;
}
export interface Running { game: MiniGame; done: (o: Outcome) => void }
