import {
  BoxGeometry, Color, Fog, Group, HemisphereLight, Mesh, MeshBasicMaterial, MeshStandardMaterial, SpotLight, Vector3,
  type PointLight,
} from 'three';
import { createMatch, createPeople, createSmoke } from './clubLife';
import { createGarden, createShops } from './clubGrounds';
import { boundsOf, CLUB, zoneAt, zonesOf } from './clubPlan';
import { createGround, createLine, floorGrain, lineMaterial } from './floor';
import { MODELS, type Model } from './models';
import { Parts, solid } from './parts';
import type { SceneType } from './sceneTypes';
import { createStage, orbit, PHONE_WIDTH, type StageOptions } from './stage';

const NIGHT = 0x04060c;
/** Half the angle of the camera. */
const HALF_VIEW = Math.tan((17 * Math.PI) / 180);
const QUINCHO_ANGLE = 0.55;

interface View {
  x: number;
  z: number;
  angle: number;
  up: number;
  distance: number;
  /** How much the image moves, as a part of its size, to leave room for the texts. */
  shiftX: number;
  shiftY: number;
}

/** How far the camera has to be for a zone to fill a part of the width and height of the screen. */
function distanceFor(
  { width, length }: { width: number; length: number }, angle: number, up: number, ratio: number, partX: number, partY: number,
) {
  const across = width * Math.cos(angle) + length * Math.sin(angle);
  const tall = (length * Math.cos(angle) + width * Math.sin(angle)) * Math.sin(up);
  return Math.max(tall / (2 * HALF_VIEW * partY), across / (2 * HALF_VIEW * ratio * partX)) + length * 0.22;
}

const ALL = boundsOf(CLUB);
const COURTS = boundsOf(zonesOf('cancha_padel'));
const [QUINCHO] = zonesOf('quincho');

function viewOf(chosen: SceneType | null, width: number, height: number): View {
  const isPhone = width < PHONE_WIDTH;
  const ratio = width / height;
  if (chosen === 'cancha_padel') {
    const [angle, up] = [0.3, isPhone ? 0.95 : 0.72];
    const distance = distanceFor(COURTS, angle, up, ratio, isPhone ? 1 : 0.86, isPhone ? 0.6 : 0.76);
    return { x: COURTS.x, z: COURTS.z + 2, angle, up, distance, shiftX: 0, shiftY: isPhone ? 0.14 : 0.1 };
  }
  if (chosen === 'quincho') {
    const distance = MODELS.quincho.distance * (isPhone ? 1.45 / Math.max(0.55, ratio * 1.25) : 1.12);
    return {
      x: QUINCHO.x, z: QUINCHO.z, angle: QUINCHO_ANGLE, up: 0.46, distance, shiftX: 0, shiftY: isPhone ? 0.16 : 0.12,
    };
  }
  const [angle, up] = [0.24, isPhone ? 0.98 : 0.74];
  const distance = distanceFor(ALL, angle, up, ratio, isPhone ? 1.14 : 0.86, isPhone ? 0.58 : 0.72);
  return {
    x: ALL.x, z: ALL.z + 3, angle, up, distance, shiftX: isPhone ? 0 : -0.15, shiftY: isPhone ? 0.15 : 0.1,
  };
}

/** One court or quincho with its floor, its light and its people. */
function createZone(type: SceneType, model: Model, structure: Group, grain: MeshStandardMaterial['map'], isPhone: boolean) {
  const group = new Group();
  group.add(structure.clone());
  const floorMaterial = new MeshStandardMaterial({ color: model.floor, map: grain, roughness: 0.75 });
  const floor = new Mesh(new BoxGeometry(model.width + 0.3, 0.08, model.length + 0.3), floorMaterial);
  floor.position.y = -0.03;
  const surround = new Mesh(new BoxGeometry(model.width + 3.4, 0.06, model.length + 3.4), solid(model.surround, 0.9));
  surround.position.y = -0.05;
  floor.receiveShadow = surround.receiveShadow = true;
  const paint = lineMaterial(model);
  const width = type === 'cancha_padel' ? 0.13 : 0.04; // thicker than real: it is seen from far away
  for (const line of model.lines) {
    const mesh = createLine(line, width, paint);
    mesh.position.y = 0.02;
    group.add(mesh);
  }

  const light = new SpotLight(0xdfe8ff, 0, 0, Math.atan((model.length / 2 + 4) / 17), 0.45, 0);
  light.position.set(4, 17, 3);
  light.castShadow = true;
  light.shadow.mapSize.setScalar(isPhone ? 512 : 1024);
  light.shadow.bias = -0.0008;
  light.shadow.normalBias = 0.03;
  // Nothing that casts a shadow moves: they are drawn only once
  light.shadow.autoUpdate = false;
  light.shadow.needsUpdate = true;
  group.add(floor, surround, light, light.target);

  const lamp = new MeshBasicMaterial({ color: 0x000000 });
  if (type === 'cancha_padel') {
    const parts = new Parts();
    const metal = solid(0x15181f, 0.45, 0.6);
    for (const side of [-1, 1]) {
      parts.post(metal, side * 5.7, 0, 6.4, 0.12);
      parts.box(metal, 0.3, 0.22, 1.5, side * 5.5, 6.4, 0);
      parts.box(lamp, 0.26, 0.02, 1.3, side * 5.5, 6.27, 0);
    }
    group.add(parts.build());
  }

  const fullColor = new Color(model.floor);
  const litColor = new Color();
  let warmLight: PointLight | undefined;
  group.traverse((object) => { if ('isPointLight' in object) warmLight = object as PointLight; });
  let on = 0;
  return {
    type,
    group,
    /** Goes towards a level of light: 0 is off and 1 on. */
    step(level: number, ease: (speed: number) => number) {
      on += (level - on) * ease(6);
      light.intensity = on * (type === 'cancha_padel' ? 2.6 : 1.6);
      if (warmLight) warmLight.intensity = 34 * on;
      lamp.color.setScalar(0.06 + on * 1.6);
      paint.emissiveIntensity = 0.05 + on * 0.35;
      floorMaterial.color.copy(litColor.copy(fullColor).multiplyScalar(0.4 + 0.6 * Math.min(1, on)));
    },
  };
}

/** The whole club at night. The camera flies to what the person chooses. */
export function createClubScene(options: StageOptions, onPick: (type: SceneType | null) => void) {
  const stage = createStage(options);
  const { scene, camera, still } = stage;
  scene.background = new Color(NIGHT);
  scene.fog = new Fog(NIGHT, 260, 620);
  const garden = createGarden(QUINCHO, QUINCHO_ANGLE);
  scene.add(new HemisphereLight(0x8fa8e0, 0x10131c, 0.7), createGround().ground, createShops(), garden.rest, garden.nearby);

  const people = createPeople();
  const grain = floorGrain();
  const moving: { step: (dt: number) => void }[] = [];
  const structures = Object.fromEntries(
    Object.entries(MODELS).map(([type, model]) => {
      const { structure, warmLight } = model.build();
      if (warmLight) structure.add(warmLight);
      return [type, structure];
    }),
  ) as Record<SceneType, Group>;

  const zones = CLUB.flatMap((place, i) => {
    if (place.type === 'shops') return [];
    const zone = createZone(place.type, MODELS[place.type], structures[place.type], grain, stage.isPhone);
    zone.group.position.set(place.x, 0, place.z);
    if (place.type === 'cancha_padel') {
      const match = createMatch(people, i);
      match.step(0);
      moving.push(match);
      zone.group.add(match.group);
    } else {
      const smoke = createSmoke();
      moving.push(smoke);
      const guests = [[-0.55, 0, 0], [-0.55, 1.7, 1], [1.75, -0.6, 1], [1.75, 1.1, 0], [1.75, 2.6, 1]];
      zone.group.add(smoke.group, people.person(0, -2.9, -3.9), ...guests.map(([x, z, team]) => people.person(team, x, z, true)));
    }
    scene.add(zone.group);
    return [zone];
  });

  let chosen: SceneType | null = null;
  let hovered: SceneType | null = null;
  const target = new Vector3();
  let view: View | null = null;

  const typeAt = ({ x, z }: Vector3) => {
    const type = zoneAt(x, z)?.type;
    return type && type !== 'shops' ? type : null;
  };
  const levelOf = (type: SceneType) => {
    if (chosen) return type === chosen ? 1 : 0.18;
    if (hovered) return type === hovered ? 1.15 : 0.32;
    return 1;
  };

  stage.start({
    step({ dt, seconds, ease }) {
      // The lights go on one space at a time
      zones.forEach((zone, i) => zone.step(seconds > 0.3 + i * 0.28 ? levelOf(zone.type) : 0, ease));
      if (!still) for (const thing of moving) thing.step(dt);

      const { width, height } = stage.size();
      const goal = viewOf(chosen, width, height);
      goal.angle += stage.turn() * 0.7;
      // It comes down from further away when the page opens
      view ??= still ? { ...goal } : { ...goal, angle: 0.7, up: 1.15, distance: goal.distance * 1.35 };
      const move = ease(seconds < 2.5 ? 1.5 : 2);
      for (const key of Object.keys(goal) as (keyof View)[]) view[key] += (goal[key] - view[key]) * move;
      camera.setViewOffset(width, height, view.shiftX * width, view.shiftY * height, width, height);
      orbit(
        camera, target.set(view.x, 0.6, view.z), view.angle + stage.sway.x * 0.13,
        Math.min(1.5, view.up + stage.sway.y * 0.05), view.distance,
      );
      garden.nearby.visible = chosen !== 'quincho';
    },
    tap: (point) => onPick(typeAt(point)),
    hover(point) {
      hovered = point && typeAt(point);
      return hovered !== null;
    },
  });

  return {
    /** Flies to a type of space or, with null, back to the whole club. */
    show(type: SceneType | null) {
      if (type === chosen) return;
      chosen = type;
      hovered = null;
      stage.resetTurn();
      stage.wake();
    },
    /** Lights up a type of space a little more than the rest. */
    highlight(type: SceneType | null) {
      hovered = type;
      stage.wake();
    },
    dispose: stage.dispose,
  };
}
