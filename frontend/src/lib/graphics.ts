const SOFTWARE_RENDERERS = /swiftshader|llvmpipe|softpipe|software|basic render/i;

/** Whether a WebGL renderer is the processor doing the work of a graphics card, far too slow for a moving scene. */
export const isSoftwareRenderer = (name: string): boolean => SOFTWARE_RENDERERS.test(name);
