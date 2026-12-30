import {
  BoxGeometry, CanvasTexture, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry,
  RepeatWrapping, type BufferGeometry, type Material,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** A square texture drawn with code, so the scene downloads no images. */
export function drawTexture(size: number, draw: (ctx: CanvasRenderingContext2D, size: number) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  draw(canvas.getContext('2d')!, size);
  const texture = new CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

export const solid = (color: number, roughness = 0.7, metalness = 0) =>
  new MeshStandardMaterial({ color, roughness, metalness });

/** One mesh cell, repeated by the planes that use it (see `Parts.net`). */
export function netMaterial(color = 0xffffff, thickness = 7, opacity = 0.75) {
  const cell = drawTexture(64, (ctx, size) => {
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = thickness;
    ctx.strokeRect(0, 0, size, size);
  });
  return new MeshBasicMaterial({ alphaMap: cell, color, transparent: true, opacity, side: DoubleSide, depthWrite: false });
}

/** Collects the pieces of a structure and joins those of the same material: far less work for the graphics card. */
export class Parts {
  private readonly pieces = new Map<Material, BufferGeometry[]>();

  add(material: Material, geometry: BufferGeometry, x: number, y: number, z: number) {
    geometry.translate(x, y, z);
    this.pieces.set(material, [...(this.pieces.get(material) ?? []), geometry]);
  }

  box(material: Material, width: number, height: number, depth: number, x: number, y: number, z: number) {
    this.add(material, new BoxGeometry(width, height, depth), x, y, z);
  }

  /** A post standing on the floor. */
  post(material: Material, x: number, z: number, height: number, side = 0.09) {
    this.box(material, side, height, side, x, height / 2, z);
  }

  /** A vertical sheet facing the length of the court or, with `sideways`, its width. */
  sheet(material: Material, width: number, height: number, x: number, y: number, z: number, sideways = false) {
    const geometry = new PlaneGeometry(width, height);
    if (sideways) geometry.rotateY(Math.PI / 2);
    this.add(material, geometry, x, y, z);
  }

  /** A sheet of mesh with cells of `cell` metres. */
  net(material: Material, width: number, height: number, cell: number, x: number, y: number, z: number, sideways = false) {
    const geometry = new PlaneGeometry(width, height);
    const uv = geometry.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * width) / cell, (uv.getY(i) * height) / cell);
    if (sideways) geometry.rotateY(Math.PI / 2);
    this.add(material, geometry, x, y, z);
  }

  build(): Group {
    const group = new Group();
    this.pieces.forEach((geometries, material) => {
      const mesh = new Mesh(mergeGeometries(geometries), material);
      geometries.forEach((geometry) => geometry.dispose());
      mesh.castShadow = mesh.receiveShadow = !material.transparent;
      group.add(mesh);
    });
    return group;
  }
}
