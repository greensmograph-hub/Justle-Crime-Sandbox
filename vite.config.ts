import { defineConfig } from 'vitest/config';
import { viteSingleFile } from 'vite-plugin-singlefile';

// The whole game ships as one HTML file with no external requests.
export default defineConfig({
  base: './',
  plugins: [viteSingleFile()],
  // Some tests build whole cities. They take a few seconds alone and longer beside other work.
  test: { testTimeout: 60_000 },
  build: { target: 'es2022', chunkSizeWarningLimit: 2000 },
});
