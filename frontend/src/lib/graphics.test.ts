import { describe, expect, it } from 'vitest';
import { isSoftwareRenderer } from './graphics';

describe('isSoftwareRenderer', () => {
  it.each([
    'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)',
    'ANGLE (Mesa, llvmpipe (LLVM 15.0.7, 256 bits), OpenGL 4.5)',
    'ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0, D3D11)',
  ])('is true when the processor draws: %s', (name) => expect(isSoftwareRenderer(name)).toBe(true));

  it.each([
    'ANGLE (AMD, AMD Radeon(TM) RX Vega 10 Graphics (0x000015D8) Direct3D11 vs_5_0 ps_5_0, D3D11)',
    'Adreno (TM) 610',
    'Mali-G52',
    'Apple GPU',
    'WebKit WebGL',
  ])('is false for a graphics card: %s', (name) => expect(isSoftwareRenderer(name)).toBe(false));
});
