import type { Principle, Weak } from './nemesis';
import type { Temper } from './rivals';

/** What an exiled Boss or Underboss says when you approach them at their splinter corner crew. */
export function exilePitch(role: 'boss' | 'underboss', principle: Principle): string {
  if (role === 'boss') {
    switch (principle) {
      case 'oldschool':
        return '"I built that outfit on rules and respect. While I was inside they started pushing garbage on our own blocks. Help me take my chair back and you have a friend for life."';
      case 'hustler':
        return '"They cut me out of my own money the second the cell door shut. Put me back on top and we both eat."';
      case 'whitecollar':
        return '"I kept that operation quiet for years and my number two turned it into a street circus. Back my return and I\'ll put it back on the books."';
      case 'neighborhood':
        return '"I looked after this ward for a decade and they locked me out of my own door. Help me reclaim it and your blocks won\'t have a problem with us."';
    }
  }
  switch (principle) {
    case 'oldschool':
      return '"The boss lost their mind and threw out every rule we stood by. Back me to take the chair and we\'ll run it the right way."';
    case 'hustler':
      return '"The boss was too scared to chase real money, so they pushed me out. Put me in charge and I\'ll cut you in on the real action."';
    case 'whitecollar':
      return '"They got paranoid and shoved me out because I told them to stop drawing heat. Help me take over and we keep it clean."';
    case 'neighborhood':
      return '"They were bleeding the neighborhood dry and exiled me for speaking up. Help me take the outfit and I\'ll remember who stood with me."';
  }
}

/** What the restored leader says after you back their comeback. */
export function backExileReply(name: string, gangName: string, principle: Principle): string {
  switch (principle) {
    case 'oldschool':
      return `"A debt like this is paid in blood and loyalty." ${name} reclaimed the ${gangName} and restored the old-school code.`;
    case 'hustler':
      return `"Now we can make some real money." ${name} took back the ${gangName} and pivoted them back to high-margin rackets.`;
    case 'whitecollar':
      return `"Order is restored. Keep your end quiet and we'll get along fine." ${name} reclaimed the ${gangName} under a clean-fronts code.`;
    case 'neighborhood':
      return `"The block is ours again, thanks to you." ${name} reclaimed the ${gangName} and put their neighborhood code back in place.`;
  }
}

/** What the current Boss says when you sell out the exiled leader to them. */
export function sellOutReply(exileName: string, gangName: string, temper: Temper, pay: string): string {
  switch (temper) {
    case 'hothead':
      return `"Ha! Thought they could sneak back in?" The ${gangName} hand over ${pay} and take care of ${exileName} themselves.`;
    case 'greedy':
      return `"Cheap insurance." The ${gangName} count out ${pay} for ${exileName}'s location, no extra words wasted.`;
    case 'careful':
      return `"Smart of you to bring this to me first." The ${gangName} pay ${pay} and quietly erase ${exileName}.`;
    case 'proud':
      return `"Nobody takes my chair twice." The ${gangName} pay ${pay} and mark you down as somebody who knows who's in charge.`;
  }
}

/** What a rival gang member says when you flip them as your informant. */
export function flipQuote(weak: Weak, friction: number): string {
  if (weak === 'greedy') return '"Loyalty doesn\'t pay my rent. Keep the cash coming and I\'ll tell you every move they make."';
  if (weak === 'coward') return '"Just don\'t let them find out it was me. I\'ll give you the lair, the rackets, all of it."';
  if (friction >= 40) return '"The boss and the underboss are at each other\'s throats anyway. Might as well cash out before it blows up."';
  return '"Keep my name out of it. You didn\'t hear any of this from me."';
}

/** Morning flavor line when your informant passes you a tip. */
export function snitchTipQuote(gangName: string, weak: Weak, fact: string): string {
  if (weak === 'greedy') return `Your paid rat inside the ${gangName} dropped a note: ${fact}`;
  if (weak === 'coward') return `Your nervous informant in the ${gangName} whispered: ${fact}`;
  return `Your inside source in the ${gangName} passed word: ${fact}`;
}

/** In-character opening remark from a Boss at a sit-down reflecting their Principle and Temper. */
export function bossTableQuote(principle: Principle, temper: Temper): string {
  const lead =
    principle === 'oldschool' ? 'We run this outfit on old rules—no garbage on our corners.'
      : principle === 'hustler' ? 'Everything in this city has a price tag if you know how to move it.'
      : principle === 'whitecollar' ? 'Keep the noise down and the books clean. That is how you last.'
      : 'Take care of the block and the block takes care of you.';
  const tail =
    temper === 'hothead' ? ' Don\'t waste my time.'
      : temper === 'greedy' ? ' Show me what\'s on the table.'
      : temper === 'careful' ? ' Let\'s talk like adults.'
      : ' Remember whose turf you\'re sitting on.';
  return `"${lead}${tail}"`;
}
