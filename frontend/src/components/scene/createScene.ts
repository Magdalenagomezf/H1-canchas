import {
  ACESFilmicToneMapping, BoxGeometry, Mesh, MeshStandardMaterial, PCFShadowMap, PerspectiveCamera, Plane,
  PlaneGeometry, Raycaster, Scene, Texture, Vector2, Vector3, WebGLRenderer, type Material,
} from 'three';
import { createBall } from './ball';
import { createLights } from './lights';
import { MODELS } from './models';
import { drawTexture, solid } from './parts';
import type { SceneType } from './sceneTypes';

export interface SceneOptions {
  type: SceneType;
  hour: number;
  /** Nothing moves on its own: the person asked their device for less motion. */
  still: boolean;
  onReady: () => void;
  /** The graphics card gave up or is too slow: show the photo. */
  onLost: () => void;
}

export interface SceneHandle {
  setHour: (hour: number) => void;
  /** Hits the ball to the other side. */
  hit: () => void;
  dispose: () => void;
}

const MAX_STEP = 0.04;
/** Slower than this on average and the scene gets lighter. */
const SLOW_FRAME_SECONDS = 0.04;
/** Still slower than this once lighter: the photo is better. */
const TOO_SLOW_FRAME_SECONDS = 0.08;
const FRAMES_TO_MEASURE = 60;
const CAMERA = { angle: 0.72, height: 0.5, targetY: 0.6 };
/** The space goes a little up, to leave room for the title. More on a phone, where the title is closer. */
const shiftOf = (width: number) => (width < 800 ? 0.1 : 0.05);

const easeInOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const clamp01 = (value: number) => Math.max(0, Math.min(1, value));

/** Draws a type of space in `canvas`, as big as `host`, until `dispose`. Whoever opened `context` closes it. */
export function createScene(
  host: HTMLElement, canvas: HTMLCanvasElement, context: WebGL2RenderingContext, options: SceneOptions,
): SceneHandle {
  const model = MODELS[options.type];
  const { still } = options;
  const isPhone = window.innerWidth < 800;

  const renderer = new WebGLRenderer({ canvas, context });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, isPhone ? 1.5 : 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.toneMapping = ACESFilmicToneMapping;
  // Asking for errors makes the page wait for the graphics card
  renderer.debug.checkShaderErrors = import.meta.env.DEV;
  // Sideways turns the court; up and down still scrolls the page
  canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:pan-y;cursor:grab';
  host.append(canvas);

  const scene = new Scene();
  const camera = new PerspectiveCamera(34, 1, 0.1, 300);

  // Ground, floor and lines
  const groundMaterial = solid(0x0d1017, 0.95);
  const ground = new Mesh(new PlaneGeometry(400, 400), groundMaterial);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.06;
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
  const floor = new Mesh(
    new BoxGeometry(model.width + 0.3, 0.08, model.length + 0.3),
    new MeshStandardMaterial({ color: model.floor, map: grain, roughness: 0.75 }),
  );
  floor.position.y = -0.04;
  const surround = new Mesh(new BoxGeometry(model.width + 4, 0.06, model.length + 4), solid(model.surround, 0.9));
  surround.position.y = -0.05;
  const lineMaterial = new MeshStandardMaterial({
    color: model.lineColor, emissive: model.lineColor, emissiveIntensity: 0.22, roughness: 0.6,
  });
  const lines = model.lines.map(([x1, z1, x2, z2]) => {
    const length = Math.hypot(x2 - x1, z2 - z1);
    const geometry = new BoxGeometry(length + model.lineWidth, 0.012, model.lineWidth);
    geometry.translate(length / 2, 0, 0); // drawn from its first end
    const line = new Mesh(geometry, lineMaterial);
    line.position.set(x1, 0.008, z1);
    line.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
    return line;
  });
  for (const mesh of [ground, floor, surround, ...lines]) mesh.receiveShadow = true;
  scene.add(ground, floor, surround, ...lines);

  const { structure, warmLight } = model.build();
  if (warmLight) structure.add(warmLight);
  scene.add(structure);
  const lights = createLights(scene, model, groundMaterial, warmLight, isPhone);
  const ball = model.ball && createBall(model, model.ball);
  if (ball) {
    scene.add(ball.group);
    if (!still) ball.start();
  }

  // What changes from one frame to the next
  let targetHour = options.hour;
  let hour = options.hour;
  let seconds = 0;
  let distance = model.distance * 1.9;
  let turn = 0; // asked for by dragging
  let angle = CAMERA.angle;
  let frozenShadows = false;
  const mouse = new Vector2();
  const sway = new Vector2();

  const step = (dt: number) => {
    seconds = still ? Infinity : seconds + dt;
    const ease = (speed: number) => (still ? 1 : 1 - Math.exp(-dt * speed));

    // The floor opens, the lines are drawn and the structure rises
    const opening = easeInOut(clamp01(seconds / 0.9));
    for (const mesh of [floor, surround]) mesh.scale.set(Math.max(0.001, opening), 1, Math.max(0.001, opening));
    lines.forEach((line, i) => {
      const drawn = easeInOut(clamp01((seconds - 0.6 - i * 0.07) / 0.6));
      line.visible = drawn > 0;
      line.scale.x = Math.max(0.001, drawn);
    });
    structure.scale.y = Math.max(0.001, easeInOut(clamp01((seconds - 0.9) / 0.9)));

    hour += (targetHour - hour) * ease(3);
    if (!still) ball?.step(dt);

    sway.x += (mouse.x - sway.x) * ease(3.6);
    sway.y += (mouse.y - sway.y) * ease(3.6);
    const ratio = camera.aspect;
    angle += (CAMERA.angle + turn - angle) * ease(2.6);
    distance += (model.distance * Math.max(1.1, 1.5 / ratio) - distance) * ease(1.8);
    const around = angle + sway.x * 0.2;
    const up = CAMERA.height + sway.y * 0.08;
    camera.position.set(
      Math.sin(around) * Math.cos(up) * distance,
      Math.sin(up) * distance,
      Math.cos(around) * Math.cos(up) * distance,
    );
    camera.lookAt(0, CAMERA.targetY, 0);
    lights.step(hour, seconds, around, ease, frozenShadows);
  };

  // Frames, only while the scene is in sight
  let frame = 0;
  let previous = 0;
  let inSight = true;
  let started = false;
  let measured = 0;
  let measuredSeconds = 0;

  const getLighter = (elapsed: number) => {
    if (seconds < 3) return; // opening the page is slow on any device
    measured++;
    measuredSeconds += Math.min(elapsed, 0.25);
    if (measured < FRAMES_TO_MEASURE) return;
    const average = measuredSeconds / measured;
    if (frozenShadows && average > TOO_SLOW_FRAME_SECONDS) options.onLost();
    if (!frozenShadows && average > SLOW_FRAME_SECONDS) {
      frozenShadows = true;
      renderer.setPixelRatio(1);
    }
    measured = measuredSeconds = 0;
  };
  const draw = (time: number) => {
    frame = 0;
    const elapsed = previous ? (time - previous) / 1000 : 0;
    previous = time;
    getLighter(elapsed);
    step(Math.min(MAX_STEP, elapsed));
    renderer.render(scene, camera);
    if (!still) wake();
  };
  const wake = () => {
    if (started && inSight && !frame) frame = requestAnimationFrame(draw);
  };

  const resize = () => {
    const { clientWidth: width, clientHeight: height } = host;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.setViewOffset(width, height, 0, shiftOf(width) * height, width, height);
    camera.updateProjectionMatrix();
    if (started) {
      // Resizing clears the canvas: draw it again now, or it blinks
      renderer.render(scene, camera);
      wake();
    }
  };
  const resizeObserver = new ResizeObserver(resize);
  const sightObserver = new IntersectionObserver(([entry]) => {
    inSight = entry.isIntersecting;
    previous = 0;
    wake();
  });

  // Dragging turns the space and a tap sends the ball there
  const raycaster = new Raycaster();
  const floorPlane = new Plane(new Vector3(0, 1, 0), 0);
  let drag: { x: number; y: number; turn: number; moved: boolean } | null = null;
  const placeOf = (event: PointerEvent) => {
    const box = canvas.getBoundingClientRect();
    return new Vector2(
      ((event.clientX - box.left) / box.width) * 2 - 1,
      1 - ((event.clientY - box.top) / box.height) * 2,
    );
  };
  canvas.addEventListener('pointerdown', (event) => {
    drag = { x: event.clientX, y: event.clientY, turn, moved: false };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (drag) {
      const across = event.clientX - drag.x;
      drag.moved ||= Math.hypot(across, event.clientY - drag.y) > 6;
      if (drag.moved) turn = drag.turn - across * 0.006;
    } else if (event.pointerType === 'mouse' && !still) {
      const place = placeOf(event);
      mouse.set(place.x, -place.y);
    }
    wake();
  });
  canvas.addEventListener('pointercancel', () => { drag = null; });
  canvas.addEventListener('pointerup', (event) => {
    if (drag && !drag.moved && ball && !still) {
      raycaster.setFromCamera(placeOf(event), camera);
      const point = raycaster.ray.intersectPlane(floorPlane, new Vector3());
      if (point) ball.hit(point);
    }
    drag = null;
  });
  canvas.addEventListener('webglcontextlost', options.onLost);

  let disposed = false;
  resize();
  step(0);
  // Prepares everything before the first frame, so the opening does not stutter
  renderer.compileAsync(scene, camera).then(() => {
    if (disposed) return;
    started = true;
    resizeObserver.observe(host);
    sightObserver.observe(host);
    renderer.render(scene, camera);
    options.onReady();
    wake();
  }, options.onLost);

  return {
    setHour(next) {
      targetHour = next;
      wake();
    },
    hit() {
      if (!still) ball?.hit();
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      sightObserver.disconnect();
      canvas.removeEventListener('webglcontextlost', options.onLost);
      scene.traverse((object) => {
        if (!(object instanceof Mesh)) return;
        object.geometry.dispose();
        const material = object.material as Material;
        for (const value of Object.values(material)) if (value instanceof Texture) value.dispose();
        material.dispose();
      });
      renderer.dispose();
      canvas.remove();
    },
  };
}
