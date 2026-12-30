import { DoubleSide, MeshBasicMaterial, MeshStandardMaterial, PointLight, SphereGeometry, type Group } from 'three';
import type { SceneType } from './sceneTypes';
import { netMaterial, Parts, solid } from './parts';

/** From one end to the other, in metres: x1, z1, x2, z2. */
export type Line = [number, number, number, number];

export interface Model {
  width: number;
  length: number;
  floor: number;
  /** The strip of ground around the floor. */
  surround: number;
  /** How far the camera is, in metres. */
  distance: number;
  lines: Line[];
  lineColor: number;
  lineWidth: number;
  /** How strong the four light towers are. */
  towerLight: number;
  ball?: { radius: number; color: number };
  build: () => { structure: Group; warmLight?: PointLight };
}

const outline = (width: number, length: number): Line[] => {
  const [x, z] = [width / 2, length / 2];
  return [[-x, -z, x, -z], [x, -z, x, z], [x, z, -x, z], [-x, z, -x, -z]];
};

const dark = () => solid(0x15181f, 0.45, 0.6);

/** 20 by 10 metres, with glass at the back, mesh on the sides and a net in the middle. */
const padel: Model = {
  width: 10,
  length: 20,
  floor: 0x2450c0,
  surround: 0x1b2e5a,
  distance: 29,
  lines: [...outline(10, 20), [-5, -6.95, 5, -6.95], [-5, 6.95, 5, 6.95], [0, -6.95, 0, 6.95]],
  lineColor: 0xffffff,
  lineWidth: 0.08,
  towerLight: 1.75,
  ball: { radius: 0.2, color: 0xe4f03c },
  build: () => {
    const parts = new Parts();
    const metal = dark();
    const fence = netMaterial(0x8c96ad, 8, 0.5);
    const glass = new MeshStandardMaterial({
      color: 0xa9c4ff, transparent: true, opacity: 0.13, roughness: 0.05, metalness: 0.3, side: DoubleSide, depthWrite: false,
    });
    parts.net(netMaterial(), 10, 0.9, 0.14, 0, 0.45, 0);
    parts.box(solid(0xf2f4f8, 0.5), 10, 0.07, 0.04, 0, 0.9, 0);
    for (const end of [-1, 1]) {
      const z = end * 10;
      parts.sheet(glass, 10, 3, 0, 1.5, z);
      parts.net(fence, 10, 1, 0.167, 0, 3.5, z);
      parts.box(metal, 10, 0.08, 0.08, 0, 4, z);
      parts.box(metal, 10, 0.06, 0.06, 0, 3, z);
      for (let x = -5; x <= 5; x += 2) parts.post(metal, x, z, 4);
      for (const side of [-1, 1]) {
        const x = side * 5;
        parts.sheet(glass, 4, 3, x, 1.5, end * 8, true);
        parts.net(fence, 5.2, 3, 0.167, x, 1.5, end * 3.4, true);
        parts.box(metal, 0.07, 0.07, 9.2, x, 3, end * 5.4);
        for (const post of [1, 3.4, 6, 8]) parts.post(metal, x, end * post, 3);
      }
    }
    return { structure: parts.build() };
  },
};

/** An open roof of wooden beams with a long table and the grill at the back. */
const quincho: Model = {
  width: 8,
  length: 12,
  floor: 0x7d7f86,
  surround: 0x26401f,
  distance: 21,
  // The joints of the floor
  lines: [...outline(8, 12), [-8 / 6, -6, -8 / 6, 6], [8 / 6, -6, 8 / 6, 6], [-4, -3, 4, -3], [-4, 0, 4, 0], [-4, 3, 4, 3]],
  lineColor: 0x4b4d55,
  lineWidth: 0.035,
  towerLight: 0.8,
  build: () => {
    const parts = new Parts();
    const metal = dark();
    const wood = solid(0x8a5a34, 0.6);
    const bulb = new MeshBasicMaterial({ color: 0xffd9a0 });
    for (const x of [-3.8, 3.8]) {
      for (const z of [-5.6, 0, 5.6]) parts.post(metal, x, z, 3, 0.18);
      parts.box(metal, 0.16, 0.26, 11.6, x, 3.05, 0);
    }
    for (let i = 0; i < 22; i++) parts.box(wood, 7.9, 0.16, 0.07, 0, 3.24, -5.6 + i * 0.533);
    // Table and benches
    parts.box(wood, 1.3, 0.09, 5.6, 0.6, 0.78, 1);
    for (const z of [-1.2, 3.2]) parts.box(metal, 1, 0.76, 0.09, 0.6, 0.38, z);
    for (const x of [-0.55, 1.75]) {
      parts.box(wood, 0.38, 0.07, 5.2, x, 0.46, 1);
      for (const z of [-1, 3]) parts.box(metal, 0.3, 0.45, 0.07, x, 0.22, z);
    }
    // Grill
    parts.box(solid(0x6d7079, 0.9), 5.4, 0.95, 0.8, -0.6, 0.47, -5.1);
    parts.box(metal, 1.7, 1.1, 0.75, -1.4, 1.95, -5.1);
    parts.box(metal, 0.5, 0.8, 0.4, -1.4, 2.8, -5.1);
    parts.box(new MeshBasicMaterial({ color: 0xff7a30 }), 1.5, 0.06, 0.4, -1.4, 0.97, -4.95);
    // Lamps over the table
    for (const z of [-0.6, 1, 2.6]) {
      parts.box(metal, 0.02, 0.9, 0.02, 0.6, 2.75, z);
      parts.add(bulb, new SphereGeometry(0.16, 16, 12), 0.6, 2.25, z);
    }
    const warmLight = new PointLight(0xffa050, 0, 14, 1.4);
    warmLight.position.set(0.6, 2.1, 1);
    return { structure: parts.build(), warmLight };
  },
};

export const MODELS: Record<SceneType, Model> = { cancha_padel: padel, quincho };
