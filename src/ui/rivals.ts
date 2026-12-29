import { introRows } from './exporter';
import type { Actor } from '../game/actors';
import type { Game } from '../game/game';
import { GANGS, ITEMS, ITEM_KEYS, NEMESIS, RIVALS, TRUCE, type Gang, type Item } from '../sim/data';
import { bossTableQuote, exilePitch } from '../sim/gangflavor';
import { PRINCIPLES, RACKETS, allKnown, askAbout, boardName, buyNames, buyOut, fileOf, flipPrice, flipSnitch, fullName, heardOf, known, learn, onBoard, principleOf, sellPrice } from '../sim/nemesis';
import { activePrinciple, armsRunLabel, armsStarved, backExile, frictionLabel, gangFriction, gangOpsOf, heistLabel, hijackArmsRun, interceptHeist, knowsGangOps, opsStatusText, partnerHeist, postureText, sellOutExile, tipOffArmsRun, tipOffPolice } from '../sim/gangops';
import { BARTER, askDemand, blank, crates, cutWorth, duesWith, enough, goodWorth, inWords, lean, propose, shopWorth, shortOf, snag, tableOf, theirShop, theirTips, tipWorth, verdict, canDeliver, deliver, goodsText, handover, most, owedTo, promisable, waits, weigh, yourShops, yourTips, type Stake } from '../sim/barter';
import { yardBy } from '../sim/handoff';
import { BOARDS, hidden, nth, placeOf, ranking, type Board } from '../sim/ranks';
import { venueName, wayIn } from '../sim/sitdown';
import { OUTREACH, agree, canHear, feelerOf, found, lookInto, sendAhead, takeAlong, turnDown } from '../sim/outreach';
import { CHAIN, accept, awaited, blocked, calling, deposit, drinks, faceWord, fee, greeted, passTime, payUp, progress, sendWord, stranger, tieOf, vouch, warm } from '../sim/chain';
import { DEALS, TEMPERS, askLair, borders, bossOf, buyTip, calmDown, clock, crewAt, crewBy, crewName, daysLeft, dealWith, fighting, hireCrew, joinPrice, outfitOf, permit, person, poachPatronCrew, sendOff, shopsOf, terms, low, wordName, wouldBreak, type CornerCrew, type Outfit, type Term } from '../sim/rivals';
import { money, type Person, type Sim } from '../sim/sim';
import { lotOf, lotPoint } from '../world/city';
import { knownCrew, knownGang } from '../sim/unlocks';
import type { Screen } from './features';
import type { Action, Row, View } from './panel';
import { sideTone } from './tone';
import { turfRows } from './poach';
import { workRows } from './rough';
import { answers, called, riseOf } from '../sim/rise';
import { bossRows, warRows } from './war';
import { takeOver, proud } from '../sim/ways';
import { opinion, opinionWord, vassal } from '../sim/bosses';
import { backedRows, coldView, crewChips, crewTable, crewTone, helpRows } from './rise';
import { hangoutRows } from './hangouts';
import { jobOf, laidUp } from '../sim/rough';
import { SELL } from '../sim/corners';
import { theirCorners, wareOf } from '../sim/pressure';

const signed = (n: number) => (n > 0 ? '+' : '') + n;
const mark = (g: Game, lot: number) => { g.waypoint = { ...lotPoint(g.city.lots[lotOf(lot)], 0), label: g.sim.directions(lot) }; };
/** Marks where goods change hands, round the back. */
const markYard = (g: Game, lot: number) => { const q = yardBy(g.city, lot); g.waypoint = { x: q.x, z: q.z, label: `Behind ${g.sim.directions(q.lot)}` }; };
/** Marks where the table is, or the building it is in. */
const markTalk = (g: Game) => { const t = g.sim.state.x.rivals.talk; if (t) g.waypoint = { x: t.x, z: t.z, label: `Sit-down ${venueName(g.sim, t)}` }; };
/** In a word, how a gang stands with the player. */
export function stance(sim: Sim, o: Outfit) {
  const h = sim.state.hostility[o.gang]; if (o.gone) return o.looted ? 'finished' : 'nobody left'; if (vassal(sim, o.gang)) return 'works for you'; if (o.war) return 'at war with you';
  return dealWith(sim, o.gang, 'pact') ? 'on your side' : dealWith(sim, o.gang, 'peace') ? 'at peace with you' : h > 60 ? 'out for you' : h > 35 ? 'on edge' : 'relaxed';
}
const against = (sim: Sim, t: { kind: Term['kind']; against: Gang | 0 }) => (t.against ? `${DEALS[t.kind].label} against the ${sim.factionName(t.against)}` : DEALS[t.kind].label);
/** Goods owed to a gang, with the time left. */
const owedText = (sim: Sim, g: Gang) => { const d = owedTo(sim, g)!, h = sim.now() < d.due ? d.due - sim.now() : d.by - sim.now(); return `${goodsText(d.goods)} behind ${sim.lotName(d.lot)} · ${sim.now() < d.due ? '' : 'late, '}${Math.max(1, Math.round(h))}h left`; };
const dealRows = (sim: Sim, o: Outfit): Row[] => o.treaties.filter(t => t.until > sim.now()).map(t => ({ p: `${against(sim, t)}, for ${daysLeft(sim, t)} more.` })).concat(duesWith(sim, o.gang).map(p => ({ p })));

/** Business anybody in a gang can do for you: goods in bulk, and cash to cool things off. */
export function tradeRows(g: Game, gang: Gang): Row[] {
  const { sim } = g, held = ITEM_KEYS.filter(k => ITEMS[k].illegal && ITEMS[k].price > 0 && sim.carrying(k)), o = outfitOf(sim, gang), cold = stranger(sim, gang);
  return [...(owedTo(sim, gang) ? [{ label: 'Hand over what you owe', main: canDeliver(sim, gang), note: goodsText(owedTo(sim, gang)!.goods), off: !canDeliver(sim, gang), run: () => deliver(sim, gang) }] : []),
    { label: 'Pay them to cool off', note: `${money(TRUCE)} · they stay angry less, but promise nothing`, off: sim.state.hostility[gang] < 1 || !!o.war, run: () => { const r = sim.sitDown(gang); if (r.ok) warm(sim, gang, CHAIN.truce); return r; } },
    ...(cold && held.length ? [{ p: 'They don\'t buy from strangers.' }] : []), ...(cold ? [] : held).map(k => ({ icon: k, label: `Sell ${sim.carrying(k)} ${ITEMS[k].name.toLowerCase()} in bulk`, note: `${money(ITEMS[k].price * 0.65)} each`, run: () => { const r = sim.wholesale(gang, k); if (r.ok) warm(sim, gang, CHAIN.sold); return r; } }))];
}
/** Says yes to a boss who wants to meet. */
export const answer = (g: Game, gang: Gang): Action => {
  const o = outfitOf(g.sim, gang), boss = bossOf(o), t = tieOf(g.sim, gang), left = Math.ceil((o.wants?.until ?? t.at) - g.sim.now());
  return { label: `Agree to meet ${boss ? g.sim.name(person(g.sim, boss)) : 'the boss'}`, main: true, note: `${o.wants ? against(g.sim, o.wants) : 'Somewhere neutral'} · they wait ${left} more ${left === 1 ? 'hour' : 'hours'} for an answer`, off: !!g.sim.state.x.rivals.talk, run: () => { const r = accept(g.sim, gang); if (r.ok) markTalk(g); return r; } };
};
/** A gang asking for the player through one of their own people, and what can be done before saying yes. */
function feelerRows(g: Game, gang: Gang): Row[] {
  const { sim } = g, f = feelerOf(sim, gang); if (!f) return [];
  const p = sim.state.people[f.by], boss = bossOf(outfitOf(sim, gang)), left = Math.max(1, Math.ceil(f.until - sim.now()));
  return [{ p: `${p.first} says ${boss ? sim.name(person(sim, boss)) : 'their boss'} wants to talk. They wait ${left} more ${left === 1 ? 'hour' : 'hours'}.` }, ...(f.known ? [{ p: `"${found(sim, f)}"` }] : []),
    ...(f.known ? [] : [{ label: `Have ${p.first} find out more`, note: f.asking ? `Back in ${Math.max(1, Math.ceil(f.asking - sim.now()))}h` : `${OUTREACH.ask} hours · what they want, and whether it is safe`, off: !!f.asking || !canHear(sim, p), run: () => lookInto(sim, gang) }]),
    { label: `Send ${money(OUTREACH.gift)} ahead`, note: f.gift ? 'Sent' : 'They come to the table less angry', off: f.gift || sim.state.dirty < OUTREACH.gift, run: () => sendAhead(sim, gang) },
    { label: `Bring ${p.first} along`, on: f.backup, note: 'Somebody at your shoulder, in case', run: () => takeAlong(sim, gang) },
    { label: 'Set the meeting', main: true, off: !!sim.state.x.rivals.talk, note: `Somewhere neutral, in 2 hours`, run: () => { const r = agree(sim, gang); if (r.ok) markTalk(g); return r; } },
    { label: 'Turn them down', note: 'They will not like it', run: () => turnDown(sim, gang) }];
}
/** The way to the boss, as far as whoever the player is talking to can help. */
function wayUp(g: Game, gang: Gang, p?: Person): Row[] {
  const { sim } = g, r = sim.state.x.rivals, t = r.talk, tie = tieOf(sim, gang), step = p ? awaited(sim, gang, p.id) : null;
  if (t?.gang === gang) return [{ p: `Sit-down ${venueName(sim, t)}, ${clock(t.at)} to ${clock(t.until)}. ${wayIn(t)}` }];
  if (calling(sim, gang)) return [answer(g, gang)];
  if (step === 'lieutenant') { const f = fee(sim, gang); return [{ p: '"I hear you want to talk to the boss. My time isn\'t free."' }, { label: `Hand over ${money(f.cash)}`, main: true, off: sim.state.dirty < f.cash, note: 'They pass it on', run: () => payUp(sim, gang) }, ...f.goods.map(q => ({ icon: q.item, label: `${q.n} ${ITEMS[q.item].name.toLowerCase()} instead`, note: `You have ${sim.carrying(q.item)}. They are short of it`, off: sim.carrying(q.item) < q.n, run: () => payUp(sim, gang, q.item) }))]; }
  if (step === 'right') return [{ p: '"You waste the boss\'s time, it costs you."' }, { label: `Leave ${money(CHAIN.deposit)} with ${p!.first}`, main: true, off: sim.state.dirty < CHAIN.deposit, note: 'You get it back at the table, if you turn up', run: () => deposit(sim, gang) }];
  if (tie.step !== 'none') return [{ p: `${progress(sim, gang).text}.` }];
  const why = blocked(sim, gang); return [{ label: 'Tell the boss I want to talk', note: why ?? (bossOf(outfitOf(sim, gang))?.who === tie.boss ? 'The boss knows you, and answers within the day' : 'It goes up through their people first'), off: !!why, run: () => sendWord(sim, gang) }];
}
/** Getting to be a face one of them knows. */
function warmUp(g: Game, gang: Gang, p: Person): Row[] {
  const { sim } = g, day = sim.state.day; return [{ label: 'Pass the time', note: p.chatDay === day ? 'You talked today' : 'They get used to you', off: p.chatDay === day, run: () => passTime(sim, gang, p) },
    { label: 'Buy them a drink', note: p.leanDay === day ? 'They had one today' : `${money(CHAIN.round)} · goes down better than talk`, off: p.leanDay === day || sim.state.dirty < CHAIN.round, run: () => drinks(sim, gang, p) }];
}
/** Rows for a gang's shopkeepers and lookouts. */
export const gangRows = (g: Game, gang: Gang, p?: Person): Row[] => (outfitOf(g.sim, gang).gone ? [{ p: 'Nobody is left to answer for them.' }] : [...wayUp(g, gang, p), ...turfRows(g, gang), ...tradeRows(g, gang)]);

/** At the table with a boss: what the player wants on one side, and what they give for it on the other. */
function tableView(g: Game, o: Outfit): View {
  const { sim } = g, r = sim.state.x.rivals, boss = bossOf(o); if (!boss) return { title: 'Nobody', rows: [{ p: 'The table is empty.' }] };
  const G = o.gang, t = tableOf(sim, G), { offer } = t, { give, take } = offer, p = person(sim, boss), T = TEMPERS[o.temper], cash = sim.state.dirty, w = weigh(sim, G, offer), why = snag(sim, G, offer), more = Math.round((lean(sim, G) - 1) * 100), wants = shortOf(sim, G), shop = theirShop(sim, G);
  const flip = <X,>(l: X[], x: X) => { const i = l.indexOf(x); if (i < 0) l.push(x); else l.splice(i, 1); }, on = (q: Term) => offer.deals.findIndex(d => d.kind === q.kind && d.against === q.against);
  const deal = (q: Term): Action => ({ label: against(sim, q), tone: q.against ? sideTone(q.against) : undefined, on: on(q) >= 0, note: q.no ?? `${RIVALS.days} days · ${q.price > 0 ? `worth ${money(q.price)} to them` : q.price < 0 ? `they would pay about ${money(-q.price)}` : 'they ask nothing for it'}`, off: !!q.no, run: () => {
    const i = on(q); if (i >= 0) { offer.deals.splice(i, 1); return; }
    // A war together includes peace, and there is only one enemy at a time.
    if (q.kind === 'pact') offer.deals = offer.deals.filter(d => d.kind === 'turf'); if (q.kind === 'peace') offer.deals = offer.deals.filter(d => d.kind !== 'pact'); offer.deals.push({ kind: q.kind, against: q.against });
  } });
  const step = (s: Stake, k: 'cash' | 'cut', list: number[], most: number): Row => ({ row: list.map(n => ({ label: n > 0 ? `+${money(n)}` : `No ${k === 'cash' ? 'cash' : 'cut'}`, off: n > 0 ? s[k] + n > most : !s[k], run: () => { s[k] = n > 0 ? s[k] + n : 0; } })) });
  const some = (n: number, all: number) => (n >= all ? 0 : n ? all : Math.max(1, Math.ceil(all / 2)));
  const goods = (s: Stake, k: Item, all: number, note: string): Action => ({ icon: k, label: `${s.goods[k] ? `${s.goods[k]} of ` : ''}${all} ${ITEMS[k].name.toLowerCase()}`, on: !!s.goods[k], note, run: () => { s.goods[k] = some(s.goods[k] ?? 0, all); } });
  const all = terms(sim, G), top = Math.max(w.need, w.worth, 1), ready = !why && enough(w);
  return { title: sim.name(p), tone: sideTone(G), sub: `Runs the ${sim.factionName(G)} · ${stance(sim, o)} · You have ${money(cash)} cash`, rows: [
    { p: `"${t.said}"` },
    { tip: bossTableQuote(activePrinciple(sim, G), o.temper) },
    ...(proud(sim, G) ? [] : [{ label: 'Tell them they work for you now', main: true, note: 'Their shops and people stay, and you get a share every day', run: () => takeOver(sim, G) }]),
    { p: `${opinionWord(opinion(sim, G).total)}. ${opinion(sim, G).reasons.slice(0, 3).map(q => `${q.why} ${signed(q.n)}`).join(' · ')}` },
    { h: 'On the table', tone: ready ? 'cash' : 'goal', n: verdict(w) },
    { pairs: [['You get', [...offer.deals.map(d => against(sim, d).toLowerCase()), ...(inWords(sim, take) === 'nothing' ? [] : [inWords(sim, take)])].join(', ') || 'nothing'], ['You give', inWords(sim, give)]] },
    ...(w.need > 0 ? [{ meters: [{ label: 'What it is worth to them', n: w.worth, of: top, value: `${money(w.worth)} of ${money(w.need)}`, tone: ready ? 'cash' as const : 'goal' as const }] }] : []),
    ...(why ? [{ p: why }] : w.wasted > 0 ? [{ p: 'They want more than cash. Only half of it can be paid that way.' }] : []),
    { label: 'Put it to them', main: true, note: why ? 'Not like this' : ready ? 'They will take it' : `They will say no. ${t.patience} ${t.patience === 1 ? 'chance' : 'chances'} left before they walk out`, off: !!why, run: () => { const a = propose(sim, G); if (a.ok) g.sfx('cash'); return a; } },
    { label: 'What would you want for that?', note: 'They fill in your side', run: () => askDemand(sim, G) }, { label: 'Clear the table', run: () => { t.offer = blank(); } },
    ...introRows(g, p, true),
    { tip: `${T.label}: ${T.note[0].toLowerCase()}${T.note.slice(1)}. Your word is ${wordName(r.word)}, ${Math.round(r.word)} of 100. ${more > 2 ? `As things stand they want ${more}% more than their things are worth.` : more < -2 ? `They think well enough of you to let things go for ${-more}% less.` : 'They want an even trade.'} Offer more than that and they will be less angry. Breaking a deal costs ${RIVALS.broke} of your word.` },
    { h: 'You want', tone: 'you' }, ...all.filter(q => !q.against).map(deal), ...all.filter(q => q.against && knownGang(sim, q.against)).map(deal),
    ...crates(sim, G).map(c => goods(take, c.item, c.n, `Collect it behind ${sim.lotName(handover(sim, G))} · worth ${money(c.n * ITEMS[c.item].price * BARTER.theirs)}`)),
    ...(shop ? [{ label: sim.lotName(shop.lot), on: take.shops.includes(shop.lot), note: `Their shop, as your front · worth ${money(shopWorth(sim, shop, false))}`, run: () => flip(take.shops, shop.lot) }] : []),
    ...theirTips(sim, G).filter(q => knownGang(sim, q)).map(q => ({ label: `Where the ${sim.factionName(q)} sleep`, tone: sideTone(q), on: take.tips.includes(q), note: `Worth ${money(BARTER.news)}`, run: () => flip(take.tips, q) })),
    step(take, 'cash', [0, 250, 1000], sim.state.gangCash[G]),
    { h: 'You offer', tone: 'cash' }, { p: `They are short of ${wants.map(k => ITEMS[k].name.toLowerCase()).join(', ')}.` }, step(give, 'cash', [0, 100, 500, 1000], cash),
    { p: `A cut of your takings, every day for ${BARTER.days} days${give.cut ? `: ${money(give.cut)}, worth ${money(cutWorth(give.cut))} to them` : ''}.` }, step(give, 'cut', [0, 10, 50, 100], 1000),
    ...(waits(sim) && !owedTo(sim, G) ? [{ tip: `Goods you offer are yours to bring behind ${sim.lotName(handover(sim, G))} within ${BARTER.deliver / 24} days. You can promise what you don't have yet.` }] : []),
    ...(owedTo(sim, G) ? [{ p: `You still owe them ${owedText(sim, G)}.` }] : promisable(sim, G).map(k => goods(give, k, most(sim, G, k), `You have ${sim.carrying(k)} · ${money(goodWorth(sim, G, k))} each to them${wants.includes(k) ? ', because they are short of it' : ''}`))),
    ...yourTips(sim, G).map(q => ({ label: `Where the ${sim.factionName(q)} sleep`, tone: sideTone(q), on: give.tips.includes(q), note: `Worth ${money(tipWorth(sim, G, q))} to them. It may get out`, run: () => flip(give.tips, q) })),
    ...yourShops(sim).slice(0, 4).map(b => ({ label: sim.lotName(b.lot), on: give.shops.includes(b.lot), note: `Your front · worth ${money(shopWorth(sim, b, true))} to them`, run: () => flip(give.shops, b.lot) })),
    { h: 'What each deal means' }, ...Object.values(DEALS).map(d => ({ p: `${d.label}: ${d.note[0].toLowerCase()}${d.note.slice(1)}.` }))] };
}
function crewView(g: Game, c: CornerCrew): View {
  const own = riseOf(g.sim, c); if (own && !answers(own)) return coldView(g, c, own);
  const { sim } = g, p = sim.state.people[c.boss], r = sim.state.x.rivals, name = own?.name || c.hustle || sim.city.corners[c.corner].name, unknown = r.outfits.filter(o => !o.found && !o.gone && o.lair >= 0 && knownGang(sim, o.gang)), fists = c.taste === 'fists';
  const exileGang = GANGS.find(q => gangOpsOf(sim, q).exiled?.who === c.boss);
  const exInfo = exileGang ? gangOpsOf(sim, exileGang).exiled! : null;
  const exFile = exileGang ? fileOf(sim, c.boss) : undefined;
  const exPrinciple = exFile ? principleOf(sim, exFile) : 'oldschool';
  const exileRows: Row[] = exileGang && exInfo ? [
    { h: `Exiled ${exInfo.role} of the ${sim.factionName(exileGang)}`, tone: 'goal' },
    { p: exilePitch(exInfo.role, exPrinciple) },
    { label: `Back ${p.first}'s comeback ($1,200)`, main: true, note: 'Restores them as Boss, reverts their code, and wins their loyalty', off: sim.state.dirty < 1200, run: () => backExile(sim, exileGang) },
    { label: `Sell ${p.first} out to the ${sim.factionName(exileGang)} (+$800)`, note: 'Eliminates them and wins goodwill with the current boss', run: () => sellOutExile(sim, exileGang) },
  ] : [];
  const patronRows: Row[] = c.patron && !outfitOf(sim, c.patron).gone ? [
    { h: `Satellite of the ${sim.factionName(c.patron)}`, tone: sideTone(c.patron) },
    { p: `This crew pays tribute to the ${sim.factionName(c.patron)} and holds the corner for them.` },
    { label: `Poach them from the ${sim.factionName(c.patron)} ($450)`, main: true, note: 'Needs 10 trust · breaks their gang tie and frees the crew', off: p.rel < 10 || sim.state.dirty < 450, run: () => poachPatronCrew(sim, c) },
  ] : [];
  const rows: Row[] = [...exileRows, ...patronRows, { p: c.hustle ? 'Lives on a screen. Would rather talk about the job than themselves.' : fists ? 'Likes a fight, and will have one for you if the money is right.' : 'Likes money more than trouble, and might work for the right person.' }, { h: 'Talk' }, { label: 'Pass the time', note: 'Trust +2', off: p.chatDay === sim.state.day, run: () => sim.chat(p) }, { label: 'Slip them $50', note: 'Trust +5', run: () => sim.gift(p) },
    ...(c.hustle ? [] : [{ h: 'This corner', tone: 'goal' as const }, c.paid ? { p: 'You have their blessing to sell here. Taking a shop over still means dealing with them first.' } : { label: 'Let me sell on your corner', main: true, note: `${money(RIVALS.permit)}, once`, run: () => permit(sim, c) }, c.calm ? { p: 'They leave the shopkeepers alone.' } : { label: 'Leave the shops here alone', note: `${money(RIVALS.calm)} · trust +6 with every shopkeeper on the corner`, run: () => calmDown(sim, c) }]),
    ...(unknown.length || GANGS.some(q => knownGang(sim, q) && !outfitOf(sim, q).gone && !allKnown(sim, q)) ? [{ h: 'What they know', tone: 'cash' as const }] : []), ...unknown.map(o => ({ label: `Where do the ${sim.factionName(o.gang)} sleep?`, tone: sideTone(o.gang), note: money(RIVALS.tip), run: () => { const q = buyTip(sim, c, o.gang); if (q.ok) mark(g, o.lair); return q; } })), ...GANGS.filter(q => knownGang(sim, q) && !outfitOf(sim, q).gone && !allKnown(sim, q)).map(q => ({ label: `Who runs with the ${sim.factionName(q)}?`, tone: sideTone(q), note: `${money(NEMESIS.names)} · names and habits for your board`, run: () => buyNames(sim, c, q) }))];
  rows.splice(4, 0, ...helpRows(g, c)); rows.push(...workRows(g, c));
  // A crew with a name of its own has other plans.
  if (!own?.stage) rows.push({ h: 'Their future', tone: 'you', n: `owes you ${p.favors}` }, ...(fists ? [] : [{ label: 'Come work for me', note: `10 trust, a favor and ${money(joinPrice(sim, c))}${c.hustle ? '' : '. Frees the corner'}`, run: () => { const q = hireCrew(sim, c); if (q.ok) { for (const a of g.crowd.list) if (a.kept === `crew${c.corner}` || a.kept === `hang${c.corner}`) a.kept = 'gone'; g.crowd.list = g.crowd.list.filter(a => a.kept !== 'gone'); } return q; } }]), { label: 'Ever thought about opening a gym?', note: `A favor and ${money(RIVALS.leave)}. They leave town${c.hustle ? '' : ' and the corner is free'}`, run: () => sendOff(sim, c) });
  return { title: sim.name(p), tone: own ? crewTone(own) : 'plain', sub: `${own?.stage ? 'Runs the' : c.hustle ? 'Hustle crew' : 'Runs'} ${name} · ${sim.trustWord(p.rel)} (${signed(p.rel)}) · You have ${money(sim.state.dirty)} cash`, rows };
}
/** Talking to anybody who hangs around for a gang or a crew. */
export function rivalView(g: Game, a: Actor): View {
  const { sim } = g;
  if (!a.gang && a.kept === 'talk') return crewTable(g);
  if (!a.gang) { const c = (a.person && crewBy(sim, a.person.id)) ?? sim.state.x.rivals.crews.find(q => a.kept === `crew${q.corner}` || a.kept === `hang${q.corner}`); return c?.state === 'here' && a.person ? (a.person.met = true, crewView(g, c)) : { title: 'One of the crew', rows: [{ p: c?.state === 'here' ? `"Talk to ${sim.state.people[c.boss].first}."` : 'They keep walking.' }] }; }
  const o = outfitOf(sim, a.gang), f = a.person ? fileOf(sim, a.person.id) : undefined, cold = stranger(sim, a.gang);
  // Strangers don't get a name.
  if (!cold || a.role === 'boss') { if (a.person) a.person.met = true; if (f) learn(sim, f, 'name'); }
  if (a.role === 'boss' && a.kept === 'talk') { const t = sim.state.x.rivals.talk; if (t?.gang === a.gang) { t.met = true; greeted(sim, a.gang); return tableView(g, o); } return { title: a.person ? sim.name(a.person) : 'The boss', tone: sideTone(a.gang), rows: [{ p: sim.state.x.barter.closed?.deal ? '"Then it\'s done. There is nothing else to talk about."' : '"We\'re done here. Watch yourself on the way home."' }] }; }
  const named = !!a.person && a.role !== 'boss' && !o.gone, G = a.gang, face = tieOf(sim, G).face, name = a.person && f && known(sim, f, 'name') ? sim.name(a.person) : a.person ? `One of the ${sim.factionName(G)}` : 'Lookout';
  return { title: name, tone: sideTone(G), sub: `${sim.factionName(G)} · ${stance(sim, o)} · You are ${faceWord(face)}`, rows: [
    ...(a.role === 'boss' ? [{ p: '"Not here. If you want something from me, we do it properly."' }] : cold ? [{ p: named ? '"Do I know you?" They look you over, and keep a hand in their pocket.' : '"Nothing for you here. Keep walking."' }, { tip: 'Nobody here trusts a stranger. Hang around their shops and they run out of patience fast. Talk to them, buy a drink, or have somebody who lives nearby and owes you put in a word.' }] : []),
    ...(named ? warmUp(g, G, a.person!) : []), ...gangRows(g, G, a.person ?? undefined),
    ...(f && named && !cold ? [
      { label: 'What would it take to talk about the others?', note: `${money(sellPrice(f))}, if they are the kind who can be bought`, run: () => buyOut(sim, f) },
      ...(f.snitch === 'player' ? [{ chips: [{ text: 'Your informant', tone: 'cash' as const }] }] : (f.weak === 'greedy' || f.weak === 'coward' || gangFriction(sim, G) >= 40) ? [{ label: `Flip as informant (${money(flipPrice(f))})`, note: 'Uncovers lair, codes, rackets, and feeds live intel', off: sim.state.dirty < flipPrice(f), run: () => flipSnitch(sim, f, gangFriction(sim, G)) }] : []),
    ] : []), ...(dealRows(sim, o).length ? [{ h: 'Agreed', tone: 'you' as const }, ...dealRows(sim, o)] : [])] };
}

/** Somebody who lives near a gang and owes the player knows where it sleeps. */
function whispers(g: Game, p: Person): Row[] {
  const { sim } = g, corner = sim.city.lots[lotOf(p.lot)].corner; if (p.favors < 1 || p.job === 'gang') return [];
  const talk = heardOf(sim, p.lot).map(q => ({ label: `Who runs with the ${sim.factionName(q)}?`, tone: sideTone(q), note: 'Costs a favor. What they know goes on your board', run: () => askAbout(sim, p, q) }));
  const word = GANGS.filter(q => knownGang(sim, q) && !outfitOf(sim, q).gone && borders(sim, corner, q) && tieOf(sim, q).face < CHAIN.trusted).map(q => ({ label: `Put in a word for me with the ${sim.factionName(q)}`, tone: sideTone(q), note: `Costs a favor. You are ${faceWord(tieOf(sim, q).face)} to them`, run: () => vouch(sim, p, q) }));
  return [...talk, ...word, ...sim.state.x.rivals.outfits.filter(o => !o.found && !o.gone && o.lair >= 0 && borders(sim, corner, o.gang)).map(o => ({ label: `Where do the ${sim.factionName(o.gang)} sleep?`, tone: sideTone(o.gang), note: 'Costs a favor. Marks their safehouse', run: () => { const r = askLair(sim, p, o.gang); if (r.ok) mark(g, o.lair); return r; } }))];
}
/** Which of the city rankings is showing. */
let board: Board = 'money';
/** How the player compares with every gang they know of. */
export function rankRows(sim: Sim): Row[] {
  const list = ranking(sim, board), top = Math.max(1, list[0].n), at = placeOf(sim, board), show = (n: number, side: number) => (board === 'money' || board === 'sales' ? `${side ? 'about ' : ''}${money(n)}` : `${n}`);
  if (list.length < 2) return [];
  return [{ h: 'City rankings', tone: 'goal', n: `${nth(at)} of ${list.length}` }, { seg: (Object.keys(BOARDS) as Board[]).map(b => ({ label: BOARDS[b].label, on: b === board, run: () => { board = b; } })) },
    { meters: list.map((p, i) => ({ label: `${i + 1}. ${p.side ? sim.factionName(p.side) : 'You'}`, n: p.n, of: top, value: show(p.n, p.side), tone: sideTone(p.side) })) },
    { p: `${BOARDS[board].note}.${at > 1 ? ` The ${sim.factionName(list[at - 2].side as Gang)} are next to beat.` : ''}` }, { tip: `What gangs have and sell is what the street says.${hidden(sim) ? ' Others may be out there that you have not come across.' : ''}` }];
}
function page(g: Game): Row[] {
  const { sim } = g, r = sim.state.x.rivals, now = sim.now(), known = GANGS.filter(f => knownGang(sim, f));
  if (!known.length && !r.crews.some(c => c.state === 'here' && knownCrew(sim, c.corner))) return [...warRows(g), ...backedRows(g), ...hangoutRows(g), { chips: [{ text: 'No gangs run into yet' }] }, { tip: 'Walk the city, or fly a drone over it. A gang appears here once you have been on its turf or dealt with its people.' }];
  const rows: Row[] = [...warRows(g), ...backedRows(g), ...rankRows(sim), { h: 'Your word', tone: 'you', n: `${Math.round(r.word)} / 100` }, { meters: [{ label: wordName(r.word), n: r.word, of: 100, value: `${Math.round(r.word)}`, tone: 'you' }] }, { tip: 'Deals that run their course raise your word. Broken ones wreck it.' }, { tip: 'A corkboard in one of your places (Order, Room) shows everybody you know of in each gang.' }, { tip: 'To find a safehouse, ask somebody nearby who owes you, pay a corner crew, search one of their people, or watch from a drone.' }];
  if (r.talk) { const t = r.talk; rows.push({ label: `Sit-down with the ${sim.factionName(t.gang)}`, main: true, note: `${venueName(sim, t).replace('in', 'In')}, ${now >= t.at ? 'now' : `from ${clock(t.at)}`} until ${clock(t.until)}`, run: () => { markTalk(g); return `Marked on your map. ${wayIn(t)}`; } }); }
  for (const f of known) {
    const o = outfitOf(sim, f), boss = bossOf(o), p = boss && person(sim, boss), tone = sideTone(f), shops = shopsOf(sim, f).length; rows.push({ h: sim.factionName(f), tone, n: stance(sim, o) });
    if (o.gone) { rows.push({ p: o.looted ? 'Nobody is left, and their corners are open.' : `Nobody is left, but ${shops} shops still fly their colors. Empty the safehouse before somebody else takes the name.` }); if (!o.looted) rows.push(o.found ? { label: 'Their safehouse', note: sim.lotName(o.lair), run: () => { mark(g, o.lair); return 'Marked on your map.'; } } : { p: 'You don\'t know where they slept.' }); continue; }
    const temper = p!.met || o.war || o.treaties.length ? TEMPERS[o.temper] : null;
    const opsKnown = knowsGangOps(sim, f), ops = gangOpsOf(sim, f), fric = gangFriction(sim, f), bp = PRINCIPLES[activePrinciple(sim, f)];
    const acting = ops.actingBoss != null ? sim.state.people[ops.actingBoss] : null;
    const ex = ops.exiled, exPerson = ex ? sim.state.people[ex.who] : null;
    rows.push({ chips: [{ text: acting ? `Acting boss: ${sim.name(acting)}` : `Boss: ${sim.name(p!)}` }, ...(temper ? [{ text: temper.label, tone }] : []), ...(opsKnown ? [{ text: `Code: ${bp.label}`, tone }, ...(fric >= 40 ? [{ text: frictionLabel(fric), tone: (fric >= 70 ? 'bad' : 'goal') as 'bad' | 'goal' }] : [])] : []), { text: `${sim.state.x.nemesis.files.filter(q => q.gang === f && !q.dead && onBoard(sim, q)).length} of them known` }, { text: `${shops} shops` }, { text: `${sim.corners(f)} corners` }, ...(o.war ? [{ text: o.score >= 45 ? 'They want out' : o.score > 10 ? 'War going your way' : 'War going nowhere', tone: 'bad' as const }] : [])] },
      { meters: [{ label: 'Anger', n: sim.state.hostility[f], of: 100, value: `${Math.round(sim.state.hostility[f])}`, tone: sim.state.hostility[f] > 60 ? 'bad' : sim.state.hostility[f] > 35 ? 'goal' : 'cash' }] });
    if (opsKnown) rows.push({ p: `Rackets: ${ops.rackets.map(q => RACKETS[q].label).join(', ')} · ${opsStatusText(ops)} · ${postureText(ops)}${armsStarved(sim, f) ? ' · Arms starved' : ''}.` });
    if (ops.armsRun?.known) {
      const run = ops.armsRun;
      rows.push(
        { p: `Incoming arms shipment: ${armsRunLabel(sim, run)}.${run.trapped ? ' Police are watching the drop.' : ''}` },
        ...(!run.trapped ? [
          { label: 'Hijack arms shipment ($250)', main: true, note: `Steal ${run.guns} handguns + heavy weapon and starve their raids`, off: sim.state.dirty < 250, run: () => hijackArmsRun(sim, f) },
          { label: 'Tip off the police (free)', note: 'Police seize the shipment & spike their Fed file', run: () => tipOffArmsRun(sim, f) },
        ] : []),
      );
    }
    if (ops.heist?.known) {
      const h = ops.heist;
      rows.push(
        { p: `Planned heist: ${heistLabel(sim, h)}.${h.trapped ? ' Police trap is set.' : h.partnered ? ' Partnered 50/50.' : ''}` },
        ...(!h.trapped && !h.partnered ? [
          { label: 'Tip off the police (free)', note: 'Gang walks into a sting on heist day', run: () => tipOffPolice(sim, f) },
          { label: 'Ambush & steal the score ($300)', main: true, note: `Pocket ~${money(Math.round(h.take * 0.65))}`, off: sim.state.dirty < 300, run: () => interceptHeist(sim, f) },
          { label: 'Offer to partner (50/50 split)', note: 'Split the take and cool hostility', off: !!o.war || sim.state.hostility[f] >= 55, run: () => partnerHeist(sim, f) },
        ] : []),
      );
    }
    if (ex && exPerson) {
      rows.push(
        { p: `Exiled ${ex.role} ${sim.name(exPerson)} was forced out${ex.corner >= 0 ? ` and runs a splinter crew on ${sim.city.corners[ex.corner].name}` : ''}.` },
        { label: `Back ${exPerson.first}'s comeback ($1,200)`, main: true, note: 'Restores them as Boss and wins their loyalty', off: sim.state.dirty < 1200, run: () => backExile(sim, f) },
        { label: `Sell out ${exPerson.first} to current boss (+$800)`, note: 'Wins goodwill with the current boss', run: () => sellOutExile(sim, f) },
      );
    }
    if (temper) rows.push({ tip: `${temper.label}: ${temper.note[0].toLowerCase()}${temper.note.slice(1)}.` });
    const pitches = theirCorners(sim, f).length; if (pitches) rows.push({ p: `Sells ${SELL[wareOf(sim, f)].name.toLowerCase()} on ${pitches} ${pitches === 1 ? 'corner' : 'corners'}, which ${pitches === 1 ? 'turns' : 'turn'} ${SELL[wareOf(sim, f)].mood}.` });
    const foes = GANGS.filter(q => q !== f && !outfitOf(sim, q).gone && fighting(sim, f, q)); if (foes.length) rows.push({ p: `Fighting ${foes.map(q => (knownGang(sim, q) ? low(sim, q) : 'a gang you have not met')).join(' and ')}.` });
    rows.push(...bossRows(g, f), ...dealRows(sim, o), ...feelerRows(g, f));
    if (owedTo(sim, f)) rows.push({ label: 'Goods you owe them', main: true, note: owedText(sim, f), run: () => { markYard(g, owedTo(sim, f)!.lot); return 'Marked on your map.'; } });
    for (const d of r.drops.filter(q => q.gang === f)) rows.push({ label: `Collect ${d.n} ${ITEMS[d.item].name.toLowerCase()}`, note: `Behind ${sim.lotName(d.lot)} in ${Math.max(1, Math.ceil(d.at - now))}h`, run: () => { markYard(g, d.lot); return 'Marked on your map.'; } });
    // How well they know the player, and how far word to the boss has come.
    const face = tieOf(sim, f).face, way = progress(sim, f); rows.push({ meters: [{ label: 'How they see you', n: face, of: 100, value: faceWord(face), tone: face < CHAIN.known ? 'goal' : 'you' }] });
    if (r.talk?.gang !== f) rows.push(calling(sim, f) ? answer(g, f) : way.place >= 0 ? { label: 'Your way to the boss', main: true, note: way.text, run: () => { mark(g, way.place); return 'Marked on your map.'; } } : { p: `${way.text}.` });
    rows.push(o.found ? { label: 'Their safehouse', tone, note: `${sim.lotName(o.lair)} · fewest people by day`, run: () => { mark(g, o.lair); return 'Marked on your map.'; } } : { chips: [{ text: 'Safehouse unknown' }] });
  }
  const crews = r.crews.filter(c => !c.hustle && c.state === 'here' && knownCrew(sim, c.corner)); if (crews.length) rows.push({ h: 'Corner crews', n: crews.length }, { tiles: crews.map(c => ({ label: sim.name(sim.state.people[c.boss]), tone: riseOf(sim, c) ? crewTone(riseOf(sim, c)!) : c.patron ? sideTone(c.patron) : undefined, note: riseOf(sim, c)?.name || sim.city.corners[c.corner].name, chips: riseOf(sim, c) ? crewChips(sim, c, riseOf(sim, c)!) : [{ text: c.taste === 'fists' ? 'Fights' : 'Money' }, ...(c.patron ? [{ text: `${sim.factionName(c.patron)} satellite`, tone: sideTone(c.patron) }] : []), ...(c.paid ? [{ text: 'Can sell', tone: 'cash' as const }] : []), ...(jobOf(sim, c) ? [{ text: 'On a job', tone: 'goal' as const }] : laidUp(sim, c) ? [{ text: 'Off the street', tone: 'bad' as const }] : [])], detail: `${c.taste === 'fists' ? 'Likes a fight' : 'Likes money'}. Mark their corner on your map.`, run: () => { mark(g, c.lot); return 'Marked on your map.'; } })) });
  if (r.crews.some(c => !c.hustle && c.state === 'here' && !knownCrew(sim, c.corner))) rows.push(...(crews.length ? [] : [{ h: 'Corner crews' }]), { tip: 'Small crews stand on corners around town. Ask somebody who trusts you who does odd jobs, or walk into them.' }, { p: crews.length ? 'There are more out there.' : 'You don\'t know any yet. Somebody who trusts you might.' });
  rows.push(...hangoutRows(g));
  return rows;
}

export const rivalsScreen: Screen = {
  tab: { name: 'Rivals', tone: 'bad', rows: page },
  talk: (g, p) => whispers(g, p),
  crew: (g, p) => g.sim.state.x.outreach.feelers.filter(f => f.by === p.id).flatMap(f => [{ h: g.sim.factionName(f.gang), tone: sideTone(f.gang) }, ...feelerRows(g, f.gang)]),
  shop(g, b, p) {
    const { sim } = g, rows: Row[] = whispers(g, p); if (b.faction === 0 || b.lot > 999) return rows;
    const c = crewAt(sim, sim.lot(b).corner), broken = wouldBreak(sim, b);
    if (c) rows.unshift({ h: 'The corner', tone: 'goal' }, { p: `${sim.name(sim.state.people[c.boss])} and ${riseOf(sim, c) ? called(sim, c) : crewName(sim, c)} run this corner. ${c.paid ? 'You may sell here, but taking the shop means dealing with them.' : 'Pay them before you sell here.'}` });
    if (broken.length) rows.unshift({ h: 'Careful', tone: 'bad' }, { p: `Taking this shop breaks your deal with ${broken.map(f => `the ${sim.factionName(f)}`).join(' and ')}.` });
    return rows;
  },
  hud(g) {
    const { sim } = g, r = sim.state.x.rivals, t = r.talk, now = sim.now(), out: ReturnType<NonNullable<Screen['hud']>> = [];
    if (t && !t.met) out.push({ text: now >= t.at ? `Sit-down with the ${sim.factionName(t.gang)}, ends in ${Math.ceil(t.until - now)}h` : `Sit-down with the ${sim.factionName(t.gang)} in ${Math.ceil(t.at - now)}h`, tone: sideTone(t.gang) });
    for (const d of sim.state.x.barter.owed) out.push({ text: `You owe the ${sim.factionName(d.gang)} ${owedText(sim, d.gang)}`, tone: now < d.due ? sideTone(d.gang) : 'bad' });
    for (const f of sim.state.x.outreach.feelers) out.push({ text: `${sim.state.people[f.by].first} has word from the ${sim.factionName(f.gang)}`, tone: sideTone(f.gang) });
    const mark = fileOf(sim, sim.state.x.nemesis.mark); if (mark) out.push({ text: `After ${boardName(sim, mark) === 'Name unknown' ? `somebody in the ${sim.factionName(mark.gang)}` : fullName(sim, mark)}`, tone: sideTone(mark.gang) });
    for (const o of r.outfits) if (o.war) out.push({ text: `At war with the ${sim.factionName(o.gang)}`, tone: 'bad' });
    return out;
  },
};
