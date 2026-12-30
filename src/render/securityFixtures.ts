import { MeshBuilder } from './mesh';
import { Shape } from './shape';
import { lotFrame, type Lot } from '../world/city';
import type { InfraNode } from '../game/infra';
import type { Camera } from '../game/security';

function fixture(m: MeshBuilder, lot: Lot, p: { x: number; y: number; z: number }) {
  const f = lotFrame(lot);
  return new Shape(m, p.x, p.y, p.z, f.rx, f.rz, f.nx, f.nz, 0.84, false, false);
}

// The recorder is 42 cm from the room's right wall. Carry the shelf
// sideways to that wall, leaving the controls facing into the room.
export function recorder(m: MeshBuilder, lights: MeshBuilder, lot: Lot, d: InfraNode, wiped: boolean) {
  const a = fixture(m, lot, d), led = fixture(lights, lot, d);
  const steel = a.flat(0x777975), dark = a.flat(0x252930), slot = a.flat(0x11171b), key = a.flat(0xb6b7ad);
  a.box(-0.29, -0.146, -0.225, 0.425, -0.105, 0.215, steel, a.flat(0x989991), true);
  for (const z of [-0.145, 0.12]) {
    a.box(0.358, -0.39, z, 0.425, -0.14, z + 0.047, dark);
    a.tube(0.37, -0.353, z + 0.023, -0.16, -0.132, z + 0.023, 0.027, steel, 0.027, 4);
  }
  for (const x of [-0.195, 0.15]) a.box(x, -0.106, -0.13, x + 0.051, -0.075, 0.138, slot);
  a.block(-0.24, -0.08, -0.17, 0.24, 0.09, 0.167, dark, a.flat(0x515660));
  a.box(-0.236, -0.079, 0.15, 0.236, 0.069, 0.18, a.flat(0x636873));
  const digital = d.tier >= 2;
  for (const y of digital ? [0] : [-0.024, 0.026]) {
    a.box(-0.217, y - 0.02, 0.174, 0.04, y + 0.02, 0.195, slot);
    a.face(-0.203, y - 0.008, 0.026, y + 0.011, 0.204, digital ? steel : dark);
  }
  a.box(0.058, -0.007, 0.175, 0.219, 0.054, 0.195, slot);
  led.face(0.17, 0.012, 0.202, 0.037, 0.206, led.flat(wiped ? 0x372628 : 0xff3828, 1));
  for (let i = 0; i < 4; i++) {
    const x = 0.064 + i * 0.04;
    a.box(x, -0.059, 0.174, x + 0.028, -0.028, 0.2, i === 3 ? dark : key);
    if (!wiped) led.face(0.073 + i * 0.023, 0.014, 0.085 + i * 0.023, 0.032, 0.206, led.flat(0x64c99a, 1));
  }
  for (let i = 0; i < 5; i++) {
    const x = -0.19 + i * 0.04;
    a.quad([x,0.1,0.015],[x+0.018,0.1,0.015],[x+0.018,0.1,-0.109],[x,0.1,-0.109], slot);
  }
  a.tube(0.13, 0, -0.14, 0.28, -0.04, -0.204, 0.013, slot);
  a.tube(0.28, -0.04, -0.204, 0.425, 0.036, -0.16, 0.013, slot);
}

export function cameraArm(m: MeshBuilder, lot: Lot, c: Camera) {
  const a = fixture(m, lot, c), metal = a.flat(0x88877f), joint = a.flat(0x34373a);
  a.box(0.238, 0.015, -0.085, 0.305, 0.215, 0.085, metal);
  a.box(-0.033, 0.146, -0.029, 0.25, 0.192, 0.029, metal, metal, true);
  a.can(0, 0, 0.041, 0.042, 0.152, joint, joint, 8);
}

// Local -Z follows the original sweep. Only the head tilts, never the floor cone.
export function cameraHead() {
  const m = new MeshBuilder(), a = new Shape(m, 0, 0, 0, 1, 0, 0, -1, 0.8, false, false);
  const shell = a.flat(0xd8d4bf), trim = a.flat(0x73736f), black = a.flat(0x1d2025);
  a.box(-0.08,-0.068,-0.046,0.08,0.064,0.196,shell,shell,true);
  a.box(-0.092,0.052,-0.029,0.092,0.081,0.246,trim,shell,true);
  a.box(-0.073,-0.061,0.19,0.073,0.053,0.214,black,black,true);
  a.tube(0,0,0.21,0,0,0.261,0.052,trim,0.048,10);
  a.tube(0,0,0.259,0,0,0.292,0.049,black,0.049,10,true);
  a.tube(0,0,0.29,0,0,0.301,0.033,a.flat(0x385164),0.03,10,true);
  a.face(-0.017,0.004,-0.003,0.018,0.31,a.flat(0xb4deea));
  a.face(0.047,0.025,0.065,0.042,0.224,a.flat(0xff3524,1));
  for (const x of [-0.089,0.089]) for (const z of [0,0.032,0.064])
    a.quad([x,-0.032,z],[x,0.025,z],[x,0.025,z+0.014],[x,-0.032,z+0.014],black);
  return m.build();
}
