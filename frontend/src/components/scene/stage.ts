import {
  ACESFilmicToneMapping, Material, Mesh, PCFShadowMap, PerspectiveCamera, Plane, Raycaster, Scene, Sprite, Texture,
  Vector2, Vector3, WebGLRenderer,
} from 'three';

export interface StageOptions {
  host: HTMLElement;
  canvas: HTMLCanvasElement;
  /** Whoever opened it closes it. */
  context: WebGL2RenderingContext;
  /** Nothing moves on its own: the person asked their device for less motion. */
  still: boolean;
  onReady: () => void;
  /** The graphics card gave up or is too slow: show the photo. */
  onLost: () => void;
}

export interface Frame {
  /** Seconds since the frame before. */
  dt: number;
  /** Seconds since the scene started, without end when it is still. */
  seconds: number;
  /** Turns a speed into how much of the way to move in this frame. */
  ease: (speed: number) => number;
}

/** What each scene does on the stage. */
export interface Play {
  step: (frame: Frame) => void;
  /** Taps on the floor. */
  tap?: (point: Vector3) => void;
  /** The mouse over the floor, or out of it. True when there is something to tap. */
  hover?: (point: Vector3 | null) => boolean;
  /** The device is slow: spend less. */
  getLighter?: () => void;
}

/** Narrower than this it is a phone. */
export const PHONE_WIDTH = 800;

const MAX_STEP = 0.04;
/** Slower than this on average and the scene gets lighter. */
const SLOW_FRAME_SECONDS = 0.04;
/** Still slower than this once lighter: the photo is better. */
const TOO_SLOW_FRAME_SECONDS = 0.08;
const FRAMES_TO_MEASURE = 60;
const TAP_PIXELS = 6;
/** Nothing is drawn closer to the camera than this part of its distance. */
const NEAREST_PART = 0.15;

/** Canvas, camera, frames and gestures: what every 3D scene of the club needs. */
export function createStage({ host, canvas, context, still, onReady, onLost }: StageOptions) {
  const isPhone = window.innerWidth < PHONE_WIDTH;
  const renderer = new WebGLRenderer({ canvas, context });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, isPhone ? 1.5 : 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.toneMapping = ACESFilmicToneMapping;
  // Asking for errors makes the page wait for the graphics card
  renderer.debug.checkShaderErrors = import.meta.env.DEV;
  // Sideways turns the scene; up and down still scrolls the page
  canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:pan-y;cursor:grab';
  host.append(canvas);

  const scene = new Scene();
  const camera = new PerspectiveCamera(34, 1, 0.1, 900);

  let play: Play = { step: () => {} };
  let turn = 0;
  const mouse = new Vector2();
  const sway = new Vector2();

  // Frames, only while the scene is in sight
  let frame = 0;
  let previous = 0;
  let seconds = 0;
  let inSight = true;
  let started = false;
  let disposed = false;
  let isLight = false;
  let measured = 0;
  let measuredSeconds = 0;

  const watchSpeed = (elapsed: number) => {
    if (seconds < 3) return; // opening the page is slow on any device
    measured++;
    measuredSeconds += Math.min(elapsed, 0.25);
    if (measured < FRAMES_TO_MEASURE) return;
    const average = measuredSeconds / measured;
    if (isLight && average > TOO_SLOW_FRAME_SECONDS) onLost();
    if (!isLight && average > SLOW_FRAME_SECONDS) {
      isLight = true;
      renderer.setPixelRatio(1);
      play.getLighter?.();
    }
    measured = measuredSeconds = 0;
  };
  const step = (dt: number) => {
    if (!host.clientWidth || !host.clientHeight) return; // hidden: there is nothing to frame
    seconds = still ? Infinity : seconds + dt;
    const ease = (speed: number) => (still ? 1 : 1 - Math.exp(-dt * speed));
    sway.lerp(mouse, ease(3.6));
    play.step({ dt, seconds, ease });
  };
  const draw = (time: number) => {
    frame = 0;
    const elapsed = previous ? (time - previous) / 1000 : 0;
    previous = time;
    watchSpeed(elapsed);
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
    camera.updateProjectionMatrix();
    if (started) {
      // Resizing clears the canvas: draw it again now, or it blinks
      step(0);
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

  // Dragging turns the scene
  const raycaster = new Raycaster();
  const floor = new Plane(new Vector3(0, 1, 0), 0);
  let drag: { x: number; y: number; turn: number; moved: boolean } | null = null;
  const placeOf = (event: PointerEvent) => {
    const box = canvas.getBoundingClientRect();
    return new Vector2(
      ((event.clientX - box.left) / box.width) * 2 - 1,
      1 - ((event.clientY - box.top) / box.height) * 2,
    );
  };
  const floorAt = (event: PointerEvent) => {
    raycaster.setFromCamera(placeOf(event), camera);
    return raycaster.ray.intersectPlane(floor, new Vector3());
  };
  canvas.addEventListener('pointerdown', (event) => {
    drag = { x: event.clientX, y: event.clientY, turn, moved: false };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (drag) {
      const across = event.clientX - drag.x;
      drag.moved ||= Math.hypot(across, event.clientY - drag.y) > TAP_PIXELS;
      if (drag.moved) turn = drag.turn - across * 0.006;
    } else if (event.pointerType === 'mouse') {
      if (play.hover) canvas.style.cursor = play.hover(floorAt(event)) ? 'pointer' : 'grab';
      if (!still) {
        const place = placeOf(event);
        mouse.set(place.x, -place.y);
      }
    }
    wake();
  });
  canvas.addEventListener('pointerleave', () => { play.hover?.(null); wake(); });
  canvas.addEventListener('pointercancel', () => { drag = null; });
  canvas.addEventListener('pointerup', (event) => {
    const point = drag && !drag.moved ? floorAt(event) : null;
    drag = null;
    if (point) play.tap?.(point);
    wake();
  });
  canvas.addEventListener('webglcontextlost', onLost);

  return {
    scene,
    camera,
    isPhone,
    still,
    sway,
    wake,
    /** How far the person has turned the scene, in radians. */
    turn: () => turn,
    resetTurn() { turn = 0; },
    size: () => ({ width: host.clientWidth, height: host.clientHeight }),
    start(next: Play) {
      play = next;
      resize();
      step(0);
      // Prepares everything before the first frame, so the opening does not stutter
      renderer.compileAsync(scene, camera).then(() => {
        if (disposed) return;
        started = true;
        resizeObserver.observe(host);
        sightObserver.observe(host);
        renderer.render(scene, camera);
        onReady();
        wake();
      }, onLost);
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      sightObserver.disconnect();
      canvas.removeEventListener('webglcontextlost', onLost);
      scene.traverse((object) => {
        if (!(object instanceof Mesh || object instanceof Sprite)) return;
        object.geometry.dispose();
        const material: unknown = object.material;
        if (!(material instanceof Material)) return;
        for (const value of Object.values(material)) if (value instanceof Texture) value.dispose();
        material.dispose();
      });
      renderer.dispose();
      canvas.remove();
    },
  };
}

/** Puts the camera around a point: its angle, how high it looks from and how far it is. */
export function orbit(camera: PerspectiveCamera, target: Vector3, angle: number, up: number, distance: number) {
  camera.position.set(
    target.x + Math.sin(angle) * Math.cos(up) * distance,
    Math.sin(up) * distance,
    target.z + Math.cos(angle) * Math.cos(up) * distance,
  );
  camera.lookAt(target);
  // Too small for a camera so far away, and the floors, millimetres apart, flicker through each other
  camera.near = distance * NEAREST_PART;
  camera.updateProjectionMatrix();
}
