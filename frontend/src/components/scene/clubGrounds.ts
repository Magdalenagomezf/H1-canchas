import {
  BoxGeometry, Color, Group, IcosahedronGeometry, MeshBasicMaterial, PlaneGeometry, PointLight, SphereGeometry,
} from 'three';
import { zoneAt, zonesOf } from './clubPlan';
import { Parts, solid } from './parts';

const SHOPS_WIDTH = 30;
const TREES = [
  [-33, -22], [-34, -8], [-33, 4], [-29, 14], [-31, 24], [-24, 20], [34, -23], [36, -12], [43, -18], [45, -6],
  [11, 13], [10, 21], [-20, -31], [4, -31], [24, -31], [50, 28],
];

/** Two rows of shops with their windows lit, facing the walk between them. */
export function createShops() {
  const group = new Group();
  const parts = new Parts();
  const dark = solid(0x15181f, 0.45, 0.6);
  const edge = new MeshBasicMaterial({ color: 0xffe2b8 });
  const glass = new MeshBasicMaterial({ color: 0xffd3a0 });
  parts.box(solid(0x1a1c24, 0.8), SHOPS_WIDTH, 3.6, 6, 0, 1.8, 0);
  parts.box(solid(0x2b3040, 0.8), SHOPS_WIDTH + 0.6, 0.3, 6.6, 0, 3.7, 0);
  parts.box(edge, SHOPS_WIDTH + 0.6, 0.14, 0.14, 0, 3.62, 3.36);
  for (let x = -SHOPS_WIDTH / 2 + 6; x < SHOPS_WIDTH / 2; x += 6) parts.box(dark, 0.12, 0.5, 6.4, x, 3.9, 0);
  for (let x = -SHOPS_WIDTH / 2 + 1.7; x < SHOPS_WIDTH / 2 - 1; x += 2.6) {
    parts.add(glass, new PlaneGeometry(2, 2.4), x, 1.5, 3.03);
  }
  const row = parts.build();

  const [back, front] = zonesOf('shops');
  const facing = row.clone();
  row.position.set(back.x, 0, back.z);
  facing.position.set(front.x, 0, front.z);
  facing.rotation.y = Math.PI;
  const walk = new Parts();
  walk.add(solid(0x343845, 0.85), new BoxGeometry(back.width, 0.04, front.z - back.z - 6), back.x, -0.03, (back.z + front.z) / 2);
  group.add(row, facing, walk.build());
  // One row of lights is enough for the whole walk
  for (const x of [-10, 0, 10]) {
    const light = new PointLight(0xffb870, 120, 18, 1.5);
    light.position.set(back.x + x, 2.6, back.z + 6);
    group.add(light);
  }
  return group;
}

/**
 * Trees and the little lights of the path. `nearby` holds the trees that would cover the
 * quincho when the camera looks at it from `angle`.
 */
export function createGarden(quincho: { x: number; z: number }, angle: number) {
  const rest = new Parts();
  const nearby = new Parts();
  const leaves = solid(0x1d3a22, 0.95);
  const trunk = solid(0x33241a);
  TREES.forEach(([x, z], i) => {
    const isInFront = (x - quincho.x) * Math.sin(angle) + (z - quincho.z) * Math.cos(angle) > 0;
    const parts = isInFront ? nearby : rest;
    parts.box(trunk, 0.25, 2.4, 0.25, x, 1.2, z);
    parts.add(leaves, new IcosahedronGeometry(1.6 + (i % 3) * 0.45, 1), x, 3.6, z);
  });
  const bulb = new MeshBasicMaterial({ color: new Color(0xffe2b8) });
  for (let x = -28; x <= 46; x += 5) {
    for (const z of [-1.6, 3.4]) if (!zoneAt(x, z, 0.2)) rest.add(bulb, new SphereGeometry(0.13, 8, 6), x, 0.3, z);
  }
  return { rest: rest.build(), nearby: nearby.build() };
}
