import { describe, expect, it } from 'vitest';
import { MAP_H, MAP_W } from '../engine/constants.ts';
import { LANDER_CX, LANDER_CY } from '../engine/world.ts';
import { Heights } from '../web/scene/terrain.ts';
import { MAP_PX, MAX_ZOOM, clampCamera, sectorName, type View } from '../web/view.ts';

const view = (zoom: number, camX: number, camY: number): View => ({ placing: null, hover: null, selected: null, zoom, camX, camY });

describe('camera', () => {
  it('stays on the map at every zoom', () => {
    for (const zoom of [0.2, 1, 2, 3.7, 50]) {
      const v = view(zoom, -500, 5000);
      clampCamera(v);
      expect(v.zoom).toBeGreaterThanOrEqual(1);
      expect(v.zoom).toBeLessThanOrEqual(MAX_ZOOM);
      expect(v.camX).toBe(0);
      expect(v.camY).toBeCloseTo(MAP_PX - MAP_PX / v.zoom);
    }
  });
});

describe('survey sectors', () => {
  it('are named by column letter and row number', () => {
    expect(sectorName(0, 0)).toBe('A1');
    expect(sectorName(8, 7)).toBe('B1');
    expect(sectorName(MAP_W - 1, MAP_H - 1)).toBe('F6');
  });
});

describe('terrain relief', () => {
  it('is the same for the same seed and differs between seeds', () => {
    const a = new Heights(3);
    const b = new Heights(3);
    const c = new Heights(4);
    expect(a.at(10.3, 31.7)).toBe(b.at(10.3, 31.7));
    expect(a.at(10.3, 31.7)).not.toBe(c.at(10.3, 31.7));
  });

  it('is gentle on the map, level at the lander, and walled in to the north', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const h = new Heights(seed);
      let slope = 0;
      for (let z = 0; z < MAP_H - 1; z++) for (let x = 0; x < MAP_W - 1; x++) slope = Math.max(slope, Math.abs(h.at(x + 1, z) - h.at(x, z)), Math.abs(h.at(x, z + 1) - h.at(x, z)));
      expect(slope).toBeLessThan(1);
      expect(Math.abs(h.at(LANDER_CX + 1, LANDER_CY) - h.at(LANDER_CX - 1, LANDER_CY))).toBeLessThan(0.1);
      expect(h.at(MAP_W / 2, -35)).toBeGreaterThan(2);
      expect(h.at(MAP_W / 2, MAP_H + 35)).toBeLessThan(-2);
    }
  });
});
