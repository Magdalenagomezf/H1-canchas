import {
  CapsuleGeometry, CircleGeometry, CylinderGeometry, Group, Mesh, MeshBasicMaterial, SphereGeometry, Sprite,
  SpriteMaterial, type MeshStandardMaterial,
} from 'three';
import { drawTexture, solid } from './parts';

/** The people of the club, made of a few simple shapes they all share. */
export function createPeople() {
  const skin = solid(0xb98a6a, 0.8);
  const clothes = [solid(0xf1f3f8, 0.8), solid(0x7587b2, 0.8)];
  const trousers = solid(0x10172b, 0.9);
  const racket = solid(0x15181f, 0.45, 0.6);
  const shade = new MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.42, depthWrite: false });
  const body = new CapsuleGeometry(0.27, 0.62, 4, 10);
  const legs = new CapsuleGeometry(0.2, 0.5, 3, 8);
  const head = new SphereGeometry(0.19, 14, 10);
  const spot = new CircleGeometry(0.5, 18).rotateX(-Math.PI / 2);
  const paddle = new CylinderGeometry(0.19, 0.19, 0.04, 16).rotateX(Math.PI / 2);

  const piece = (geometry: Mesh['geometry'], material: MeshStandardMaterial | MeshBasicMaterial, x: number, y: number) => {
    const mesh = new Mesh(geometry, material);
    mesh.position.set(x, y, 0);
    return mesh;
  };
  const person = (team: number, x: number, z: number, sitting = false) => {
    const group = new Group();
    group.position.set(x, 0, z);
    group.add(piece(body, clothes[team], 0, sitting ? 0.95 : 1.1), piece(head, skin, 0, sitting ? 1.6 : 1.78));
    if (!sitting) group.add(piece(legs, trousers, 0, 0.45), piece(spot, shade, 0, 0.03));
    return group;
  };
  return {
    person,
    player(team: number, x: number, z: number) {
      const group = person(team, x, z);
      group.add(piece(paddle, racket, 0.5, 1.15));
      return group;
    },
  };
}

type People = ReturnType<typeof createPeople>;

/** A doubles match: the ball crosses the net and the closest player goes for it. */
export function createMatch(people: People, index: number) {
  const group = new Group();
  const players = [[-2.3, 6.2], [2.3, 6.2], [-2.3, -6.2], [2.3, -6.2]].map(([x, z]) => {
    const figure = people.player(z > 0 ? 0 : 1, x, z);
    if (z < 0) figure.rotation.y = Math.PI;
    return { figure, x, z };
  });
  const ball = new Mesh(new SphereGeometry(0.17, 16, 12), new MeshBasicMaterial({ color: 0xe4f03c }));
  group.add(ball, ...players.map((player) => player.figure));

  // Each court plays at its own pace
  const flightSeconds = 1.15 + index * 0.09;
  let progress = index * 0.2;
  let from = { x: 1.8, z: 5.6 };
  let to = { x: -2, z: -5.4 };
  let clock = index;

  return {
    group,
    step(dt: number) {
      clock += dt;
      progress += dt / flightSeconds;
      if (progress >= 1) {
        progress %= 1;
        from = to;
        to = { x: (Math.random() - 0.5) * 7.4, z: -Math.sign(from.z) * (4 + Math.random() * 4) };
      }
      ball.position.set(
        from.x + (to.x - from.x) * progress,
        1.1 + Math.sin(progress * Math.PI) * 2.1,
        from.z + (to.z - from.z) * progress,
      );
      const side = Math.sign(to.z);
      const receiver = players
        .filter((player) => Math.sign(player.z) === side)
        .sort((a, b) => Math.abs(a.x - to.x) - Math.abs(b.x - to.x))[0];
      for (const player of players) {
        const goes = player === receiver;
        const x = goes ? to.x - 0.45 * side : player.x;
        const z = goes ? to.z + side * 0.3 : player.z;
        const { position } = player.figure;
        const move = 1 - Math.exp(-dt * (goes ? 4.2 : 2));
        position.x += (x - position.x) * move;
        position.z += (z - position.z) * move;
        position.y = Math.abs(Math.sin(clock * 9 + player.x)) * 0.05;
      }
    },
  };
}

const PUFFS = 7;

/** The smoke of the grill, always going up. */
export function createSmoke() {
  const group = new Group();
  const map = drawTexture(64, (ctx, size) => {
    const half = size / 2;
    const gradient = ctx.createRadialGradient(half, half, 2, half, half, half);
    gradient.addColorStop(0, 'rgba(200,205,220,.5)');
    gradient.addColorStop(1, 'rgba(200,205,220,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
  });
  const puffs = Array.from({ length: PUFFS }, () => {
    const puff = new Sprite(new SpriteMaterial({ map, transparent: true, depthWrite: false }));
    group.add(puff);
    return puff;
  });
  let clock = 0;
  const step = (dt: number) => {
    clock += dt;
    puffs.forEach((puff, i) => {
      const rise = (i / PUFFS + clock * 0.11) % 1;
      puff.position.set(-1.4 + rise * 1.3, 3.3 + rise * 4.2, -5.1);
      puff.scale.setScalar(0.7 + rise * 2.6);
      puff.material.opacity = 0.34 * (1 - rise) * Math.min(1, rise * 6);
    });
  };
  step(0);
  return { group, step };
}
