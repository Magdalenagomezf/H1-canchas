/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'path';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    // Small files go inside the CSS, but the CSP (vercel.json) only allows fonts served as files.
    assetsInlineLimit: (file) => (file.endsWith('.woff2') ? false : undefined),
  },
  test: {
    // Unit tests live next to the code; e2e/ belongs to Playwright.
    include: ['src/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      // Unit tests cover the pure logic in src/lib; pages and components are covered by E2E.
      include: ['src/lib/**/*.ts'],
      exclude: ['src/lib/**/*.test.ts'],
      reporter: ['text', 'json-summary'],
      // Floor, not a target: it only stops coverage from dropping.
      thresholds: { lines: 90, branches: 90, functions: 90, statements: 90 },
    },
  },
});
