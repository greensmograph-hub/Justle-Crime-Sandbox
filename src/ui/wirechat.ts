/** Dark hackerspace page on the computer: a glitched, deepfaked video call with the 4th (black-hat) broker, paid in crypto coins. */
import type { Game } from '../game/game';
import { HACKER_CONF, buyAtmBypass, buyBankScan, buyCyberShield, buyDigitalScrub, buyScannerFeed, hackerOf, hackerReady, of as brokersOf, payHackerBuyIn } from '../sim/brokers';
import type { Result } from '../sim/sim';
import { lotOf, lotPoint } from '../world/city';
import type { Panel } from './panel';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', ...kids: (Node | string)[]) => {
  const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e;
};

/** Animates a retro deepfaked/glitched video call feed inside the canvas until detached from DOM. */
function mountFeed(cv: HTMLCanvasElement, handle: string, status: string, speaking: boolean) {
  const ctx = cv.getContext('2d'); if (!ctx) return;
  const W = cv.width, H = cv.height;
  let raf = 0;
  const start = performance.now();

  const draw = (now: number) => {
    if (!cv.isConnected) { cancelAnimationFrame(raf); return; }
    const t = (now - start) / 1000;

    // 1. Dark hackerspace background
    ctx.fillStyle = '#040a07';
    ctx.fillRect(0, 0, W, H);

    // Server racks & blinking LEDs in background
    ctx.fillStyle = '#091610';
    for (let i = 0; i < 4; i++) {
      const rx = i < 2 ? 14 + i * 44 : W - 98 + (i - 2) * 44;
      ctx.fillRect(rx, 24, 34, H - 40);
      ctx.strokeStyle = '#123824'; ctx.strokeRect(rx + 0.5, 24.5, 33, H - 41);
      for (let row = 0; row < 8; row++) {
        const blink = Math.sin(t * (2.5 + row * 0.7) + i * 3 + row) > 0.25;
        ctx.fillStyle = blink ? (row % 3 === 0 ? '#00e5ff' : '#3cff5a') : '#0d2618';
        ctx.fillRect(rx + 6, 32 + row * 16, 4, 3);
        ctx.fillStyle = '#0f2d1d';
        ctx.fillRect(rx + 14, 32 + row * 16, 14, 3);
      }
      ctx.fillStyle = '#091610';
    }

    // Subtle scrolling hex columns on edges
    ctx.font = '10px monospace';
    ctx.fillStyle = 'rgba(60, 255, 90, 0.16)';
    for (let col = 0; col < 2; col++) {
      const x = col === 0 ? 106 : W - 150;
      for (let r = 0; r < 11; r++) {
        const v = Math.floor((t * 12 + r * 37 + col * 91) % 256).toString(16).padStart(2, '0').toUpperCase();
        ctx.fillText(`0x${v}${((r * 19 + col * 7) % 256).toString(16).padStart(2, '0').toUpperCase()}`, x, 26 + r * 16);
      }
    }

    // 2. Hooded figure silhouette (center)
    const cx = W / 2, bob = Math.sin(t * 1.9) * 1.6;
    const glitch = Math.sin(t * 13.7) > 0.86 ? (Math.sin(t * 71) * 6) : 0;

    // Shoulders / hoodie
    ctx.fillStyle = '#0b1812';
    ctx.beginPath();
    ctx.moveTo(cx - 76, H);
    ctx.quadraticCurveTo(cx - 64, H - 62 + bob, cx - 28, H - 72 + bob);
    ctx.lineTo(cx + 28, H - 72 + bob);
    ctx.quadraticCurveTo(cx + 64, H - 62 + bob, cx + 76, H);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#1b5e36'; ctx.lineWidth = 1.5; ctx.stroke();

    // Hood outline
    ctx.fillStyle = '#07110c';
    ctx.beginPath();
    ctx.ellipse(cx + glitch * 0.3, 84 + bob, 42, 52, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#268049'; ctx.stroke();

    // 3. Deepfaked / glitched face mask inside hood
    const fx = cx - 26 + glitch, fy = 52 + bob, fw = 52, fh = 62;
    // RGB chromatic ghost
    if (Math.abs(glitch) > 0.5) {
      ctx.fillStyle = 'rgba(0, 229, 255, 0.28)'; ctx.fillRect(fx - 4, fy + 2, fw, fh);
      ctx.fillStyle = 'rgba(255, 40, 120, 0.24)'; ctx.fillRect(fx + 4, fy - 1, fw, fh);
    }
    // Pixel mosaic deepfake blocks
    const cell = 8;
    for (let gy = 0; gy < 7; gy++) {
      for (let gx = 0; gx < 6; gx++) {
        const seed = Math.sin(gx * 12.9 + gy * 78.2 + Math.floor(t * 6) * 1.7);
        const lum = 0.12 + ((seed + 1) * 0.5) * 0.26;
        ctx.fillStyle = `rgba(60, 255, 110, ${lum.toFixed(2)})`;
        ctx.fillRect(fx + 2 + gx * cell, fy + 4 + gy * cell, cell - 1, cell - 1);
      }
    }
    // Glowing cyber visor / shades across eyes
    ctx.fillStyle = '#00e5ff';
    ctx.fillRect(fx + 6, fy + 18, 17, 7);
    ctx.fillRect(fx + 29, fy + 18, 17, 7);
    ctx.fillStyle = '#041216';
    ctx.fillRect(fx + 9, fy + 20, 11, 3);
    ctx.fillRect(fx + 32, fy + 20, 11, 3);

    // Wireframe deepfake tracking box + facial landmarks
    ctx.strokeStyle = 'rgba(0, 229, 255, 0.75)'; ctx.lineWidth = 1;
    ctx.strokeRect(fx - 2, fy, fw + 4, fh);
    const L = 7;
    ctx.strokeStyle = '#3cff5a'; ctx.lineWidth = 2;
    for (const [bx, by, dx, dy] of [[fx - 4, fy - 2, L, L], [fx + fw + 4, fy - 2, -L, L], [fx - 4, fy + fh + 2, L, -L], [fx + fw + 4, fy + fh + 2, -L, -L]]) {
      ctx.beginPath(); ctx.moveTo(bx, by + dy); ctx.lineTo(bx, by); ctx.lineTo(bx + dx, by); ctx.stroke();
    }

    // 4. Synthesized voice waveform bar at bottom center
    const bars = 22, bw = 5, gap = 3, total = bars * (bw + gap);
    const wx = cx - total / 2, wy = H - 22;
    for (let i = 0; i < bars; i++) {
      const amp = speaking ? 4 + Math.abs(Math.sin(t * 14 + i * 0.7)) * 14 : 2 + Math.abs(Math.sin(t * 3 + i * 0.5)) * 4;
      ctx.fillStyle = i % 4 === 0 ? '#00e5ff' : '#3cff5a';
      ctx.fillRect(wx + i * (bw + gap), wy - amp / 2, bw, amp);
    }

    // 5. CRT scanlines & occasional horizontal tear
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    for (let y = 0; y < H; y += 3) ctx.fillRect(0, y, W, 1);
    if (Math.sin(t * 9.3) > 0.92) {
      const ty = Math.floor(((t * 173) % (H - 16)) + 8);
      ctx.fillStyle = 'rgba(60, 255, 90, 0.22)';
      ctx.fillRect(0, ty, W, 3);
    }

    // 6. Call HUD overlay
    ctx.font = 'bold 11px monospace';
    ctx.fillStyle = '#ff4455';
    if (Math.floor(t * 2) % 2 === 0) { ctx.beginPath(); ctx.arc(14, 14, 4, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = '#3cff5a';
    const secs = Math.floor(t), mm = String(Math.floor(secs / 60)).padStart(2, '0'), ss = String(secs % 60).padStart(2, '0');
    ctx.fillText(`REC  00:${mm}:${ss}  //  DEEPFAKE MASK v2.4`, 24, 18);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#00e5ff';
    ctx.fillText(`${handle}@dark.irc  [${status}]`, W - 12, 18);
    ctx.fillStyle = 'rgba(60, 255, 90, 0.8)';
    ctx.fillText('VOICE: MODULATED  |  PROXY: 4 HOPS', W - 12, H - 8);
    ctx.textAlign = 'left';
    ctx.fillText('SIGNAL: ENCRYPTED', 12, H - 8);

    raf = requestAnimationFrame(draw);
  };
  raf = requestAnimationFrame(draw);
}

/** Dark hackerspace video-call web page for the 4th broker. */
export function hackerPage(g: Game, panel?: Panel): HTMLElement {
  const { sim } = g, h = hackerOf(sim), x = brokersOf(sim), coins = sim.state.online.coins, P = HACKER_CONF.prices;
  const why = hackerReady(sim), status = !h.paid ? 'LOCKED' : why ? 'COOLDOWN' : 'LIVE';
  const root = el('div', 'wirechat');

  const top = el('div', 'wire-bar',
    el('span', 'wire-title', `// WIRECHAT 98 — <${h.handle}>`),
    el('span', 'wire-coins', `${coins.toFixed(2)} COINS`),
  );

  const cv = el('canvas', 'wire-feed');
  cv.width = 480; cv.height = 196;
  const lastNote = x.notes.find(n => n.tier === 'cyber');
  const subtitle = !h.paid
    ? `<${h.handle}> face is masked, voice is synth. send ${HACKER_CONF.buyIn} coins to open a private line. no cash, no names.`
    : why
      ? `<${h.handle}> ${why.toLowerCase()} keep your rigs humming.`
      : lastNote && lastNote.day === sim.state.day
        ? `<${h.handle}> ${lastNote.text}`
        : `<${h.handle}> line is clean. pick one job — one every ${HACKER_CONF.cooldown} days. coin only.`;

  const say = el('div', 'wire-say', subtitle);
  const badges = el('div', 'wire-badges');
  if (x.atmBypass) badges.append(el('span', 'wire-badge on', 'ATM BYPASS ARMED'));
  if (x.cyberShield >= sim.state.day) badges.append(el('span', 'wire-badge on', `ZERO-DAY SHIELD → DAY ${x.cyberShield}`));

  const run = (fn: () => Result) => {
    panel?.act(() => {
      const before = x.notes.length, r = fn();
      const topNote = x.notes[0];
      if (r.ok && x.notes.length > before && topNote?.lot !== undefined) {
        g.waypoint = { ...lotPoint(g.city.lots[lotOf(topNote.lot)], -1), label: sim.lotName(topNote.lot) };
      }
      g.sfx(r.ok ? 'mail' : 'deny');
      return r;
    });
  };

  const grid = el('div', 'wire-grid');
  const btn = (label: string, cost: string, note: string, disabled: boolean, fn: () => Result) => {
    const b = el('button', 'wire-btn',
      el('span', 'wire-btn-head', el('b', '', label), el('em', '', cost)),
      el('small', '', note),
    );
    b.type = 'button'; b.disabled = disabled;
    b.onclick = () => run(fn);
    grid.append(b);
  };

  if (!h.paid) {
    btn('OPEN PRIVATE CHANNEL', `${HACKER_CONF.buyIn} COINS`, 'One-time crypto buy-in. Unlocks all black-hat digital jobs.', coins < HACKER_CONF.buyIn, () => payHackerBuyIn(sim));
  } else {
    const off = !!why;
    btn('ATM NETWORK BYPASS', `${P.atm} COINS`, 'Next cash machine hit skips silent alarms & dye packs (no jammer).', off || coins < P.atm || x.atmBypass, () => buyAtmBypass(sim));
    btn('ZERO-DAY CYBER SHIELD', `${P.shield} COINS`, '0% hack risk across all your computers for 5 days.', off || coins < P.shield, () => buyCyberShield(sim));
    btn('POLICE DISPATCH SCANNER', `${P.scanner} COINS`, 'Live citywide heat feed on your Map & City page for 4 days.', off || coins < P.scanner, () => buyScannerFeed(sim));
    btn('BANK LEDGER FORECLOSURE', `${P.scan} COINS`, 'Exposes a defaulting business for a 25% buyout discount (3 days).', off || coins < P.scan, () => buyBankScan(sim));
    btn('DIGITAL FOOTPRINT SCRUB', `${P.scrub} COINS`, '-15 heat where you run computers & -8 off your Federal file.', off || coins < P.scrub, () => buyDigitalScrub(sim));
  }

  root.append(top, cv, say);
  if (badges.childNodes.length) root.append(badges);
  root.append(grid);

  const cyberNotes = x.notes.filter(n => n.tier === 'cyber').slice(0, 3);
  if (cyberNotes.length) {
    const log = el('div', 'wire-log', el('div', 'wire-log-h', '// CHANNEL LOG'));
    for (const n of cyberNotes) log.append(el('div', 'wire-log-row', `[DAY ${n.day}] ${n.text}`));
    root.append(log);
  }

  if (typeof requestAnimationFrame !== 'undefined') mountFeed(cv, h.handle, status, !why || !h.paid);
  return root;
}
