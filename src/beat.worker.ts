// Makes the title screen's beat off the main thread, which is busy building the city just then.
import { renderMenuBeat } from './audio';

const beat = renderMenuBeat();
(self as unknown as Worker).postMessage(beat, [beat.buffer]);
