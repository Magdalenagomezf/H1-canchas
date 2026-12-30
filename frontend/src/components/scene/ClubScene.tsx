import { useEffect, useMemo } from 'react';
import { IMAGES } from '@/components/landing/content';
import { SPACE_IMAGES } from '@/components/spaceMeta';
import { SceneHost } from './SceneHost';
import type { SceneType } from './sceneTypes';
import type { StageOptions } from './stage';
import { useScene } from './useScene';

interface ClubSceneProps {
  /** Where the camera is: a type of space or, with null, over the whole club. */
  chosen: SceneType | null;
  /** The one the mouse is on, to light it up. */
  hovered: SceneType | null;
  /** A tap on the scene: on a space or, with null, anywhere else. It has to be the same function between renders. */
  onPick: (type: SceneType | null) => void;
}

/** The club at night in 3D. A photo takes over when it cannot be drawn. */
export function ClubScene({ chosen, hovered, onPick }: ClubSceneProps) {
  const load = useMemo(
    () => async () => {
      const { createClubScene } = await import('./createClubScene');
      return (options: StageOptions) => createClubScene(options, onPick);
    },
    [onPick],
  );
  const { host, scene, status } = useScene(load);

  useEffect(() => scene.current?.show(chosen), [scene, chosen, status]);
  useEffect(() => scene.current?.highlight(hovered), [scene, hovered, status]);

  if (status === 'photo') {
    const photo = chosen ? SPACE_IMAGES[chosen][0] : IMAGES.hero;
    return <img src={photo} alt="" className="absolute inset-0 h-full w-full object-cover brightness-75" />;
  }
  return <SceneHost hostRef={host} status={status} />;
}
