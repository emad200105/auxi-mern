import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const server = 'http://localhost:4000';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    // The server only accepts changes sent from this address (APP_ORIGIN), so
    // moving to another free port would break every form.
    strictPort: true,
    proxy: { '/api': server, '/uploads': server, '/socket.io': { target: server, ws: true } },
  },
  test: {
    environment: 'jsdom',
    setupFiles: './test/setup.js',
  },
});
