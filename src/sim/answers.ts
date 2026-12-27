import type { Moment } from './banter';
import { recall, remember } from './said';

/**
 * What they say back to each button. A refusal is answered by why it was refused, and anything else by what was asked.
 * The first rule that fits wins, so the narrow ones go first. A feature adds its own by putting them ahead.
 */
export interface Answer { /** The button. */ to: RegExp; yes: string[]; no?: string[] }

/** Why not, said out loud. The reason itself is still written under it. */
export const REFUSALS: [RegExp, string[]][] = [
  [/already (caught|talked|passed|did|done|sold|bought|played|stood|treated)|already .* today/i, ['We did this already today. Come back tomorrow.', 'Twice in one day? Pace yourself.']],
  [/good for today|enough for today|had enough/i, ['I’m set for today. Try me tomorrow.', 'I’ve got all I need till morning.']],
  [/not enough cash|can.?t afford|you (only )?have \$|not enough (money|in the bank)|cash/i, ['Come back when you’ve got the money.', 'Your pockets are talking louder than you are, and they say no.']],
  [/trust|not well enough|don.?t know you|stranger/i, ['I don’t know you like that yet.', 'Buy me a coffee first. Several coffees.']],
  [/favor/i, ['I don’t owe you anything. Yet.', 'Favors go both ways. You’re behind.']],
  [/turns away|not speaking|won.?t talk/i, ['We’re done talking.']],
  [/shut|closed|opens at|after hours/i, ['We’re closed for that. Come back when the lights are on.']],
  [/full|no room|no space|no more room/i, ['Where would I put it? There’s no room.']],
  [/police|wanted|heat|hot/i, ['Not with the cops breathing on us.', 'Lose your friends in blue first.']],
  [/sold out|none|out of stock|to spare/i, ['Shelf’s bare. Try me after the truck comes.', 'Fresh out.']],
  [/carry|holding|hands full|in your hand|not carrying/i, ['Sort your hands out first.']],
  [/busy|on a job|working/i, ['I’ve got enough on my plate.']],
];

export const ANSWERS: Answer[] = [
  // Arrangements on a gang's ground.
  { to: /^Pay them their end/i, yes: ['Square. For today.', 'You count like somebody who wants to keep their teeth. Good.'], no: ['Come back with all of it.'] },
  { to: /work their corners/i, yes: ['Fine. Work it. Don’t get greedy.', 'You’re covered for now. Don’t make me come looking.'], no: ['Not on our streets. Not you.'] },
  { to: /of what you make there/i, yes: ['Our end comes off the top. Don’t get creative with the count.', 'Noted. We’ll be counting.'], no: ['We don’t want your pennies.'] },
  { to: /^Find out who talked/i, yes: ['Money first, names after. All right, listen.'], no: ['Names cost. You’re short.'] },
  { to: /^Ask who looks after/i, yes: ['You didn’t hear it from me. Look at who walks past my window.', 'Since you asked. Somebody comes by every week.'], no: ['Talk isn’t free around here.'] },
  { to: /^Pay them to keep quiet/i, yes: ['I didn’t see a thing. Funny how that works.', 'My memory just got very bad.'], no: ['That won’t buy much forgetting.'] },
  { to: /^Lean on them/i, yes: ['All right! I never saw you. I never saw anybody.'], no: ['You can’t scare me off what I saw.'] },
  // The people who sell to you in back rooms.
  { to: /on credit$/i, yes: ['On the book. I don’t lose books, and I don’t forget dates.', 'Credit. Be on time. I mean that kindly, once.'], no: ['Not on paper. Not today.'] },
  { to: /^\d+ · \$/, yes: ['Counted. You’ll hear where to pick it up.', 'Good. It moves tonight.', 'Paid in full. My favorite kind of order.'], no: ['Come back when the money matches.'] },
  { to: /^Do it$/i, yes: ['Good. I remember who helps.'] },
  { to: /^Pay \$/i, yes: ['Debt cleared. We’re friends again.', 'All there. I knew I liked you.'], no: ['That’s not the number.'] },
  { to: /^Take a duffel bag/i, yes: ['Your bag, sir. I never look inside.'] },
  { to: /^Hand over \d+ dry weed/i, yes: ['Oh, listen to that crackle. That’s eight hours of sleep right there.', 'Beautiful. Brittle, brown and boring. Exactly how I like it.', 'My customers thank you. The ones who are awake.', 'Into the sack it goes. Gently. Gently.'] },
  { to: /^Offer them some money/i, yes: ['Did you get that on tape? I did.'], no: ['Did you get that on tape? I did.'] },
  { to: /^Offer (them )?(some|Sparkle)/i, yes: ['Yeah, I’ll take some. Keep your voice down.', 'That’s the good stuff? Here.', 'You didn’t get this money from me.'], no: ['Not my thing. Try the next block.', 'I’m broke till Friday.', 'Put that away. Not here.'] },
  { to: /^Slip them|^Give .* \$|chest|for the war/i, yes: ['Now that’s how you say hello.', 'I didn’t see where that came from.', 'You’re all right, you know that?'], no: ['Don’t wave money you haven’t got.'] },
  { to: /coffee|a drink|Stand them a game/i, yes: ['Now you’re speaking my language.', 'First nice thing anybody’s done all day.', 'Don’t mind if I do.'], no: ['I’ve had three. Any more and I’ll see through walls.'] },
  { to: /^Come work for me|^Sign .* on/i, yes: ['You’ve got yourself a new hire. When do I start?', 'Beats what I was doing. I’m in.'], no: ['Work for you? I don’t even know you.', 'Ask me again when you look like you can make payroll.'] },
  { to: /^Let (them|.+) go|^Send them on their way/i, yes: ['After everything? All right. Good luck with it.', 'Your loss. I’ll mail you my last check’s address.'] },
  { to: /^Are you talking to/i, yes: ['After everything I did for you? No. And it hurts that you asked.'], no: ['...Who told you that?'] },
  { to: /^Crate of|^Box of|^Buy supplies/i, yes: ['There you go. Lift with your knees.', 'Fresh off the truck. It’s all yours.', 'Good doing business. Watch the corners on the way out.'], no: ['Can’t fill that one right now.'] },
  { to: /^Sell (them|it|a |the gold|jewelry|\d)|^Sell .* in bulk|× \d+$/i, yes: ['I’ll take it. Count the money, I already did.', 'That’ll move. Pleasure.', 'Good. I was running low.'], no: ['I can’t use that right now.', 'Not at that price, not today.'] },
  { to: /^Buy (it|the business)|^Buy it outright|^Buy · /i, yes: ['Sold. Don’t ask me about the roof.', 'It’s yours. Treat it better than I did.'], no: ['It’s not for sale at what you’ve got.'] },
  { to: /^Make this place my front/i, yes: ['A silent partner. Just stay silent.', 'All right. I keep my name on the window.'], no: ['My name’s on that window, and it stays clean.'] },
  { to: /^You work for me now|^Empty the (register|till)|^Smash the place/i, yes: ['Okay! Okay. Take it. Just leave the windows.', 'You’ll get what’s coming. Not today. But you will.'], no: ['Try it. Go on.'] },
  { to: /protection money/i, yes: ['Every week, like the gas bill. Fine.', 'I’ll have an envelope ready.'], no: ['I already pay somebody, or I’d rather close the doors.', 'You’re not scary enough for that. No offense.'] },
  { to: /^Let them off paying|^Hand the front back/i, yes: ['Really? I’ll light a candle for you.'] },
  { to: /^Lend /i, yes: ['You’ve saved my neck. I won’t forget it.', 'I’ll pay you back. Swear on my register.'] },
  { to: /^Ask for work|bigger|errand/i, yes: ['Matter of fact, there is something.', 'Funny you should ask.'], no: ['Nothing today. Check back.'] },
  { to: /^Hand over|^Collect |parcel|^Count out/i, yes: ['That’s the one. Here’s what I owe you.', 'Right on time. Love that about you.'], no: ['That’s not what we said.'] },
  { to: /envelope|Cover the/i, yes: ['It’s all there. Count it if you want.'] },
  { to: /^Make a contribution|^Pay for today|benevolent|^Make a deal|^Pay for longer|^Pay the patrol/i, yes: ['The widows and orphans thank you. I didn’t see a thing today.', 'Generous. This block just got very quiet.'], no: ['That won’t even cover the donuts.'] },
  { to: /^Pay the bail/i, yes: ['I owe you one. I didn’t tell them a thing.'], no: ['Please tell me you’re joking. It smells in here.'] },
  { to: /^Send a doctor/i, yes: ['Thanks, boss. I’ll be back on my feet quick.'] },
  { to: /night off/i, yes: ['A whole night? I forgot what those are for.'] },
  { to: /^Pay .*more|^Pay \d+%/i, yes: ['Now that’s what I wanted to hear.'] },
  { to: /wash|haircut/i, yes: ['About time. I’ll come back looking like money.'], no: ['I’m clean enough. Ask anybody upwind.'] },
  { to: /^(No|Say no|Not this time|No thanks|Turn them down|Not yet|Skip it)/i, yes: ['Suit yourself.', 'Your call. Don’t say I didn’t ask.'] },
  { to: /^Guard$/i, yes: ['Nobody gets past me.'] }, { to: /^Runner$/i, yes: ['I’ll keep it moving.'] }, { to: /^Operator$/i, yes: ['I’ll keep the machines fed.'] },
  { to: /^Manager$/i, yes: ['I’ll run it like it’s mine.'] }, { to: /^Cyber$/i, yes: ['Nobody’s getting into your boxes.'] }, { to: /^Off$/i, yes: ['Day off. Don’t call me.'] },
  { to: /^(Day|Night|All|Days|Nights|Both)$/i, yes: ['Those hours work.', 'I’ll set my alarm.'] },
  { to: /^Hand them (your)?|^Give them (your|a gun)|^Lend them|tool belt/i, yes: ['This’ll come in handy.', 'I’ll take good care of it. Mostly.'] },
  { to: /^Take back|^Ask for your .* back/i, yes: ['Aw. I was getting attached.'] },
  { to: /^Put .*in charge|^Make them your/i, yes: ['You won’t regret this. I might.'] },
  { to: /superintendent|pest control|cleaning|Keep .* clean|repairs/i, yes: ['I’ll handle it. Don’t look at the drain.', 'Consider it handled.'] },
  { to: /^Get the precinct|report disappear|Lose the case|Burn the case/i, yes: ['What report? Never heard of it.'], no: ['Too many eyes on that one.'] },
  { to: /^Introduce me|^Put in a word|^Get introduced|^Who |^Where |^Know an empty|What would|What it takes|^How /i, yes: ['All right. You didn’t hear it from me.', 'Since it’s you, here’s what I know.'], no: ['That’s not mine to tell. Not for free.'] },
  { to: /^Tell me about the bank/i, yes: ['Lean in. I’m only saying this once.'] },
  { to: /^Deposit/i, yes: ['That’s in your account. Anything else?'], no: ['I can’t take that much over the counter.'] },
  { to: /^Withdraw|^Take cash out/i, yes: ['Count it here, please, not on the sidewalk.'], no: ['Your balance says otherwise.'] },
  { to: /^This is a robbery/i, yes: ['Okay. Okay! Nobody needs to get hurt.'] },
  { to: /^Hand it over|^Pay them .* to walk/i, yes: ['Smart. Now keep walking.'] },
  { to: /^Get out swinging|^Show them your gun|^Stamp on the gas/i, yes: ['Whoa, whoa! Wrong car! Wrong car!'] },
  { to: /sit-?down|Set the meeting|Agree to meet|boss I want to talk/i, yes: ['I’ll pass it up. Don’t be late.'], no: ['The boss doesn’t see just anybody.'] },
  { to: /cool off|^Buy them off|^Broker a peace/i, yes: ['Money talks. It says we’ll sit still a while.'], no: ['That’s not enough to make anybody forget.'] },
  { to: /^Put it to them|for that\?/i, yes: ['Now we’re talking business.'], no: ['No deal. Try again with something I want.'] },
  { to: /sell on your corner/i, yes: ['Fine. My corner, my rules.'], no: ['My corner. My customers. No.'] },
  { to: /^Ask (them )?to calm|^Ask the sergeant|calm things/i, yes: ['I’ll see what I can do.'] },
  { to: /^Donate|^Put a sign|^Mark the rally|^Speak up|campaign/i, yes: ['The people thank you. Tell your friends to vote.'] },
  { to: /^Rent it|^Give up the lease/i, yes: ['Sign here, here and here. Rent’s due on the day.'] },
  { to: /^Ask if they want|bike|bicycle/i, yes: ['Nice ride. I’ll take it.'], no: ['I’ve got legs. They’re free.'] },
  { to: /^Ask .* owed|^Lean on|^Turn out|^Rough them|slate|^Cut them off|cab|sleep it off|^Forgive|^Throw .* out/i, yes: ['All right, all right. You’ll get what I’ve got.', 'Easy. I’m good for it. Mostly.'], no: ['Can’t get blood out of a stone.'] },
  { to: /Mark .*(map|office|City Hall)|^Mark /i, yes: ['Here, I’ll show you where.'] },
  { to: /respray|hammer|wheel|tune|tracker|identity|Work on|Take .* apart|Repair|Improve|Fit the/i, yes: ['Leave it with me. It’ll purr.', 'I’ve seen worse. Not much worse.'], no: ['Not that job, not right now.'] },
  { to: /^Send|^Order|^Supply|runners|^Buy only|deal/i, yes: ['It’s on the way.', 'We have an arrangement.'], no: ['Can’t make that happen today.'] },
  { to: /^Buy |\$\d/i, yes: ['It’s yours. No refunds.', 'Good choice. I’ve got one at home.', 'Pleasure doing business.'], no: ['Can’t do that one for you.'] },
];

const one = (list: string[], rnd: () => number) => list[Math.floor(rnd() * list.length)];

function reply(m: Moment, label: string, text: string, ok: boolean, rnd: () => number = Math.random): string {
  const rule = ANSWERS.find(a => a.to.test(label));
  if (!ok) {
    const why = REFUSALS.find(([re]) => re.test(text));
    if (why) return one(why[1], rnd);
    return one(rule?.no ?? (m.kind === 'crew' ? ['Can’t do that one, boss.'] : ['No can do. You can see why.', 'Not happening, and I’ll tell you why.']), rnd);
  }
  if (rule) return one(rule.yes, rnd);
  return one(m.kind === 'crew' ? ['You got it, boss.', 'On it.', 'Consider it done.'] : (m.p?.rel ?? 0) <= -8 ? ['Fine. Now what else?', 'Whatever gets you out of here.'] : ['You’ve got it.', 'Sure, we can do that.', 'Consider it handled.'], rnd);
}

/** Said ahead of an answer they have given before, so that it does not come out word for word. */
const AGAIN = ['Like I said. ', 'Same as last time. ', 'You know this one. '];
/** What they say back to a button. */
export function answer(m: Moment, label: string, text: string, ok: boolean, rnd: () => number = Math.random): string {
  if (!m.p) return reply(m, label, text, ok, rnd);
  const before = recall(m.sim, m.p.id);
  let line = reply(m, label, text, ok, rnd);
  for (let i = 0; i < 4 && before.includes(line); i++) line = reply(m, label, text, ok, rnd);
  const repeat = before.includes(line);
  remember(m.sim, m.p.id, line);
  return repeat ? `${one(AGAIN, rnd)}${line}` : line;
}
