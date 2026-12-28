/** Talking to the three information brokers, asking contacts for a referral, and the Brokers section on the City phone page. */
import { brokerTierOf } from '../game/brokers';
import type { Game } from '../game/game';
import { BROKER_CONF, HACKER_CONF, askBrokerReferral, brokerName, brokerOf, brokerPlace, brokerReady, brokerWhere, buyAtmBypass, buyBankScan, buyBossSecret, buyCartelBrief, buyCityHeat, buyCrewStash, buyCyberShield, buyDetectiveDossier, buyDigitalScrub, buyDistrictHeat, buyFedLeak, buyForeclosure, buyGangWord, buyPoliticalDirt, buyPrecinctFile, buyRivalRacks, buyScannerFeed, buyStoragePeek, hackerOf, hackerReady, of as brokersOf, payBuyIn, payHackerBuyIn, vouchTier2, vouchTier3, type Broker } from '../sim/brokers';
import { flash } from '../sim/flash';
import { money, type Person, type Result } from '../sim/sim';
import { lotOf, lotPoint } from '../world/city';
import type { Screen } from './features';
import type { Row, View } from './panel';

const go = (g: Game, lot: number, label: string) => {
  g.waypoint = { ...lotPoint(g.city.lots[lotOf(lot)], -1), label };
  return `${label} is marked on your map.`;
};
/** Runs a broker purchase and marks any returned location on the map. */
function runIntel(g: Game, fn: () => Result): Result {
  const before = brokersOf(g.sim).notes.length, r = fn();
  const top = brokersOf(g.sim).notes[0];
  if (r.ok && brokersOf(g.sim).notes.length > before && top?.lot !== undefined) {
    g.waypoint = { ...lotPoint(g.city.lots[lotOf(top.lot)], -1), label: g.sim.lotName(top.lot) };
  }
  return r;
}

function brokerView(g: Game, b: Broker): View {
  const { sim } = g, conf = BROKER_CONF[b.tier], rows: Row[] = [];
  if (b.tier === 1) b.known = true;
  if (!b.known) {
    return {
      title: brokerName(b), tone: 'net', sub: conf.label,
      rows: [{ p: b.tier === 2 ? '"I don\'t take walk-ins. Have somebody from the street vouch for you first."' : '"This table is private. You need an introduction from downtown."' }],
    };
  }
  b.met = true;
  const why = brokerReady(sim, b), here = g.corner().district;
  rows.push({ p: `${conf.label}. ${conf.venue}. One job per visit, ${conf.cooldown} days between meetings.` });

  if (b.tier === 3 && flash(sim) < BROKER_CONF[3].flashMin) {
    rows.push({ p: `"You're not dressed for this floor. Come back at Flash ${BROKER_CONF[3].flashMin}+ (you have ${flash(sim)})."` });
    return { title: brokerName(b), tone: 'goal', sub: `${conf.label} · Flash ${BROKER_CONF[3].flashMin}+`, rows };
  }

  if (!b.paid && (b.tier === 2 || b.tier === 3)) {
    const t = b.tier;
    rows.push(
      { h: t === 3 ? 'Buy-in' : 'Retainer', tone: t === 3 ? 'goal' : 'bank' },
      { p: t === 3 ? `A one-time ${money(conf.buyIn)} transfer from your bank account puts you on their list.` : `A one-time ${money(conf.buyIn)} cash retainer opens their books.` },
      { label: t === 3 ? `Pay ${money(conf.buyIn)} buy-in (bank)` : `Pay ${money(conf.buyIn)} retainer (cash)`, main: true, off: t === 3 ? sim.state.bank < conf.buyIn : sim.state.dirty < conf.buyIn, run: () => payBuyIn(sim, t) },
    );
    return { title: brokerName(b), tone: t === 3 ? 'goal' : 'net', sub: conf.label, rows };
  }

  if (why) rows.push({ p: why });
  const off = !!why;
  const item = (label: string, cost: number, note: string, fn: () => Result): Row => ({
    label: `${label} · ${money(cost)}`, note, off: off || sim.state.dirty < cost, run: () => runIntel(g, fn),
  });

  if (b.tier === 1) {
    const P = BROKER_CONF[1].prices, t2 = brokerOf(sim, 2);
    rows.push(
      { h: 'Street word', tone: 'you' },
      item('District police heat', P.heat, 'Reveals heat in an unknown district for 4 days', () => buyDistrictHeat(sim, here)),
      item('Corner crew stash', P.stash, 'Marks a rival corner crew\'s hidden stash to rob', () => buyCrewStash(sim)),
      item('Storage auction peek', P.storage, 'Names the best unit and any trouble in the next sale', () => buyStoragePeek(sim)),
      item('Rival gang word', P.gang, 'Reveals an unknown gang\'s footprint and cash', () => buyGangWord(sim)),
    );
    if (t2 && !t2.known) {
      rows.push({ h: 'Moving up', tone: 'goal' }, {
        label: 'Introduce me to the city broker', note: b.deals >= BROKER_CONF[1].vouchAt ? 'Opens the Tier 2 upstairs office broker' : `Requires ${BROKER_CONF[1].vouchAt} deals (${b.deals} done)`,
        off: off || b.deals < BROKER_CONF[1].vouchAt, run: () => runIntel(g, () => vouchTier2(sim)),
      });
    }
  } else if (b.tier === 2) {
    const P = BROKER_CONF[2].prices, t3 = brokerOf(sim, 3);
    rows.push(
      { h: 'City & police files', tone: 'net' },
      item('Rival supply & racks', P.racks, 'What a gang sells, their cash, and their hideout/racks on your map', () => buyRivalRacks(sim)),
      item('Distressed business / foreclosure', P.foreclosure, '25% buyout discount on a struggling shop for 3 days', () => buyForeclosure(sim, false)),
      item('Detective dossier', P.detective, 'Motive, stakeout target, and proof on a crooked detective', () => buyDetectiveDossier(sim)),
      item('Citywide heat sheet', P.cityHeat, 'Reveals police heat across all districts for 4 days', () => buyCityHeat(sim)),
      item('Precinct sergeant file', P.precinct, 'Name, temper, and station room of an unknown sergeant', () => buyPrecinctFile(sim)),
    );
    if (t3 && !t3.known) {
      rows.push({ h: 'Moving up', tone: 'goal' }, {
        label: 'Introduce me to the high-roller broker', note: b.deals >= BROKER_CONF[2].vouchAt ? `Opens Tier 3 (needs Flash ${BROKER_CONF[3].flashMin}+ and ${money(BROKER_CONF[3].buyIn)} bank)` : `Requires ${BROKER_CONF[2].vouchAt} deals (${b.deals} done)`,
        off: off || b.deals < BROKER_CONF[2].vouchAt, run: () => runIntel(g, () => vouchTier3(sim)),
      });
    }
  } else {
    const P = BROKER_CONF[3].prices;
    rows.push(
      { h: 'High-level intel', tone: 'goal' },
      item('Federal leak', P.feds, '5 days: exact case file, watched place, informant, & rival gangs targeted by Feds', () => buyFedLeak(sim)),
      item('Gang boss secret', P.secret, 'Uncovers a boss\'s secret to hold over them in war or sit-downs', () => buyBossSecret(sim)),
      item('Prime foreclosure lead', P.prime, '30% head-start buyout discount on a high-value property for 4 days', () => buyForeclosure(sim, true)),
      item('Political & election dirt', P.politics, 'Unlocks ward polling for 7 days & pinpoints a rival candidate\'s home', () => buyPoliticalDirt(sim)),
      item('Cartel & customs schedule', P.cartel, 'Cartel standing & halves police risk on your next smuggling run', () => buyCartelBrief(sim)),
    );
  }
  return { title: brokerName(b), tone: b.tier === 3 ? 'goal' : b.tier === 2 ? 'net' : 'you', sub: `${conf.label} · ${b.deals} ${b.deals === 1 ? 'deal' : 'deals'}`, rows };
}

/** Section for the phone's City page showing known brokers, availability, and recent intel notes. */
export function brokerRows(g: Game): Row[] {
  const { sim } = g, x = brokersOf(sim), known = x.list.filter(b => b.known);
  if (!known.length) return [];
  const rows: Row[] = [
    { h: 'Information brokers', tone: 'net', n: `${known.length} / 3` },
    {
      tiles: known.map(b => {
        const place = brokerPlace(sim, b), target = place >= 0 ? place : b.lot;
        const dead = b.deadUntil !== undefined && sim.state.day < b.deadUntil;
        const wait = dead ? `Gone (${b.deadUntil! - sim.state.day}d)` : sim.state.day < b.nextDay ? `Back in ${b.nextDay - sim.state.day}d` : !b.paid ? `Buy-in ${money(BROKER_CONF[b.tier].buyIn)}` : place >= 0 ? 'Available now' : 'Off hours';
        return { label: `${brokerName(b)} · Tier ${b.tier}`, note: `${wait} · ${brokerWhere(sim, b)}`, run: () => go(g, target, brokerName(b)) };
      }),
    },
  ];
  if (x.notes.length) {
    rows.push({ h: 'Recent intel', tone: 'you' }, ...x.notes.slice(0, 4).map(n => ({ p: `Day ${n.day} (${n.tier === 'cyber' ? 'WireChat' : `T${n.tier}`}): ${n.text}` })));
  }
  return rows;
}

/** Computer-only WireChat 98 IRC view for the 4th broker (Black-Hat Hacker, paid in crypto coins). */
export function hackerRows(g: Game): Row[] {
  const { sim } = g, h = hackerOf(sim), x = brokersOf(sim), coins = sim.state.online.coins, P = HACKER_CONF.prices;
  const rows: Row[] = [
    { h: `#wirechat — <${h.handle}>`, tone: 'net', n: `${coins.toFixed(2)} coins` },
    { p: `Black-hat broker. Computer only, paid strictly in crypto coin. One job every ${HACKER_CONF.cooldown} days.` },
  ];
  if (!h.paid) {
    rows.push(
      { p: `<${h.handle}> send ${HACKER_CONF.buyIn} coins to open a private channel. no cash, no names.` },
      { label: `Transfer ${HACKER_CONF.buyIn} coins (buy-in)`, main: true, off: coins < HACKER_CONF.buyIn, run: () => payHackerBuyIn(sim) },
    );
    return rows;
  }
  const why = hackerReady(sim), off = !!why;
  if (why) rows.push({ p: `<${h.handle}> ${why}` });
  if (x.atmBypass) rows.push({ p: 'Active: ATM network bypass armed for your next cash machine hit.' });
  if (x.cyberShield >= sim.state.day) rows.push({ p: `Active: Zero-day shield holding 0% hack risk until day ${x.cyberShield}.` });
  const job = (label: string, cost: number, note: string, fn: () => Result): Row => ({
    label: `${label} · ${cost} coins`, note, off: off || coins < cost, run: () => runIntel(g, fn),
  });
  rows.push(
    { h: 'Digital jobs', tone: 'cash' },
    job('ATM network bypass', P.atm, 'Next ATM robbery skips silent alarms & dye packs (no jammer)', () => buyAtmBypass(sim)),
    job('Zero-day cyber shield', P.shield, '0% hack risk on all your computers for 5 days', () => buyCyberShield(sim)),
    job('Police dispatch scanner', P.scanner, 'Citywide heat feed on your map for 4 days', () => buyScannerFeed(sim)),
    job('Bank ledger foreclosure scan', P.scan, '25% buyout discount on a defaulting business for 3 days', () => buyBankScan(sim)),
    job('Digital footprint scrub', P.scrub, '-15 heat where you run computers & -8 off federal file', () => buyDigitalScrub(sim)),
  );
  const cyberNotes = x.notes.filter(n => n.tier === 'cyber').slice(0, 3);
  if (cyberNotes.length) rows.push({ h: 'Channel log', tone: 'plain' }, ...cyberNotes.map(n => ({ p: `Day ${n.day}: ${n.text}` })));
  return rows;
}

function referralRow(g: Game, p: Person): Row[] {
  const { sim } = g, t1 = brokerOf(sim, 1);
  if (!t1 || t1.known || p.crew || p.job === 'gang' || p.job === 'gone' || p.rel < sim.trustFor('deal', p)) return [];
  const asked = brokersOf(sim).askedRef[p.id] === sim.state.day;
  return [{ label: 'Know anybody who sells information?', note: asked ? 'Asked today' : 'Word on a street broker', off: asked, run: () => askBrokerReferral(sim, p) }];
}

export const brokersScreen: Screen = {
  meet(g, a) {
    const tier = brokerTierOf(a); if (!tier) return null;
    const b = brokerOf(g.sim, tier); return b ? brokerView(g, b) : null;
  },
  talk: (g, p) => referralRow(g, p),
  shop: (g, b, p) => (b.faction <= 0 ? referralRow(g, p) : []),
};
