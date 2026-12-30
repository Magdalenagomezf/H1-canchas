import type { SceneType } from './sceneTypes';

/** The club from above, in metres: x goes from left to right and z from the back to the front. */
export interface Zone {
  type: SceneType | 'shops';
  x: number;
  z: number;
  /** Ground it takes, surroundings included. */
  width: number;
  length: number;
}

const court = (x: number): Zone => ({ type: 'cancha_padel', x, z: -14, width: 13.4, length: 23.4 });
const quincho = (x: number): Zone => ({ type: 'quincho', x, z: 12, width: 11.4, length: 15.4 });
const shops = (z: number): Zone => ({ type: 'shops', x: 31.5, z, width: 32, length: 9 });

/** The courts in a row; across a path, the quinchos; to the right, two rows of shops facing each other. */
export const CLUB: Zone[] = [
  court(-22.2), court(-7.4), court(7.4), court(22.2), quincho(-14.8), quincho(0), shops(5.5), shops(20),
];

export const zonesOf = (type: Zone['type']) => CLUB.filter((zone) => zone.type === type);

export const zoneAt = (x: number, z: number, margin = 0) =>
  CLUB.find((zone) => Math.abs(x - zone.x) < zone.width / 2 + margin && Math.abs(z - zone.z) < zone.length / 2 + margin);

/** The rectangle that holds some zones. */
export function boundsOf(zones: Zone[]) {
  const left = Math.min(...zones.map((zone) => zone.x - zone.width / 2));
  const right = Math.max(...zones.map((zone) => zone.x + zone.width / 2));
  const back = Math.min(...zones.map((zone) => zone.z - zone.length / 2));
  const front = Math.max(...zones.map((zone) => zone.z + zone.length / 2));
  return { x: (left + right) / 2, z: (back + front) / 2, width: right - left, length: front - back };
}
