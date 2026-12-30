import { describe, expect, it } from 'vitest';
import { boundsOf, CLUB, zoneAt, zonesOf } from './clubPlan';

describe('the plan of the club', () => {
  it('finds what is at a point, and nothing on the path', () => {
    expect(zoneAt(-22, -14)?.type).toBe('cancha_padel');
    expect(zoneAt(0, 12)?.type).toBe('quincho');
    expect(zoneAt(30, 20)?.type).toBe('shops');
    expect(zoneAt(0, 1)).toBeUndefined();
    expect(zoneAt(0, 1, 5)).toBeDefined();
  });

  it('has no two spaces over each other', () => {
    CLUB.forEach((a, i) => CLUB.slice(i + 1).forEach((b) => {
      const apart = Math.abs(a.x - b.x) >= (a.width + b.width) / 2 || Math.abs(a.z - b.z) >= (a.length + b.length) / 2;
      expect(apart).toBe(true);
    }));
  });

  it('measures the rectangle of some zones', () => {
    const { x, z, width, length } = boundsOf(zonesOf('cancha_padel'));
    expect(x).toBeCloseTo(0);
    expect(z).toBeCloseTo(-14);
    expect(width).toBeCloseTo(57.8);
    expect(length).toBeCloseTo(23.4);
  });
});
