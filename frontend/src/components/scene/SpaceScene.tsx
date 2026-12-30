import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import { SPACE_IMAGES } from '@/components/spaceMeta';
import { hourOf } from '@/lib/daylight';
import { cn } from '@/lib/utils';
import type { SpaceType } from '@/types';
import type { SceneHandle } from './createScene';
import { closeGraphics, hasScene, openGraphics } from './sceneTypes';

/**
 * The space in 3D, lit as at the chosen time. Its photo takes over without a
 * graphics card, when the 3D cannot be downloaded or for a type not built yet.
 */
export function SpaceScene({ type, startTime }: { type: SpaceType; startTime: string | null }) {
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<SceneHandle | null>(null);
  const still = useReducedMotion() ?? false;
  const [status, setStatus] = useState<'loading' | 'ready' | 'photo'>(hasScene(type) ? 'loading' : 'photo');
  const latestTime = useRef(startTime);

  const wantsScene = status !== 'photo';
  useEffect(() => {
    if (!wantsScene || !hasScene(type)) return;
    let left = false;
    let context: WebGL2RenderingContext | null = null;
    const showPhoto = () => { if (!left) setStatus('photo'); };
    const load = async () => {
      const canvas = document.createElement('canvas');
      context = openGraphics(canvas);
      if (!context) return showPhoto();
      // Apart from the rest of the app: the times never wait for the 3D
      const { createScene } = await import('./createScene');
      if (left || !host.current) return;
      scene.current = createScene(host.current, canvas, context, {
        type,
        still,
        hour: hourOf(latestTime.current),
        onReady: () => setStatus('ready'),
        onLost: showPhoto,
      });
    };
    load().catch(showPhoto);
    return () => {
      left = true;
      scene.current?.dispose();
      scene.current = null;
      if (context) closeGraphics(context);
    };
  }, [type, still, wantsScene]);

  useEffect(() => {
    latestTime.current = startTime;
    scene.current?.setHour(hourOf(startTime));
    if (startTime) scene.current?.hit();
  }, [startTime]);

  if (status === 'photo') {
    return <img src={SPACE_IMAGES[type][0]} alt="" className="absolute inset-0 h-full w-full object-cover" />;
  }
  return (
    <div
      ref={host}
      aria-hidden="true"
      data-scene={status}
      className={cn(
        'absolute inset-0 transition-opacity duration-700 motion-reduce:transition-none',
        status === 'ready' ? 'opacity-100' : 'opacity-0',
      )}
    />
  );
}
