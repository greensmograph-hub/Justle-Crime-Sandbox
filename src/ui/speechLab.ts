import type { AudioOut } from '../audio';
import { formatPhonemes } from '../speech/g2p';
import { synthesize } from '../speech/klatt';
import { MOODS, type Mood } from '../speech/prosody';
import { PRESET_VOICES, voiceFor, type PresetVoiceId } from '../speech/voice';
import type { Panel, View } from './panel';

/**
 * Interactive experimental Speech Lab panel.
 * Lets players/testers type any line, pick an adult voice and mood, hear it live through src/audio.ts,
 * inspect the generated phonemes and synthesis time, and trigger a street banter demo.
 */

const SAMPLE_LINE = 'You hear about the raid? Rent went up to $1,250!';

export function openSpeechLab(
  panel: Panel,
  audio: AudioOut,
  playBanter?: () => void,
) {
  let text = SAMPLE_LINE;
  let voiceId: PresetVoiceId | 'random' = 'baritone';
  let mood: Mood = 'calm';
  let status = 'Ready. Type a line and click Speak.';
  let lastPhonemes = '';
  let seed = 42;

  const currentVoice = () =>
    voiceId === 'random' ? voiceFor({ seed, kind: 'civ' }) : PRESET_VOICES[voiceId].voice;

  const el = document.createElement('div');
  el.style.display = 'flex';
  el.style.flexDirection = 'column';
  el.style.gap = '8px';

  const input = document.createElement('input');
  input.type = 'text';
  input.value = text;
  input.placeholder = 'Type a line to synthesize...';
  input.style.cssText = 'width:100%;padding:8px;font:inherit;background:#111;color:#fff;border:1px solid #444;box-sizing:border-box;';
  input.oninput = () => { text = input.value; };

  const out = document.createElement('div');
  out.style.cssText = 'font-size:12px;opacity:0.88;white-space:pre-wrap;word-break:break-word;background:#0a0a0c;padding:8px;border:1px solid #2b2b34;';
  const refreshOut = () => {
    out.textContent = lastPhonemes ? `${status}\nPhonemes: ${lastPhonemes}` : status;
  };
  refreshOut();
  el.append(input, out);

  const speakNow = () => {
    audio.unlock();
    const v = currentVoice();
    const t0 = performance.now();
    const res = synthesize(text, v, mood);
    const ms = performance.now() - t0;
    lastPhonemes = formatPhonemes(res.phonemes);
    const ok = audio.speak('lab_preview', res.pcm, undefined, 0.85);
    status = ok
      ? `Spoke ${(res.durationMs / 1000).toFixed(2)}s audio in ${ms.toFixed(1)} ms (${voiceId === 'random' ? `city seed #${seed}` : PRESET_VOICES[voiceId].label}, ${mood}).`
      : `Synthesized in ${ms.toFixed(1)} ms (sound is muted or audio locked).`;
    refreshOut();
  };

  const view = (): View => ({
    title: 'Speech Lab (experimental)',
    tone: 'net',
    sub: 'From-scratch Klatt formant synthesis · Adult voices only · Zero external libs',
    single: true,
    rows: [
      { h: 'Line to speak' },
      { el },
      { h: 'Voice' },
      {
        seg: [
          ...(Object.keys(PRESET_VOICES) as PresetVoiceId[]).map(k => ({
            label: PRESET_VOICES[k].label,
            on: voiceId === k,
            run: () => { voiceId = k; },
          })),
          {
            label: 'Random',
            on: voiceId === 'random',
            run: () => { voiceId = 'random'; seed = (seed * 1664525 + 1013904223) >>> 0; },
          },
        ],
      },
      { h: 'Mood' },
      {
        seg: (Object.keys(MOODS) as Mood[]).map(m => ({
          label: m[0].toUpperCase() + m.slice(1),
          on: mood === m,
          run: () => { mood = m; },
        })),
      },
      {
        row: [
          { label: 'Speak', main: true, tone: 'cash', run: speakNow },
          { label: 'Stop', run: () => { audio.stopSpeech('lab_preview'); status = 'Stopped.'; refreshOut(); } },
          ...(playBanter ? [{ label: 'Play street banter', tone: 'goal' as const, run: () => { panel.close(); playBanter(); } }] : []),
        ],
      },
      { p: 'Pitch, throat length, roughness, breath, speed, and expressiveness come straight from each person’s seed.' },
    ],
  });

  panel.open(view);
}
