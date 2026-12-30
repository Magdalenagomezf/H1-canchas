import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import { closeGraphics, openGraphics } from './sceneTypes';
import type { StageOptions } from './stage';

/**
 * Loads a 3D scene and draws it in `host` while the component is on the page. The status
 * is "photo" without a scene, without a graphics card or if it cannot be downloaded.
 * `load` has to be the same between renders: the scene starts over when it changes.
 */
export function useScene<Scene extends { dispose: () => void }>(
  load: (() => Promise<(options: StageOptions) => Scene>) | null,
) {
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<Scene | null>(null);
  const still = useReducedMotion() ?? false;
  const [status, setStatus] = useState<'loading' | 'ready' | 'photo'>(load ? 'loading' : 'photo');

  const wantsScene = status !== 'photo';
  useEffect(() => {
    if (!wantsScene || !load) return;
    let left = false;
    let context: WebGL2RenderingContext | null = null;
    const showPhoto = () => { if (!left) setStatus('photo'); };
    const start = async () => {
      const canvas = document.createElement('canvas');
      context = openGraphics(canvas);
      if (!context) return showPhoto();
      // Apart from the rest of the app: the page never waits for the 3D
      const create = await load();
      if (left || !host.current) return;
      scene.current = create({
        host: host.current, canvas, context, still, onReady: () => setStatus('ready'), onLost: showPhoto,
      });
    };
    start().catch(showPhoto);
    return () => {
      left = true;
      scene.current?.dispose();
      scene.current = null;
      if (context) closeGraphics(context);
      // The next scene, if any, has to be told what is chosen once it is ready
      setStatus((current) => (current === 'ready' ? 'loading' : current));
    };
  }, [load, still, wantsScene]);

  return { host, scene, status };
}
