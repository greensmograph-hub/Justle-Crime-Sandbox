import './board.css';
import type { Game } from '../game/game';
import { looksOf } from '../render/board';
import { GANGS, type Gang } from '../sim/data';
import { money } from '../core/money';
import { JOBS, PRINCIPLES, RACKETS, STRONG, WEAK, boardName, bossPrinciple, flipPrice, flipSnitch, haunt, isBoss, jobName, known, markFile, onBoard, principleOf, underbossPrinciple, type File } from '../sim/nemesis';
import { activePrinciple, armsRunLabel, armsStarved, backExile, frictionLabel, gangFriction, gangOpsOf, heistLabel, hijackArmsRun, interceptHeist, knowsGangOps, opsStatusText, partnerHeist, postureText, sellOutExile, tipOffArmsRun, tipOffPolice } from '../sim/gangops';
import { WEAPONS } from '../sim/arms';
import { memberBy, outfitOf } from '../sim/rivals';
import type { Sim } from '../sim/sim';
import { knownGang } from '../sim/unlocks';
import { lotOf, lotPoint } from '../world/city';
import type { Panel, Row, View } from './panel';
import { sideTone } from './tone';

/** The murder board: everybody the player knows of in each gang, pinned to cork with string between them. The rules are in src/sim/nemesis.ts. */
const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;
/** A small photo. Without a name it is a blurred shot from across the street. */
function photo(sim: Sim, f: File): HTMLCanvasElement {
  const e = document.createElement('canvas'), c = e.getContext('2d')!, k = looksOf(sim, f), named = known(sim, f, 'name'); e.width = 46; e.height = 36; e.setAttribute('aria-hidden', 'true');
  const box = (col: string, x: number, y: number, w: number, h: number) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
  box(named ? '#8a97a0' : '#6c7478', 0, 0, 46, 36); box('#707c84', 0, 20, 46, 1); if (!named) c.filter = 'blur(1.6px) saturate(0.4)';
  const hair = hex(k.hair), skin = hex(k.skin), big = k.hairKind === 'afro' ? 3 : k.hairKind === 'bald' ? -1 : 1, falls = ['long', 'bob', 'braids', 'waves', 'shoulder', 'fringe', 'dreads', 'mullet'].includes(k.hairKind);
  if (k.hairKind !== 'bald') box(hair, 16 - big, 6 - big, 14 + big * 2, falls ? 22 : 10 + big);
  box(hex(k.topColor), 7, 28, 32, 8); box(hex(k.topColor), 10, 26, 26, 3); box(hex(k.under), 20, 26, 6, 5); box(skin, 20, 22, 6, 5); box(skin, 16, 8, 14, 15); box(skin, 18, 23, 10, 1);
  if (k.hairKind !== 'bald') box(hair, 16, 6, 14, k.hairKind === 'buzz' ? 3 : 4);
  if (k.hat !== 'none') { box(hex(k.hatColor), 15, 4, 16, 6); if (k.hat !== 'beanie' && k.hat !== 'watchcap' && k.hat !== 'durag' && k.hat !== 'bandana' && k.hat !== 'headband') box(hex(k.hatColor), 14, 9, 19, 2); }
  box('#1a1512', 18, 13, 3, 1); box('#1a1512', 25, 13, 3, 1); if (k.shades) { box('#15151a', 17, 14, 5, 3); box('#15151a', 24, 14, 5, 3); box('#15151a', 22, 14, 2, 1); } else { box('#f0ece4', 18, 15, 3, 2); box('#f0ece4', 25, 15, 3, 2); box('#1a1512', 19, 15, 1, 2); box('#1a1512', 26, 15, 1, 2); }
  c.globalAlpha = 0.35; box('#000', 22, 16, 2, 3); c.globalAlpha = 1; if (k.beard > 0.3) box(hair, 17, 20, 12, 3); box('#7c3a34', 20, 20, 6, 1);
  if (f.scars) for (let i = 0; i < 5; i++) box('#8c2f2a', 26 + (i >> 1), 13 + i, 1, 1);
  return e;
}
/** The boss on top, and under them the people with a job, then the soldiers, then the dead. */
const ROW = 124, WIDE = 8;
function cork(g: Game, gang: Gang, picked: number, pick: (who: number) => void): HTMLElement {
  const { sim } = g, all = sim.state.x.nemesis.files.filter(f => f.gang === gang && onBoard(sim, f)), place = (f: File) => (f.dead ? 2 : known(sim, f, 'job') && f.job ? 0 : 1), boss = all.filter(f => !f.dead && isBoss(sim, f)), rest = all.filter(f => !boss.includes(f)).sort((a, b) => place(a) - place(b)), rows = [boss, rest.slice(0, WIDE), rest.slice(WIDE)].filter(r => r.length);
  const box = document.createElement('div'), NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'); box.className = `cork ${sideTone(gang)}`; box.style.height = `${Math.max(1, rows.length) * ROW + 14}px`; box.append(svg);
  const at = rows.map((r, j) => r.map((_, i) => ({ x: ((i + 0.5) / r.length) * 100, y: 14 + j * ROW })));
  rows.forEach((r, j) => r.forEach((f, i) => {
    const p = at[j][i]; if (j && !f.dead && boss.length) { const up = at[0][0], l = document.createElementNS(NS, 'line'); for (const [k, v] of Object.entries({ x1: `${up.x}%`, y1: up.y, x2: `${p.x}%`, y2: p.y })) l.setAttribute(k, String(v)); svg.append(l); }
    const b = document.createElement('button'), n = document.createElement('b'), s = document.createElement('small'); b.type = 'button'; b.className = `pin${f.dead ? ' dead' : ''}${sim.state.x.nemesis.mark === f.who ? ' marked' : ''}`;
    b.style.left = `${p.x}%`; b.style.top = `${p.y}px`; b.style.transform = `rotate(${((f.who * 37) % 7) - 3}deg)`; b.setAttribute('aria-pressed', String(f.who === picked));
    n.textContent = known(sim, f, 'name') ? (f.alias ? `"${f.alias}" ${sim.state.people[f.who].last}` : sim.name(sim.state.people[f.who])) : '?'; s.textContent = f.dead ? 'Dead' : f.hurt ? 'In hospital' : known(sim, f, 'job') ? jobName(sim, f) : 'Job unknown'; b.setAttribute('aria-label', `${boardName(sim, f)}, ${s.textContent}`);
    b.append(photo(sim, f), n, s); b.onclick = () => pick(f.who); box.append(b);
  }));
  if (all.length < 2) { const p = document.createElement('p'); p.className = 'none'; p.textContent = 'Plenty of room for more faces.'; box.append(p); }
  return box;
}
/** What is known about one of them, and what to do about it. */
function card(g: Game, f: File): Row[] {
  const { sim } = g, m = memberBy(sim, f.who)?.m, h = haunt(sim, f), q = (ok: boolean, text: string) => (ok ? text : 'Unknown'), x = sim.state.x.nemesis;
  const rows: Row[] = [{ h: boardName(sim, f), tone: sideTone(f.gang), n: f.dead ? `died day ${f.dead}` : known(sim, f, 'strong') || f.wins || f.scars ? `level ${f.level}` : undefined }];
  if (!f.dead) rows.push({ label: x.mark === f.who ? 'Let it go' : 'Go after them', main: x.mark !== f.who, note: x.mark === f.who ? 'They are marked now' : h && h.place >= 0 ? 'Marks where to find them. A corner crew you pay for a hit goes for them first' : isBoss(sim, f) ? 'The boss keeps off the street. Find their safehouse first' : 'You need to find out where they spend the day', run: () => { const r = markFile(sim, f); if (x.mark === f.who && h && h.place >= 0) g.waypoint = { ...lotPoint(g.city.lots[lotOf(h.place)], 0), label: boardName(sim, f) }; return r; } });
  const showPrinciple = (isBoss(sim, f) || f.job === 'right') && (known(sim, f, 'code') || knowsGangOps(sim, f.gang) || known(sim, f, 'weak'));
  const pr = PRINCIPLES[principleOf(sim, f)];
  rows.push({ pairs: [['Job', q(known(sim, f, 'job'), `${jobName(sim, f)}${f.job && !isBoss(sim, f) ? `. ${JOBS[f.job].note}` : ''}`)], ...(isBoss(sim, f) || f.job === 'right' ? [['Code', q(showPrinciple, `${pr.label} ("${pr.motto}"). ${pr.forbids}`)] as [string, string]] : []), ['Found', f.dead ? 'In the ground' : f.hurt ? 'In hospital' : m && m.cell > sim.now() ? 'In a cell' : h?.text ?? 'Unknown'], ['Carries', q(known(sim, f, 'gun'), m?.gun ? WEAPONS[m.gun].name : 'Nothing')],
      ['Good at', q(known(sim, f, 'strong'), `${STRONG[f.strong].label}. ${STRONG[f.strong].note}`)], ['Weak spot', q(known(sim, f, 'weak'), `${WEAK[f.weak].label}. ${WEAK[f.weak].note}`)]] });
  if (!f.dead && !isBoss(sim, f)) {
    const fric = gangFriction(sim, f.gang);
    if (f.snitch === 'player') {
      rows.push({ chips: [{ text: 'Your informant', tone: 'cash' }] });
    } else if (f.snitch === 'cops' && knowsGangOps(sim, f.gang)) {
      rows.push({ chips: [{ text: 'Suspected police snitch', tone: 'bad' }] });
    } else if ((known(sim, f, 'weak') && (f.weak === 'greedy' || f.weak === 'coward')) || fric >= 40) {
      rows.push({ label: `Flip as informant (${money(flipPrice(f))})`, note: 'Uncovers their lair, codes, rackets, and feeds live intel', off: sim.state.dirty < flipPrice(f), run: () => flipSnitch(sim, f, fric) });
    }
  }
  if (f.grudge >= 30 && !f.dead) rows.push({ chips: [{ text: 'Has it in for you', tone: 'bad' }] });
  if (f.past.length) rows.push({ h: 'Between you and them' }, ...f.past.map(p => ({ p: `${p}.` })));
  return rows;
}
const at = new WeakMap<Game, { gang: Gang; who: number }>();
export function openBoard(g: Game, panel: Panel) {
  const { sim } = g, show = () => panel.open(view);
  const view = (): View => {
    const gangs = GANGS.filter(q => knownGang(sim, q) && sim.state.x.nemesis.files.some(f => f.gang === q && onBoard(sim, f))), now = at.get(g) ?? { gang: gangs[0], who: -1 }; if (!gangs.includes(now.gang)) now.gang = gangs[0]; at.set(g, now);
    if (!gangs.length) return { title: 'Murder board', rows: [{ p: 'Nothing on it yet. Walk through a gang\'s turf and get a look at its people.' }] };
    const files = sim.state.x.nemesis.files.filter(f => f.gang === now.gang && onBoard(sim, f)), f = files.find(q => q.who === now.who) ?? files.find(q => isBoss(sim, q)) ?? files[0], o = outfitOf(sim, now.gang), n = files.filter(q => !q.dead).length;
    const opsKnown = knowsGangOps(sim, now.gang), ops = gangOpsOf(sim, now.gang), fric = gangFriction(sim, now.gang), bp = PRINCIPLES[activePrinciple(sim, now.gang)], upKey = underbossPrinciple(sim, now.gang), up = upKey ? PRINCIPLES[upKey] : null;
    const acting = ops.actingBoss != null ? sim.state.people[ops.actingBoss] : null;
    const ex = ops.exiled, exPerson = ex ? sim.state.people[ex.who] : null;
    const opsRows: Row[] = o.gone ? [] : opsKnown
      ? [{ h: 'Racket & code', tone: sideTone(now.gang) }, { pairs: [
          [acting ? 'Acting boss' : 'Boss code', `${acting ? `${sim.name(acting)} · ` : ''}${bp.label} ("${bp.motto}") · ${bp.forbids}`],
          ...(up && !acting ? [['Underboss code', `${up.label} ("${up.motto}")${upKey !== bossPrinciple(sim, now.gang) ? ' — clashes with Boss' : ''}`] as [string, string]] : []),
          ['Internal friction', frictionLabel(fric)],
          ['Posture', postureText(ops)],
          ...(armsStarved(sim, now.gang) ? [['Arms supply', 'Starved — war squads short on guns'] as [string, string]] : []),
          ['Active rackets', ops.rackets.map(r => RACKETS[r].label).join(', ')],
          ['Operations', opsStatusText(ops)],
        ] }]
      : [{ h: 'Racket & code', tone: sideTone(now.gang) }, { p: 'Unknown. Meet their boss, uncover two of their jobs, or locate their safehouse to learn their rackets and code.' }];
    if (!o.gone && ops.armsRun?.known) {
      const run = ops.armsRun;
      opsRows.push(
        { h: 'Incoming arms shipment', tone: 'bad' },
        { p: `${sim.factionName(now.gang)} have an arms drop scheduled: ${armsRunLabel(sim, run)}.${run.trapped ? ' Police are watching the drop.' : ''}` },
        ...(!run.trapped ? [
          { label: 'Hijack arms shipment ($250)', main: true, note: `Steal ${run.guns} handguns + heavy weapon and starve their war squads`, off: sim.state.dirty < 250, run: () => hijackArmsRun(sim, now.gang) },
          { label: 'Tip off the police (free)', note: 'Police seize the drop on arrival day & spike their Fed file', run: () => tipOffArmsRun(sim, now.gang) },
        ] : []),
      );
    }
    if (!o.gone && ops.heist?.known) {
      const h = ops.heist;
      opsRows.push(
        { h: 'Planned heist', tone: 'bad' },
        { p: `${sim.factionName(now.gang)} are staging a ${heistLabel(sim, h)}.${h.trapped ? ' Police trap is set.' : h.partnered ? ' You are partnered for a 50/50 split.' : ''}` },
        ...(!h.trapped && !h.partnered ? [
          { label: 'Tip off the police (free)', note: 'Gang walks into a sting on heist day — arrests their people & spikes their Fed file', run: () => tipOffPolice(sim, now.gang) },
          { label: 'Ambush & steal the score ($300)', main: true, note: `Pocket ~${money(Math.round(h.take * 0.65))} and leave them empty-handed`, off: sim.state.dirty < 300, run: () => interceptHeist(sim, now.gang) },
          { label: 'Offer to partner (50/50 split)', note: `Split ~${money(Math.round(h.take * 0.5))} each and cool hostility`, off: !!o.war || sim.state.hostility[now.gang] >= 55, run: () => partnerHeist(sim, now.gang) },
        ] : []),
      );
    }
    if (!o.gone && ex && exPerson) {
      const cornerTxt = ex.corner >= 0 ? ` running a splinter crew on ${sim.city.corners[ex.corner].name}` : '';
      opsRows.push(
        { h: `Exiled ${ex.role}: ${sim.name(exPerson)}`, tone: 'goal' },
        { p: `${sim.name(exPerson)} was forced out of the ${sim.factionName(now.gang)}${cornerTxt} and wants the chair back.` },
        { label: `Back ${exPerson.first}'s comeback ($1,200)`, main: true, note: 'Ousts the current boss, restores their code, and earns their loyalty', off: sim.state.dirty < 1200, run: () => backExile(sim, now.gang) },
        { label: `Sell out ${exPerson.first} to current boss (+$800)`, note: 'Eliminates the exile and wins goodwill with the current boss', run: () => sellOutExile(sim, now.gang) },
      );
    }
    return { title: 'Murder board', tone: sideTone(now.gang), sub: `The ${sim.factionName(now.gang)} · ${o.gone ? 'nobody left' : `${n} ${n === 1 ? 'person' : 'people'} you know of`}`, tabs: gangs.map(q => ({ name: sim.factionName(q), tone: sideTone(q), on: q === now.gang, go: () => { now.gang = q; now.who = -1; } })),
      rows: [{ banner: cork(g, now.gang, f.who, who => { now.who = who; show(); }) }, ...opsRows, ...card(g, f), { h: 'Finding out more', tone: 'goal' }, { p: 'Get close to them, or fly a drone over their shops. Search the ones you put down.' }, { p: 'Ask shopkeepers near their turf who owe you, pay a corner crew, or find the one who can be bought.' }, { p: 'Shopkeepers there who trust you pass on what they see.' }] };
  };
  show();
}
