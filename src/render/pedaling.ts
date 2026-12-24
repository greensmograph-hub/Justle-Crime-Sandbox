import { BICYCLE } from './bicycleData';

/** From the pedal up to the ankle, in metres. */
const ANKLE = 0.1;
/** Where one pedal is, seen from the crank's middle: ahead of it and above it, in metres. `side` is 1 on the right. */
export function pedalAt(crank: number, side: number): [ahead: number, up: number] { const t = BICYCLE.at - crank + (side > 0 ? 0 : Math.PI); return [Math.cos(t) * BICYCLE.arm, Math.sin(t) * BICYCLE.arm]; }
/**
 * Which way the thigh and the shin point, ahead and up, with the foot on its pedal and the knee in front. Everything is a
 * share of the rider's height: how high the hip is, and how long each half of the leg.
 */
export function pedalLeg(crank: number, side: number, tall: number, hip: number, thigh: number, shin: number): [number, number, number, number] {
  const [a, b] = pedalAt(crank, side), f = (BICYCLE.saddle[1] - BICYCLE.crank[1] + a) / tall, u = (BICYCLE.crank[0] + b + ANKLE) / tall - hip;
  const d = Math.min(Math.hypot(f, u), (thigh + shin) * 0.995), at = Math.atan2(f, -u), bend = Math.acos(Math.max(-1, Math.min(1, (thigh * thigh + d * d - shin * shin) / (2 * thigh * d)))), t = at + bend;
  const kf = Math.sin(t) * thigh, ku = -Math.cos(t) * thigh, k = d / Math.hypot(f, u); return [kf, ku, f * k - kf, u * k - ku];
}
