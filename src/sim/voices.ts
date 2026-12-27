import { words } from '../dialogue';

/** People with a way of talking all their own. What they have to say takes the place of everybody else's small talk. */
export type Voice = 'pillow';
/** Each one's lines are in their own file, src/dialogue/voices/. */
export const VOICES: Record<Voice, string[]> = { pillow: words('voice.pillow') };
