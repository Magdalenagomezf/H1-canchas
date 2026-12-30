import {
  AdditiveBlending, BoxGeometry, Color, CylinderGeometry, DirectionalLight, DoubleSide, Fog, Group, HemisphereLight,
  Mesh, MeshBasicMaterial, PlaneGeometry, SpotLight, type MeshStandardMaterial, type PointLight, type Scene,
} from 'three';
import { daylightAt, LIGHTS_ON_HOUR } from '@/lib/daylight';
import type { Model } from './models';
import { drawTexture, solid } from './parts';

const NIGHT = new Color(0x04060c);
const DUSK = new Color(0x241d42);
const DAY = new Color(0x14305e);
const TOWER_HEIGHT = 9;
const CORNERS = [[1, -1], [-1, 1], [-1, -1], [1, 1]];

/** Sky, sun and the four light towers, all following the hour. */
export function createLights(
  scene: Scene, model: Model, ground: MeshStandardMaterial, warmLight: PointLight | undefined, light: boolean,
) {
  const sky = new Color();
  scene.background = sky;
  const fog = new Fog(NIGHT, 130, 320);
  scene.fog = fog;

  const ambient = new HemisphereLight(0x8fa8e0, 0x10131c, 0.3);
  const sun = new DirectionalLight(0xffffff, 0);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(light ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, far: 90 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.04;
  // Drawn once even if off: the floor reads every shadow map, and one never drawn is an error
  sun.shadow.needsUpdate = true;
  scene.add(ambient, sun);

  const metal = solid(0x15181f, 0.45, 0.6);
  const fade = drawTexture(64, (ctx, size) => {
    const gradient = ctx.createLinearGradient(0, 0, 0, size);
    gradient.addColorStop(0, '#fff');
    gradient.addColorStop(0.5, '#333');
    gradient.addColorStop(1, '#000');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
  });

  const towers = CORNERS.map(([cornerX, cornerZ], i) => {
    const lamp = new MeshBasicMaterial({ color: 0x000000 });
    const haze = new MeshBasicMaterial({
      color: 0x9db8ff, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, side: DoubleSide,
      alphaMap: fade,
    });
    const visible = new Group();
    const pole = new Mesh(new BoxGeometry(0.16, TOWER_HEIGHT, 0.16), metal);
    pole.position.y = TOWER_HEIGHT / 2;
    const head = new Group();
    head.position.y = TOWER_HEIGHT;
    head.add(new Mesh(new BoxGeometry(1.5, 0.62, 0.16), metal));
    for (const x of [-0.5, 0, 0.5]) {
      for (const y of [-0.14, 0.14]) {
        const bulb = new Mesh(new PlaneGeometry(0.4, 0.22), lamp);
        bulb.position.set(x, y, 0.1);
        head.add(bulb);
      }
    }
    const beam = new Mesh(new CylinderGeometry(0.5, 4.6, 11, 28, 1, true), haze);
    beam.geometry.translate(0, -5.5, 0);
    beam.rotation.x = -Math.PI / 2;
    head.add(beam);
    visible.add(pole, head);

    const spot = new SpotLight(0xdfe8ff, 0, 0, 0.75, 0.6, 0);
    spot.position.y = TOWER_HEIGHT;
    if (i < 2) {
      spot.castShadow = true;
      spot.shadow.mapSize.setScalar(light ? 512 : 1024);
      spot.shadow.bias = -0.0006;
      spot.shadow.normalBias = 0.03;
      spot.shadow.needsUpdate = true;
    }
    const tower = new Group();
    tower.add(visible, spot);
    tower.position.set(cornerX * (model.width / 2 + 3.4), 0, cornerZ * (model.length / 2 + 0.5));
    scene.add(tower, spot.target);
    head.lookAt(0, 0, 0);
    return { tower, visible, lamp, haze, spot, on: 0 };
  });

  return {
    /** `ease` turns a speed into how much to move in this frame; `seconds` since the scene started. */
    step(hour: number, seconds: number, cameraAngle: number, ease: (speed: number) => number, frozenShadows: boolean) {
      const { day, dusk } = daylightAt(hour);
      sky.copy(NIGHT).lerp(DAY, day).lerp(DUSK, dusk * 0.75);
      fog.color.copy(sky);
      ground.color.setRGB(0.008 + 0.002 * day, 0.011 + 0.012 * day, 0.019 + 0.05 * day);
      ambient.intensity = 0.28 + 1.2 * day + 0.35 * dusk;
      sun.intensity = 2.6 * day + 0.9 * dusk;
      sun.color.setRGB(1, 0.96 - 0.32 * dusk, 0.88 - 0.5 * dusk);
      sun.shadow.autoUpdate = !frozenShadows && sun.intensity > 0.01;
      const angle = ((hour - 12) / 8) * 1.25;
      sun.position.set(Math.sin(angle) * 34, Math.max(5, Math.cos(angle) * 38), 14);
      if (warmLight) warmLight.intensity = 26 * (1 - day * 0.7);

      towers.forEach((tower, i) => {
        // One after the other when the scene opens
        const target = hour >= LIGHTS_ON_HOUR && seconds > 0.5 + i * 0.38 ? 1 : 0;
        tower.on += (target - tower.on) * ease(target ? 6 : 5);
        tower.spot.intensity = tower.on * model.towerLight;
        tower.spot.shadow.autoUpdate = !frozenShadows && tower.on > 0.01;
        tower.lamp.color.setScalar(0.05 + tower.on * 2.5);
        tower.haze.opacity = tower.on * 0.1 * (1 - day);
        // The tower between the camera and the court still lights it, but is not drawn
        const { x, z } = tower.tower.position;
        tower.visible.visible = x * Math.sin(cameraAngle) + z * Math.cos(cameraAngle) <= model.length * 0.3;
      });
    },
  };
}
