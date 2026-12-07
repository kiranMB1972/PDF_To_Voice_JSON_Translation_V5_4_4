import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The finished files go straight into the Spring Boot application's static folder: it serves them at /workbench/ (and Kong passes them through).
export default defineConfig({
  plugins: [react()],
  base: './',
  build: { outDir: '../src/main/resources/static/workbench', emptyOutDir: true },
  server: { proxy: { '/api': 'http://localhost:8089', '/lang': 'http://localhost:8000' } },
  test: { environment: 'jsdom', globals: true, setupFiles: './src/setup.js' }
});
