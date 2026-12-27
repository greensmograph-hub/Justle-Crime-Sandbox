import { words } from '../dialogue';
import type { Moment } from './banter';
import { recall, remember } from './said';

/**
 * What they say back to each button. A refusal is answered by why it was refused, and anything else by what was asked.
 * The first rule that fits wins, so the narrow ones go first. A feature adds its own by putting them ahead.
 */
export interface Answer { /** The button. */ to: RegExp; yes: string[]; no?: string[] }

/** Why not, said out loud. The reason itself is still written under it. */
export const REFUSALS: [RegExp, string[]][] = [
  [/already (caught|talked|passed|did|done|sold|bought|played|stood|treated)|already .* today/i, words('refused.already')],
  [/good for today|enough for today|had enough/i, words('refused.had-enough')],
  [/not enough cash|can.?t afford|you (only )?have \$|not enough (money|in the bank)|cash/i, words('refused.no-cash')],
  [/trust|not well enough|don.?t know you|stranger/i, words('refused.no-trust')],
  [/favor/i, words('refused.no-favor')],
  [/turns away|not speaking|won.?t talk/i, words('refused.not-talking')],
  [/shut|closed|opens at|after hours/i, words('refused.closed')],
  [/full|no room|no space|no more room/i, words('refused.no-room')],
  [/police|wanted|heat|hot/i, words('refused.heat')],
  [/sold out|none|out of stock|to spare/i, words('refused.sold-out')],
  [/carry|holding|hands full|in your hand|not carrying/i, words('refused.hands-full')],
  [/busy|on a job|working/i, words('refused.busy')],
];

export const ANSWERS: Answer[] = [
  // Arrangements on a gang's ground.
  { to: /^Pay them their end/i, yes: words('answer.pay-end.yes'), no: words('answer.pay-end.no') },
  { to: /work their corners/i, yes: words('answer.work-corners.yes'), no: words('answer.work-corners.no') },
  { to: /of what you make there/i, yes: words('answer.corner-cut.yes'), no: words('answer.corner-cut.no') },
  { to: /^Find out who talked/i, yes: words('answer.who-talked.yes'), no: words('answer.who-talked.no') },
  { to: /^Ask who looks after/i, yes: words('answer.who-protects.yes'), no: words('answer.who-protects.no') },
  { to: /^Pay them to keep quiet/i, yes: words('answer.keep-quiet.yes'), no: words('answer.keep-quiet.no') },
  { to: /^Lean on them/i, yes: words('answer.lean-witness.yes'), no: words('answer.lean-witness.no') },
  // The people who sell to you in back rooms.
  { to: /on credit$/i, yes: words('answer.credit.yes'), no: words('answer.credit.no') },
  { to: /^\d+ · \$/, yes: words('answer.bulk-order.yes'), no: words('answer.bulk-order.no') },
  { to: /^Do it$/i, yes: words('answer.do-it.yes') },
  { to: /^Pay \$/i, yes: words('answer.pay-debt.yes'), no: words('answer.pay-debt.no') },
  { to: /^Take a duffel bag/i, yes: words('answer.duffel.yes') },
  { to: /^Hand over \d+ dry weed/i, yes: words('answer.dry-weed.yes') },
  { to: /^Offer them some money/i, yes: words('answer.agents-money.yes'), no: words('answer.agents-money.no') },
  { to: /^Offer (them )?(some|Sparkle)/i, yes: words('answer.offer-product.yes'), no: words('answer.offer-product.no') },
  { to: /^Slip them|^Give .* \$|chest|for the war/i, yes: words('answer.gift.yes'), no: words('answer.gift.no') },
  { to: /coffee|a drink|Stand them a game/i, yes: words('answer.drink.yes'), no: words('answer.drink.no') },
  { to: /^Come work for me|^Sign .* on/i, yes: words('answer.hire.yes'), no: words('answer.hire.no') },
  { to: /^Let (them|.+) go|^Send them on their way/i, yes: words('answer.let-go.yes') },
  { to: /^Are you talking to/i, yes: words('answer.accuse.yes'), no: words('answer.accuse.no') },
  { to: /^Crate of|^Box of|^Buy supplies/i, yes: words('answer.supplies.yes'), no: words('answer.supplies.no') },
  { to: /^Sell (them|it|a |the gold|jewelry|\d)|^Sell .* in bulk|× \d+$/i, yes: words('answer.sell.yes'), no: words('answer.sell.no') },
  { to: /^Buy (it|the business)|^Buy it outright|^Buy · /i, yes: words('answer.buy-business.yes'), no: words('answer.buy-business.no') },
  { to: /^Make this place my front/i, yes: words('answer.front.yes'), no: words('answer.front.no') },
  { to: /^You work for me now|^Empty the (register|till)|^Smash the place/i, yes: words('answer.take-over.yes'), no: words('answer.take-over.no') },
  { to: /protection money/i, yes: words('answer.protection.yes'), no: words('answer.protection.no') },
  { to: /^Let them off paying|^Hand the front back/i, yes: words('answer.forgive-protection.yes') },
  { to: /^Lend /i, yes: words('answer.lend.yes') },
  { to: /^Ask for work|bigger|errand/i, yes: words('answer.work.yes'), no: words('answer.work.no') },
  { to: /^Hand over|^Collect |parcel|^Count out/i, yes: words('answer.deliver.yes'), no: words('answer.deliver.no') },
  { to: /envelope|Cover the/i, yes: words('answer.envelope.yes') },
  { to: /^Make a contribution|^Pay for today|benevolent|^Make a deal|^Pay for longer|^Pay the patrol/i, yes: words('answer.police-money.yes'), no: words('answer.police-money.no') },
  { to: /^Pay the bail/i, yes: words('answer.bail.yes'), no: words('answer.bail.no') },
  { to: /^Send a doctor/i, yes: words('answer.doctor.yes') },
  { to: /night off/i, yes: words('answer.night-off.yes') },
  { to: /^Pay .*more|^Pay \d+%/i, yes: words('answer.raise.yes') },
  { to: /wash|haircut/i, yes: words('answer.wash.yes'), no: words('answer.wash.no') },
  { to: /^(No|Say no|Not this time|No thanks|Turn them down|Not yet|Skip it)/i, yes: words('answer.decline.yes') },
  { to: /^Guard$/i, yes: words('answer.job-guard.yes') }, { to: /^Runner$/i, yes: words('answer.job-runner.yes') }, { to: /^Operator$/i, yes: words('answer.job-operator.yes') },
  { to: /^Manager$/i, yes: words('answer.job-manager.yes') }, { to: /^Cyber$/i, yes: words('answer.job-cyber.yes') }, { to: /^Off$/i, yes: words('answer.job-off.yes') },
  { to: /^(Day|Night|All|Days|Nights|Both)$/i, yes: words('answer.shift.yes') },
  { to: /^Hand them (your)?|^Give them (your|a gun)|^Lend them|tool belt/i, yes: words('answer.gear-give.yes') },
  { to: /^Take back|^Ask for your .* back/i, yes: words('answer.gear-back.yes') },
  { to: /^Put .*in charge|^Make them your/i, yes: words('answer.promote.yes') },
  { to: /superintendent|pest control|cleaning|Keep .* clean|repairs/i, yes: words('answer.upkeep.yes') },
  { to: /^Get the precinct|report disappear|Lose the case|Burn the case/i, yes: words('answer.lose-report.yes'), no: words('answer.lose-report.no') },
  { to: /^Introduce me|^Put in a word|^Get introduced|^Who |^Where |^Know an empty|What would|What it takes|^How /i, yes: words('answer.introduce.yes'), no: words('answer.introduce.no') },
  { to: /^Tell me about the bank/i, yes: words('answer.bank-tip.yes') },
  { to: /^Deposit/i, yes: words('answer.deposit.yes'), no: words('answer.deposit.no') },
  { to: /^Withdraw|^Take cash out/i, yes: words('answer.withdraw.yes'), no: words('answer.withdraw.no') },
  { to: /^This is a robbery/i, yes: words('answer.robbery.yes') },
  { to: /^Hand it over|^Pay them .* to walk/i, yes: words('answer.hand-over.yes') },
  { to: /^Get out swinging|^Show them your gun|^Stamp on the gas/i, yes: words('answer.fight-back.yes') },
  { to: /sit-?down|Set the meeting|Agree to meet|boss I want to talk/i, yes: words('answer.sit-down.yes'), no: words('answer.sit-down.no') },
  { to: /cool off|^Buy them off|^Broker a peace/i, yes: words('answer.buy-peace.yes'), no: words('answer.buy-peace.no') },
  { to: /^Put it to them|for that\?/i, yes: words('answer.proposal.yes'), no: words('answer.proposal.no') },
  { to: /sell on your corner/i, yes: words('answer.corner-sales.yes'), no: words('answer.corner-sales.no') },
  { to: /^Ask (them )?to calm|^Ask the detective|calm things/i, yes: words('answer.calm-down.yes') },
  { to: /^Donate|^Put a sign|^Mark the rally|^Speak up|campaign/i, yes: words('answer.campaign.yes') },
  { to: /^Rent it|^Give up the lease/i, yes: words('answer.rent-place.yes') },
  { to: /^Ask if they want|bike|bicycle/i, yes: words('answer.bicycle.yes'), no: words('answer.bicycle.no') },
  { to: /^Ask .* owed|^Lean on|^Turn out|^Rough them|slate|^Cut them off|cab|sleep it off|^Forgive|^Throw .* out/i, yes: words('answer.collect-debt.yes'), no: words('answer.collect-debt.no') },
  { to: /Mark .*(map|office|City Hall)|^Mark /i, yes: words('answer.mark-map.yes') },
  { to: /respray|hammer|wheel|tune|tracker|identity|Work on|Take .* apart|Repair|Improve|Fit the/i, yes: words('answer.car-work.yes'), no: words('answer.car-work.no') },
  { to: /^Send|^Order|^Supply|runners|^Buy only|deal/i, yes: words('answer.send.yes'), no: words('answer.send.no') },
  { to: /^Buy |\$\d/i, yes: words('answer.buy.yes'), no: words('answer.buy.no') },
];

const one = (list: string[], rnd: () => number) => list[Math.floor(rnd() * list.length)];

function reply(m: Moment, label: string, text: string, ok: boolean, rnd: () => number = Math.random): string {
  const rule = ANSWERS.find(a => a.to.test(label));
  if (!ok) {
    const why = REFUSALS.find(([re]) => re.test(text));
    if (why) return one(why[1], rnd);
    return one(rule?.no ?? (m.kind === 'crew' ? words('fallback.no.crew') : words('fallback.no')), rnd);
  }
  if (rule) return one(rule.yes, rnd);
  return one(m.kind === 'crew' ? words('fallback.yes.crew') : (m.p?.rel ?? 0) <= -8 ? words('fallback.yes.dislikes') : words('fallback.yes'), rnd);
}

/** Said ahead of an answer they have given before, so that it does not come out word for word. */
const AGAIN = words('again');
/** What they say back to a button. */
export function answer(m: Moment, label: string, text: string, ok: boolean, rnd: () => number = Math.random): string {
  if (!m.p) return reply(m, label, text, ok, rnd);
  const before = recall(m.sim, m.p.id);
  let line = reply(m, label, text, ok, rnd);
  for (let i = 0; i < 4 && before.includes(line); i++) line = reply(m, label, text, ok, rnd);
  const repeat = before.includes(line);
  remember(m.sim, m.p.id, line);
  return repeat ? `${one(AGAIN, rnd)} ${line}` : line;
}
