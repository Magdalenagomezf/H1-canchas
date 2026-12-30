import { isSoftwareRenderer } from '@/lib/graphics';
import type { SpaceType } from '@/types';

/** The types already built. The others show their photo. */
export type SceneType = Extract<SpaceType, 'cancha_padel' | 'quincho'>;

export const hasScene = (type: SpaceType): type is SceneType => type === 'cancha_padel' || type === 'quincho';

/**
 * Opens the graphics card for a canvas. Null without one: drawing the scene with the
 * processor would freeze the page. It is slow, so it is done once and the scene reuses it.
 */
export function openGraphics(canvas: HTMLCanvasElement): WebGL2RenderingContext | null {
  const gl = canvas.getContext('webgl2', {
    antialias: true,
    failIfMajorPerformanceCaveat: true,
  }) as WebGL2RenderingContext | null;
  if (!gl) return null;
  // Some browsers ignore the option above and use the processor anyway
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  if (!isSoftwareRenderer(String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)))) return gl;
  closeGraphics(gl);
  return null;
}

export const closeGraphics = (gl: WebGL2RenderingContext) => gl.getExtension('WEBGL_lose_context')?.loseContext();
