import { defineConfig } from 'vitest/config';

// The core is a peer dependency: the plugin is built against it but never bundles it, so the page has one copy,
// and one series registry, shared by the core and the plugin.
export default defineConfig({
  build: {
    lib: { entry: 'src/index.ts', formats: ['es'], fileName: () => 'index.js' },
    target: 'es2020',
    rollupOptions: { external: ['@keystone-charts/core'] },
  },
  test: {
    environment: 'jsdom',
    include: ['__tests__/**/*.test.ts'],
  },
});
