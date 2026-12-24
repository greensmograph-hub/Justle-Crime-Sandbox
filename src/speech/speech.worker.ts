import { synthesize } from './klatt';
import type { Mood } from './prosody';
import type { Voice } from './voice';

/**
 * Off-main-thread speech synthesis worker.
 * Transfers PCM and 20 Hz amplitude envelope buffers zero-copy back to the main thread.
 */
export interface SpeechRequest {
  id: number;
  text: string;
  voice: Voice;
  mood: Mood;
}

export interface SpeechResponse {
  id: number;
  pcm: Float32Array<ArrayBuffer>;
  env: Uint8Array<ArrayBuffer>;
  durationMs: number;
}

const ctx = self as unknown as Worker;
ctx.onmessage = (e: MessageEvent<SpeechRequest>) => {
  const { id, text, voice, mood } = e.data;
  const res = synthesize(text, voice, mood);
  const msg: SpeechResponse = { id, pcm: res.pcm, env: res.env, durationMs: res.durationMs };
  ctx.postMessage(msg, [res.pcm.buffer, res.env.buffer]);
};
