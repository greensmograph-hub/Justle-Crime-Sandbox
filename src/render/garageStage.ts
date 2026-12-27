import * as THREE from 'three';
import { SPECS } from '../game/carPhysics';
import type { Car } from '../game/traffic';
import type { CarModels } from './carModels';
import { CarView } from './cars';
import { garageLight, garageSet } from './garageSet';
import { uniforms, type PsxRenderer } from './psx';

/** The car being worked on, shown inside the garage set in place of the street. A scene of its own, with the city's paint and cars. */
export class GarageStage {
  private scene = new THREE.Scene(); readonly camera = new THREE.PerspectiveCamera(52, 1, 0.1, 60); private cars: CarView;
  constructor(material: THREE.Material, models: CarModels) {
    this.cars = new CarView(models); const set = new THREE.Mesh(garageSet(), material); set.frustumCulled = false; this.scene.add(set, this.cars.group);
  }
  /** `t` is how long it has been looked at. With a panel over the left of the screen the car stands to the right. */
  draw(psx: PsxRenderer, car: Car, t: number, panel: boolean) {
    const s = SPECS[car.kind], cam = this.camera, canvas = psx.gl.domElement;
    // Swings slowly about the back quarter, looking past the car to the bench.
    const a = 0.75 + Math.sin(t * 0.25) * 0.45, up = 0.3, far = Math.max(4.2, s.len + 0.9), cp = Math.cos(up);
    cam.aspect = canvas.width / canvas.height; cam.updateProjectionMatrix(); cam.rotation.order = 'YXZ';
    cam.position.set(Math.sin(a) * cp * far, 0.7 + Math.sin(up) * far, Math.cos(a) * cp * far); cam.rotation.set(panel ? -up : -up - 0.25, a + (panel ? 0.3 : 0), 0); cam.updateMatrixWorld();
    const shown = { ...car, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, speed: 0, steer: 0, mode: 'parked', alarm: 0, braking: false, reversing: false, cab: undefined } as Car;
    this.cars.update({ cars: [shown], decor: [], scrap: [], inside: null, tires: [], marks: [], puffs: [], clock: t, shown: null }, cam, 60, 0);
    const restore = garageLight(uniforms); psx.render(this.scene, cam); restore();
  }
}
