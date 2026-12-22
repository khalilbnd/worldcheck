import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: ['src/index.ts', 'src/extend.ts'],
  format: ['esm', 'cjs'],
  platform: 'neutral',
  target: 'es2023',
  dts: true,
  sourcemap: true,
  clean: true,
  tsconfig: 'tsconfig.src.json',
});
