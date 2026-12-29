import * as THREE from 'three';
import { PeopleView } from './people';
import type { Actor } from '../game/actors';
import { setTimeOfDay, uniforms } from './psx';

/**
 * A head and shoulders of whoever you are talking to, drawn once by the same code that draws them in the street, so it is
 * their own face, hair and clothes. It is kept, so coming back costs nothing.
 */
const SIZE = 96;
export function portraits(gl: THREE.WebGLRenderer) {
  let kit: { people: PeopleView; scene: THREE.Scene; cam: THREE.PerspectiveCamera; target: THREE.WebGLRenderTarget } | null = null;
  const had = new Map<string, string>();
  return (a: Actor): string => {
    const key = `${a.person?.id ?? ''}:${a.look}:${a.kind}:${a.gang}:${a.at?.signature?.rank ?? ''}:${a.at?.signature?.code ?? ''}`; let url = had.get(key); if (url) return url;
    if (!kit) {
      const people = new PeopleView(), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(23, 1, 0.1, 10);
      scene.add(people.group);
      kit = { people, scene, cam, target: new THREE.WebGLRenderTarget(SIZE, SIZE) };
    }
    const { people, scene, cam, target } = kit;
    // A copy of them standing still at the middle of nowhere, lit as by day.
    const body = { ...a, x: 0, y: 0, z: 0, yaw: 0, mode: 'stand' as const, seat: undefined, astride: undefined, tumble: undefined, indoors: false, walk: 0, swing: 0, down: 0, greet: 0, pose: undefined, trade: undefined, carries: undefined, working: false };
    // Framed on the head of whoever this turns out to be.
    cam.position.set(0.15, 1.58, -1.45); cam.lookAt(0, 1.48, 0); cam.updateMatrixWorld();
    const sky = [uniforms.uNight.value, uniforms.uFog.value.clone(), uniforms.uAmbient.value.clone()] as const, was = gl.getRenderTarget(), color = gl.getClearColor(new THREE.Color()), alpha = gl.getClearAlpha();
    setTimeOfDay(12);
    people.update([body], cam, 1 / 30);
    // Framed on where their head really is, so that everybody's head sits in the same place.
    const t = people.tallOf(body), head = people.headOf(body); cam.position.set(head.x + 0.15 * t, head.y + 0.14 * t, head.z - 1.4 * t); cam.lookAt(head.x, head.y + 0.07 * t, head.z); cam.updateMatrixWorld();
    gl.setRenderTarget(target); gl.setClearColor(0x000000, 0); gl.clear(); gl.render(scene, cam);
    const px = new Uint8Array(SIZE * SIZE * 4); gl.readRenderTargetPixels(target, 0, 0, SIZE, SIZE, px);
    gl.setRenderTarget(was); gl.setClearColor(color, alpha); uniforms.uNight.value = sky[0]; uniforms.uFog.value.copy(sky[1]); uniforms.uAmbient.value.copy(sky[2]);
    const c = document.createElement('canvas'); c.width = c.height = SIZE;
    const pen = c.getContext('2d')!, img = pen.createImageData(SIZE, SIZE), row = SIZE * 4;
    for (let y = 0; y < SIZE; y++) img.data.set(px.subarray((SIZE - 1 - y) * row, (SIZE - y) * row), y * row);
    pen.putImageData(img, 0, 0);
    had.set(key, url = c.toDataURL()); return url;
  };
}
