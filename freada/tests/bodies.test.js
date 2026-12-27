import { describe, it, expect } from 'vitest';
import { Box3 } from 'three';
import { CARS } from '../src/cars.js';
import { BODIES, buildCar } from '../src/bodies.js';

describe('carrocerias', () => {
  for (const c of CARS) it(`${c.id}: tem forma própria, medidas de carro e malha válida`, () => {
    expect(BODIES[c.id]).toBeTruthy();
    const car = buildCar(c.id, c.color), box = new Box3().setFromObject(car.group);
    let tris = 0;
    car.group.traverse((/** @type {any} */ m) => {
      if (!m.isMesh) return;
      const p = m.geometry.attributes.position.array, n = m.geometry.attributes.normal.array;
      expect(p.every(Number.isFinite) && n.every(Number.isFinite)).toBe(true);
      tris += (m.geometry.index ? m.geometry.index.count : p.length / 3) / 3;
    });
    expect(tris).toBeLessThan(26000);
    expect(box.max.x - box.min.x).toBeGreaterThan(3.5); expect(box.max.x - box.min.x).toBeLessThan(5);
    expect(box.max.z - box.min.z).toBeLessThan(2.4);
    expect(box.min.y).toBeGreaterThan(-0.02); expect(box.max.y).toBeLessThan(1.75);
  });
  it('a roda gira pela distância andada, uma volta por circunferência', () => {
    const car = buildCar('gol', 0xffffff), hub = car.group.children[1], spin = hub.children[0].children[0];
    const turn = 2 * Math.PI * car.spec.r;
    for (let i = 0; i < 8; i++) car.roll(turn / 8, 0.2);
    expect(Math.abs(Math.sin(spin.rotation.z))).toBeLessThan(1e-6);
    car.roll(turn / 4, 0.2);
    expect(Math.abs(spin.rotation.z)).toBeCloseTo(Math.PI / 2, 5);
    expect(car.group.children[4].rotation.y).toBeCloseTo(0.2);
    expect(hub.rotation.y).toBe(0);
  });
});
