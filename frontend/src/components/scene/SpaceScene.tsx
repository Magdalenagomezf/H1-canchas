import { useEffect, useMemo } from 'react';
import { SPACE_IMAGES } from '@/components/spaceMeta';
import { hourOf } from '@/lib/daylight';
import type { SpaceType } from '@/types';
import { SceneHost } from './SceneHost';
import { hasScene } from './sceneTypes';
import type { StageOptions } from './stage';
import { useScene } from './useScene';

/**
 * The space in 3D, lit as at the chosen time. Its photo takes over without a
 * graphics card, when the 3D cannot be downloaded or for a type not built yet.
 */
export function SpaceScene({ type, startTime }: { type: SpaceType; startTime: string | null }) {
  const load = useMemo(() => {
    if (!hasScene(type)) return null;
    return async () => {
      const { createSpaceScene } = await import('./createSpaceScene');
      return (options: StageOptions) => createSpaceScene(type, options);
    };
  }, [type]);
  const { host, scene, status } = useScene(load);

  useEffect(() => {
    scene.current?.setHour(hourOf(startTime));
    if (startTime) scene.current?.hit();
  }, [scene, startTime, status]);

  if (status === 'photo') {
    return <img src={SPACE_IMAGES[type][0]} alt="" className="absolute inset-0 h-full w-full object-cover" />;
  }
  return <SceneHost hostRef={host} status={status} />;
}
