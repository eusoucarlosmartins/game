import { describe, it, expect, afterEach } from 'vitest';
import { cam, view, setViewport, resetCamera, worldToScreen, screenToWorld, zoomAt, panBy } from '../src/camera.js';

afterEach(() => { view.tilt = false; });
describe('câmera da cidade', () => {
  for (const tilt of [false, true]) for (const [w, h] of [[414, 896], [896, 414], [1440, 900]]) {
    it(`o dedo acerta o ponto desenhado (${tilt ? '3D' : 'clássico'}, ${w}x${h})`, () => {
      view.tilt = tilt; setViewport(w, h, 2, 60, 90); resetCamera();
      for (const f of [1, 1.6, 2]) {
        zoomAt(w * 0.4, h * 0.5, f);
        for (const [x, y] of [[1, 2], [12.3, 7.7], [33, 19], [17, 11]]) {
          const s = worldToScreen(x, y), p = screenToWorld(s.x, s.y);
          expect(p.x).toBeCloseTo(x, 5); expect(p.y).toBeCloseTo(y, 5);
        }
      }
    });
  }
  it('a pinça mantém parado o ponto sob os dedos', () => {
    view.tilt = true; setViewport(414, 896, 3, 60, 90); resetCamera();
    const a = screenToWorld(200, 430); zoomAt(200, 430, 1.5); const b = screenToWorld(200, 430);
    expect(b.x).toBeCloseTo(a.x, 1); expect(b.y).toBeCloseTo(a.y, 1);
  });
  it('arrastar leva o mapa junto com o dedo', () => {
    view.tilt = true; setViewport(414, 896, 3, 60, 90); resetCamera(); zoomAt(200, 430, 2);
    const a = screenToWorld(200, 430); panBy(30, 40); const b = screenToWorld(230, 470);
    expect(b.x).toBeCloseTo(a.x, 0); expect(b.y).toBeCloseTo(a.y, 0); expect(cam.z).toBeGreaterThan(0);
  });
});
