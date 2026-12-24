/**
 * The name on the title screen, cut from Brogreen's mockup: the logo, the chain slung under it and the shape of the
 * gold letters, where a shine passes. Everything that moves does so by CSS transform and opacity alone, so it carries
 * on while the city and its shaders are still being built. It bounces and swings in time with the menu beat.
 */
import chain from './title-art/chain.webp';
import gold from './title-art/gold.webp';
import logo from './title-art/logo.webp';

export function dressTitle(h1: HTMLElement) {
  const picture = (src: string, cls: string) => { const i = document.createElement('img'); i.src = src; i.className = cls; i.alt = ''; return i; };
  const box = document.createElement('div'), shine = document.createElement('div');
  box.className = 'logo'; shine.className = 'shine'; shine.style.maskImage = `url(${gold})`; shine.append(document.createElement('i'));
  const sparks = [[17, 66], [52, 62], [81, 55]].map(([x, y], i) => { const s = document.createElement('b'); s.style.cssText = `left:${x}%;top:${y}%;animation-delay:calc(var(--beat) * ${-i * 1.5})`; return s; });
  box.append(picture(logo, 'base'), shine, picture(chain, 'chain'), ...sparks);
  h1.setAttribute('aria-label', 'Justle World'); h1.classList.add('art'); h1.replaceChildren(box);
}

/** Starts the bounce, and holds every movement to the beat. `time` is how far into the loop the sound is, if it plays. */
export function keepTime(h1: HTMLElement, time: () => number | null) {
  h1.classList.add('beat');
  const step = () => {
    const at = time();
    if (at === null) return;
    for (const a of h1.getAnimations({ subtree: true })) if (Math.abs(Number(a.currentTime) - at * 1000) > 50) a.currentTime = at * 1000;
  };
  step();
  const timer = setInterval(() => { if (!h1.offsetParent) return; step(); }, 500);
  return () => clearInterval(timer);
}
