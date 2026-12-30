import { BoxGeometry, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { NIGHT_HOUR } from '@/lib/daylight';
import { createBall } from './ball';
import { createGround, createLine, floorGrain, lineMaterial } from './floor';
import { createLights } from './lights';
import { MODELS } from './models';
import { solid } from './parts';
import type { SceneType } from './sceneTypes';
import { createStage, orbit, PHONE_WIDTH, type StageOptions } from './stage';

const CAMERA = { angle: 0.72, up: 0.5, target: new Vector3(0, 0.6, 0) };
/** The space goes a little up, to leave room for the title. More on a phone, where the title is closer. */
const shiftOf = (width: number) => (width < PHONE_WIDTH ? 0.1 : 0.05);

const easeInOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const clamp01 = (value: number) => Math.max(0, Math.min(1, value));

/** One type of space, lit as at the chosen hour. */
export function createSpaceScene(type: SceneType, options: StageOptions) {
  const model = MODELS[type];
  const stage = createStage(options);
  const { scene, camera, still } = stage;

  const { ground, material: groundMaterial } = createGround();
  const floor = new Mesh(
    new BoxGeometry(model.width + 0.3, 0.08, model.length + 0.3),
    new MeshStandardMaterial({ color: model.floor, map: floorGrain(), roughness: 0.75 }),
  );
  floor.position.y = -0.04;
  const surround = new Mesh(new BoxGeometry(model.width + 4, 0.06, model.length + 4), solid(model.surround, 0.9));
  surround.position.y = -0.05;
  floor.receiveShadow = surround.receiveShadow = true;
  const paint = lineMaterial(model);
  const lines = model.lines.map((line) => createLine(line, model.lineWidth, paint));
  scene.add(ground, floor, surround, ...lines);

  const { structure, warmLight } = model.build();
  if (warmLight) structure.add(warmLight);
  scene.add(structure);
  const lights = createLights(scene, model, groundMaterial, warmLight, stage.isPhone);
  const ball = model.ball && createBall(model, model.ball);
  if (ball) {
    scene.add(ball.group);
    if (!still) ball.start();
  }

  // What changes from one frame to the next
  let targetHour = NIGHT_HOUR;
  let hour = NIGHT_HOUR;
  let distance = model.distance * 1.9;
  let angle = CAMERA.angle;
  let frozenShadows = false;

  stage.start({
    step({ dt, seconds, ease }) {
      // The floor opens, the lines are drawn and the structure rises
      const opening = Math.max(0.001, easeInOut(clamp01(seconds / 0.9)));
      for (const mesh of [floor, surround]) mesh.scale.set(opening, 1, opening);
      lines.forEach((line, i) => {
        const drawn = easeInOut(clamp01((seconds - 0.6 - i * 0.07) / 0.6));
        line.visible = drawn > 0;
        line.scale.x = Math.max(0.001, drawn);
      });
      structure.scale.y = Math.max(0.001, easeInOut(clamp01((seconds - 0.9) / 0.9)));

      hour += (targetHour - hour) * ease(3);
      if (!still) ball?.step(dt);

      const { width, height } = stage.size();
      camera.setViewOffset(width, height, 0, shiftOf(width) * height, width, height);
      angle += (CAMERA.angle + stage.turn() - angle) * ease(2.6);
      distance += (model.distance * Math.max(1.1, (1.5 * height) / width) - distance) * ease(1.8);
      const around = angle + stage.sway.x * 0.2;
      orbit(camera, CAMERA.target, around, CAMERA.up + stage.sway.y * 0.08, distance);
      lights.step(hour, seconds, around, ease, frozenShadows);
    },
    tap: (point) => { if (!still) ball?.hit(point); },
    getLighter: () => { frozenShadows = true; },
  });

  return {
    setHour(next: number) {
      targetHour = next;
      stage.wake();
    },
    /** Hits the ball to the other side. */
    hit() {
      if (!still) ball?.hit();
    },
    dispose: stage.dispose,
  };
}
