import { defineConfig } from 'vite';
export default defineConfig({
  base: './',
  server: { host: '127.0.0.1', port: 5260, strictPort: true, allowedHosts: true },
  build: { target: 'es2022', chunkSizeWarningLimit: 2000 },
});
