import type { Motive } from './detective';

/**
 * Distinct City Detective dialogue voices by Motive:
 * - take: Alonzo Harris (Training Day) — charismatic, street-smart, sinister, smooth smile with violence underneath
 * - crusader: Clean-cut, college-educated, Captain America lawful-good — articulate, by-the-book, incorruptible
 * - climber: Axel Foley x Tony Stark — flashy, cocky, witty playboy chasing headlines and the spotlight
 * - crew: Dirty Harry / militant anti-hero — gruff, clipped, no-nonsense, military leadership
 */

/** Greeting when the detective comes looking for the player. */
export function detGreet(motive: Motive, firstName: string, lastName: string, why: 'hello' | 'theft' | 'warn' | undefined, first: boolean, isClean: boolean): string {
  if (why === 'warn') {
    switch (motive) {
      case 'take': return '"You\'re making a lot of noise on my boulevard, friend. Keep it up and we\'re gonna have a very expensive conversation."';
      case 'crusader': return '"Your name has come across my desk twice this week. Walk the straight line now, before I have to build a formal file."';
      case 'climber': return '"Hey, quick heads-up—you\'re starting to look like a very photogenic arrest. Tone it down unless you want to make my highlight reel."';
      case 'crew': return '"You\'re stepping on my grid. Keep your head down for a while, or I\'ll clear your block myself."';
    }
  }
  if (why === 'theft') {
    if (isClean) {
      switch (motive) {
        case 'take': return '"Heard somebody dipped into your pocket. Say the word—I\'ll shake \'em down and we\'ll split what falls out."';
        case 'crusader': return '"I read the burglary report. Since your record is clean, file the statement with me and I\'ll pursue it properly."';
        case 'climber': return '"Somebody hit your place? Rough week. Give me the details—I love an easy slam-dunk recovery."';
        case 'crew': return '"Heard your room got hit. Give me a direction and I\'ll run them down."';
      }
    }
    switch (motive) {
      case 'take': return '"Somebody robbed you? Haha—welcome to the jungle, baby. Maybe you need better protection."';
      case 'crusader': return '"You\'re asking the police to recover illicit cash? That\'s not how the law works."';
      case 'climber': return '"Robbed? Tough break. Tell you what—clean up your own act first, then call my office."';
      case 'crew': return '"You run dirty, you bleed dirty. Don\'t cry to the precinct."';
    }
  }
  if (first) {
    switch (motive) {
      case 'take': return `"${firstName} ${lastName}. I run these streets, not the guys downtown. You play smart with me, you live real good."`;
      case 'crusader': return `"Detective ${firstName} ${lastName}. I took an oath to keep this city lawful. Stay on the right side of it and we'll never have an issue."`;
      case 'climber': return `"${firstName} ${lastName}—yeah, you've probably seen the name in the paper. Stay out of my way, or better yet, bring me somebody worth arresting."`;
      case 'crew': return `"Detective ${lastName}. I don't care what the handbook says—I keep order in this sector my way. Don't make yourself a target."`;
    }
  }
  switch (motive) {
    case 'take': return '"Still my city. Still watching."';
    case 'crusader': return '"Staying vigilant. Keep your nose clean."';
    case 'climber': return '"Still looking for my next front page. Got anything good?"';
    case 'crew': return '"Eyes open. Keep moving."';
  }
}

/** Opening line when the player walks up to talk to the detective on the street. */
export function detTalkLine(motive: Motive, known: boolean, lean: number): string {
  if (!known) return '"You got business with me, say it. Otherwise keep walking."';
  switch (motive) {
    case 'take':
      return lean >= 40
        ? '"Look who finally showed up. You owe me some attention—and a little green—before I lose my smile."'
        : '"Relax, baby, we\'re just talking. Everybody on this block needs a friend with a badge."';
    case 'crusader':
      return lean >= 40
        ? '"I have probable cause building against your operation. Think carefully about your next move."'
        : '"Good day. If you have legitimate information to report, I\'m listening."';
    case 'climber':
      return lean >= 40
        ? '"Clock\'s ticking, pal. Either hand me a bigger fish or you\'re the headline tonight."'
        : '"Make it quick—I\'ve got a press briefing at five and a dinner reservation at eight."';
    case 'crew':
      return lean >= 40
        ? '"You\'re on thin ice. Follow orders or I drop the hammer myself."'
        : '"Speak plain. I don\'t have time for small talk."';
  }
}

/** Response when paying off an On-the-take detective. */
export function detPayoffLine(): string {
  return '"Now THAT\'S what I\'m talking about. See how smooth this city runs when everybody plays their position?"';
}

/** Response when refusing a detective's demand or job. */
export function detRefuseLine(motive: Motive, nextPrice?: string): string {
  if (motive === 'crew') return '"Your funeral. I\'ll find somebody with a spine to run it."';
  return `"Oh, you wanna play hardball? Alright. Next time I smile at you, it's gonna cost ${nextPrice}."`;
}

/** Response when taking a Dirty Harry / crew detective's bag-drop job. */
export function detJobLine(setup: boolean, pay: string): string {
  return setup
    ? 'The bag is stuffed with newspaper, and cruisers block both ends of the alley. "You never learned to check your corners."'
    : `You drop the bag at the mark. "${pay}, clean and quiet. Good soldier. Dismissed."`;
}

/** Response when selling word about a rival gang. */
export function detSellWordLine(motive: Motive, pay: string, gangName: string, clearedName: boolean, bustNote: string): string {
  if (clearedName) {
    return `"Now THAT is a headline! ${pay} for the ${gangName}—consider your slate wiped, kid."${bustNote}`;
  }
  switch (motive) {
    case 'take': return `"Ooh, juicy. Here's ${pay}—always love knowing who's slipping."${bustNote}`;
    case 'crusader': return `"Thank you for coming forward. ${pay} from the tip fund—we'll investigate the ${gangName} thoroughly."${bustNote}`;
    case 'climber': return `"Love it—pure gold for the evening news. ${pay} for the ${gangName} tip."${bustNote}`;
    case 'crew': return `"Solid intel. ${pay} for the ${gangName}. Move out."${bustNote}`;
  }
}

/** Response when handing over a flipped rival informant for a sting. */
export function detStingLine(motive: Motive, detName: string, nabbed: string[]): string {
  const who = nabbed.length ? `—locking up ${nabbed.join(' and ')}` : '';
  return motive === 'crusader'
    ? `"This is textbook police work." ${detName} ran a clean sting off your witness${who} and dropped your file.`
    : `"Front page, baby! Call the cameras!" ${detName} ran a flashy sting off your witness${who} and took you off their board.`;
}

/** Response when outbidding a rival gang that had a crooked detective on payroll. */
export function detOutbidLine(motive: Motive, detName: string, gangName: string): string {
  return motive === 'take'
    ? `"Haha, now you're speaking my language! Screw the ${gangName}'s cheap envelopes." ${detName} is off their payroll.`
    : `"Higher bidder gets the escort. The ${gangName} are on their own." ${detName} dropped their protection.`;
}
