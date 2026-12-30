import {
  DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, RingGeometry, SphereGeometry, Vector3,
} from 'three';
import type { Model } from './models';

const GRAVITY = 9.8;
const RINGS = 5;
const RING_SECONDS = 0.7;
/** From the last bounce to the next shot. */
const PAUSE_SECONDS = 0.24;

/** The ball going from one side to the other, with a ring on the floor where it bounces. */
export function createBall({ width, length }: Model, { radius, color }: NonNullable<Model['ball']>) {
  const group = new Group();
  const ball = new Mesh(
    new SphereGeometry(radius, 28, 20),
    new MeshStandardMaterial({ color, roughness: 0.6, emissive: color, emissiveIntensity: 0.25 }),
  );
  ball.castShadow = true;
  ball.position.set(1.5, radius, 4);
  group.add(ball);

  const rings = Array.from({ length: RINGS }, () => {
    const mesh = new Mesh(
      new RingGeometry(0.86, 1, 48),
      new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, side: DoubleSide }),
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.02;
    group.add(mesh);
    return { mesh, age: RING_SECONDS };
  });

  const speed = new Vector3();
  const { position } = ball;
  let nextRing = 0;
  let bounces = 0;
  let pause = 0;
  // A shot asked for by the person is answered after its first bounce
  let asked = false;

  const throwTo = (x: number, z: number, seconds: number) => {
    speed.set(
      (x - position.x) / seconds,
      (radius - position.y + (GRAVITY / 2) * seconds * seconds) / seconds,
      (z - position.z) / seconds,
    );
  };
  const otherSide = () => (position.z > 0 ? -1 : 1);

  const bounce = () => {
    const ring = rings[nextRing++ % RINGS];
    ring.mesh.position.x = position.x;
    ring.mesh.position.z = position.z;
    ring.age = 0;
    speed.y = Math.max(2.2, Math.abs(speed.y) * 0.62);
    bounces++;
    if (bounces > 1 || asked) {
      asked = false;
      bounces = 0;
      pause = PAUSE_SECONDS;
    }
  };

  return {
    group,
    start() {
      position.set(0, 3, -5);
      throwTo(0, length * 0.25, 1.3);
    },
    /** To a point of the court or, without one, anywhere on the other side. */
    hit(point?: { x: number; z: number }) {
      const x = point?.x ?? (Math.random() - 0.5) * width * 0.6;
      const z = point?.z ?? otherSide() * length * 0.3;
      const inside = (value: number, size: number) => Math.max(-size / 2, Math.min(size / 2, value));
      throwTo(inside(x, width), inside(z, length), 0.78);
      asked = true;
      bounces = 0;
      pause = 0;
    },
    step(dt: number) {
      if (pause > 0 && (pause -= dt) <= 0) {
        throwTo((Math.random() - 0.5) * width * 0.72, otherSide() * length * (0.18 + Math.random() * 0.22), 1.25);
      }
      speed.y -= GRAVITY * dt;
      position.addScaledVector(speed, dt);
      ball.rotation.x += speed.z * dt * 2;
      if (position.y < radius && speed.y < 0) {
        position.y = radius;
        bounce();
      }
      if (Math.abs(position.x) > width / 2) {
        speed.x *= -0.8;
        position.x = (Math.sign(position.x) * width) / 2;
      }
      if (Math.abs(position.z) > length / 2) {
        speed.z *= -0.8;
        position.z = (Math.sign(position.z) * length) / 2;
      }
      for (const ring of rings) {
        ring.age = Math.min(RING_SECONDS, ring.age + dt);
        const progress = ring.age / RING_SECONDS;
        ring.mesh.scale.setScalar(0.2 + progress * 1.5);
        ring.mesh.material.opacity = (1 - progress) * 0.9;
      }
    },
  };
}
