import type { Principle, Weak } from './nemesis';
import type { Temper } from './rivals';

/**
 * Distinct boss & underboss dialogue voices by Principle:
 * - oldschool: classic Italian mobster (principled, old-fashioned, cool-headed, dangerous)
 * - hustler: arrogant modern boss (Wall Street shark meets Avon Barksdale, pure profit & corners)
 * - whitecollar: Gustavo Fring (quiet, impeccable manners, gentle tone, ice-cold underneath)
 * - neighborhood: gritty street-level militant tough guy (blunt, speaks from the heart & gut)
 */

/** What an exiled Boss or Underboss says when you approach them at their splinter corner crew. */
export function exilePitch(role: 'boss' | 'underboss', principle: Principle): string {
  if (role === 'boss') {
    switch (principle) {
      case 'oldschool':
        return '"A man sits inside for his family, and the kid he raised spits on every rule we lived by. Help me take my chair back—my word is my bond, and you\'ll never want for a friend in this city."';
      case 'hustler':
        return '"Look at this—I built the whole distribution, they lock me up, and my number two tries to freeze me out of my own equity. Bankroll my comeback and we split the upside wide open."';
      case 'whitecollar':
        return '"I built a very careful, very quiet enterprise. In my absence, my subordinate has been... careless. Assist me in restoring order, and I will remember your courtesy."';
      case 'neighborhood':
        return '"Man, I bled for them blocks! Soon as the cops grabbed me, they changed the locks on my own people. You ride with me to take it back, my hood got your back for life."';
    }
  }
  switch (principle) {
    case 'oldschool':
      return '"The boss lost his head and broke our own code. I got pushed out for reminding him who we are. Back me for the seat, and we do business the proper way."';
    case 'hustler':
      return '"The old man was leaving half the city\'s money on the table and got paranoid when I called it out. Put me in that chair and watch how fast the numbers move."';
    case 'whitecollar':
      return '"I advised restraint. Instead, I was shown the door. A reckless leader is bad for everyone\'s business—help me assume control, and things will become much more predictable."';
    case 'neighborhood':
      return '"Boss got soft up in his hideout, forgot who actually holds these corners, and threw me out for speaking my mind. Help me take over and we run it real."';
  }
}

/** What the restored leader says after you back their comeback. */
export function backExileReply(name: string, gangName: string, principle: Principle): string {
  switch (principle) {
    case 'oldschool':
      return `"You stood up when it counted. That's old-school respect—I don't forget it." ${name} reclaimed the ${gangName} and restored the old rules.`;
    case 'hustler':
      return `"Smartest investment you ever made. Now watch these corners print." ${name} took back the ${gangName} and pivoted straight back to high-margin action.`;
    case 'whitecollar':
      return `"Thank you for your discretion. Our arrangement will be mutually beneficial." ${name} quietly reclaimed the ${gangName} and put the operation back in order.`;
    case 'neighborhood':
      return `"You real for that, straight up. The block's ours again and you're family here." ${name} reclaimed the ${gangName} with the neighborhood behind them.`;
  }
}

/** What the current Boss says when you sell out the exiled leader to them. */
export function sellOutReply(exileName: string, gangName: string, principle: Principle, temper: Temper, pay: string): string {
  switch (principle) {
    case 'oldschool':
      return temper === 'hothead'
        ? `"That rat thought he could sneak back into my house? Take your ${pay}—I'll handle ${exileName} myself." The ${gangName} settle the score.`
        : `"You did the respectful thing bringing this to my table first. Take the ${pay}." The ${gangName} quietly make ${exileName} disappear.`;
    case 'hustler':
      return `"Always about the bottom line, right? Here's ${pay}—cheaper than a street war." The ${gangName} buy out ${exileName}'s location and close the books.`;
    case 'whitecollar':
      return `"I appreciate your professionalism. Please accept ${pay} for your trouble—I will see to ${exileName} personally." The ${gangName} handle it without a sound.`;
    case 'neighborhood':
      return `"Good looking out. Ain't nobody coming back to tear up my hood—here's ${pay}." The ${gangName} roll out and deal with ${exileName}.`;
  }
}

/** What a rival gang member says when you flip them as your informant. */
export function flipQuote(weak: Weak, friction: number): string {
  if (weak === 'greedy') return '"Loyalty doesn\'t pay my rent. Keep the cash coming and I\'ll tell you every move they make."';
  if (weak === 'coward') return '"Just swear you won\'t let them find out it was me. I\'ll give you the lair, the rackets, all of it."';
  if (friction >= 40) return '"The boss and the underboss are at each other\'s throats anyway. Might as well cash out before the whole house burns."';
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
  if (principle === 'oldschool') {
    const tail =
      temper === 'hothead' ? ' Talk straight, or don\'t talk at all.'
        : temper === 'greedy' ? ' Everybody pays their respects to the envelope.'
        : temper === 'careful' ? ' Let\'s keep our heads and settle this like men.'
        : ' Never forget whose table you\'re sitting at.';
    return `"We do things the right way—no garbage on our corners, and a man keeps his word.${tail}"`;
  }
  if (principle === 'hustler') {
    const tail =
      temper === 'hothead' ? ' Don\'t waste my time with pocket change.'
        : temper === 'greedy' ? ' Everything\'s for sale if your numbers are right.'
        : temper === 'careful' ? ' Show me a deal that makes sense on paper.'
        : ' You\'re looking at the crown—act like it.';
    return `"Corners are real estate, product is cash flow. I don't care about feelings, I care about margins.${tail}"`;
  }
  if (principle === 'whitecollar') {
    const tail =
      temper === 'hothead' ? ' Do not mistake my patience for weakness.'
        : temper === 'greedy' ? ' I am sure we can agree on a fair figure.'
        : temper === 'careful' ? ' Please, sit. There is no need for anyone to raise their voice.'
        : ' I expect the same discipline from those I do business with.';
    return `"A wise man keeps his storefronts spotless and his name out of the papers.${tail}"`;
  }
  const tail =
    temper === 'hothead' ? ' Cross my people and I\'m coming through your front door.'
      : temper === 'greedy' ? ' Pay what you owe the block and we\'re good.'
      : temper === 'careful' ? ' Say what you mean—I got no patience for games.'
      : ' This is my hood, and I stand on every inch of it.';
  return `"I ain't got fancy speeches—I look out for my block and my people, period.${tail}"`;
}
