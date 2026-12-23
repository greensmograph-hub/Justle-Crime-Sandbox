import * as THREE from 'three';
import type { Game } from '../game/game';
import { bubbles, heard } from '../game/chatter';

/** Draws the lines people say as small cards over their heads. */
export class ChatterView {
  private cards = new Map<object, HTMLDivElement>(); private at = new THREE.Vector3();
  constructor(private box: HTMLElement) { box.replaceChildren(); }
  update(g: Game, camera: THREE.Camera, screen: DOMRect, show: boolean) {
    const said = bubbles(g);
    for (const [a, el] of this.cards) if (!show || !said.has(a as never)) { el.remove(); this.cards.delete(a); }
    if (!show) return;
    for (const [a, b] of said) {
      let el = this.cards.get(a); if (!el) { el = document.createElement('div'); this.box.append(el); this.cards.set(a, el); }
      if (el.textContent !== b.text) el.textContent = b.text; el.className = b.tone;
      const q = this.at.set(a.x, a.y + (a.seat ? 1.55 : 2.05), a.z), far = q.distanceTo(camera.position); q.project(camera);
      // Behind the player, off the edge of the picture, or since gone round a corner.
      el.hidden = q.z > 1 || Math.abs(q.x) > 1.05 || Math.abs(q.y) > 1 || !heard(g, a);
      el.style.transform = `translate(${screen.left + (q.x * 0.5 + 0.5) * screen.width}px, ${screen.top + (0.5 - q.y * 0.5) * screen.height}px) translate(-50%, -100%) scale(${Math.max(0.7, Math.min(1, 6 / far))})`;
      el.style.opacity = String(Math.min(1, b.t * 3, (b.all - b.t) * 6));
    }
  }
}
