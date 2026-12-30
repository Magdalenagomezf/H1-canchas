import { BoxGeometry, Mesh, MeshStandardMaterial, PlaneGeometry } from 'three';
import type { Line, Model } from './models';
import { drawTexture, solid } from './parts';

/** The grain of the floors, so they do not look like plastic. */
export function floorGrain() {
  const grain = drawTexture(256, (ctx, size) => {
    ctx.fillStyle = '#e4e4e4';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 9000; i++) {
      const tone = 190 + Math.floor(Math.random() * 65);
      ctx.fillStyle = `rgb(${tone},${tone},${tone})`;
      ctx.fillRect(Math.random() * size, Math.random() * size, 2, 2);
    }
  });
  grain.repeat.set(7, 7);
  return grain;
}

export function createGround() {
  const material = solid(0x0d1017, 0.95);
  const ground = new Mesh(new PlaneGeometry(1200, 1200), material);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.06;
  ground.receiveShadow = true;
  return { ground, material };
}

export const lineMaterial = (model: Model) =>
  new MeshStandardMaterial({ color: model.lineColor, emissive: model.lineColor, emissiveIntensity: 0.22, roughness: 0.6 });

/** A painted line, lying from its first end so that it can be drawn by stretching it. */
export function createLine([x1, z1, x2, z2]: Line, width: number, material: MeshStandardMaterial) {
  const length = Math.hypot(x2 - x1, z2 - z1);
  const geometry = new BoxGeometry(length + width, 0.012, width);
  geometry.translate(length / 2, 0, 0);
  const line = new Mesh(geometry, material);
  line.position.set(x1, 0.008, z1);
  line.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
  line.receiveShadow = true;
  return line;
}
