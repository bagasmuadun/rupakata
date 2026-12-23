import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3456',
        changeOrigin: true,
      },
      '/media': {
        target: 'http://127.0.0.1:3456',
        changeOrigin: true,
      },
      '/assets-sfx': {
        target: 'http://127.0.0.1:3456',
        changeOrigin: true,
      },
      '/assets-bgm': {
        target: 'http://127.0.0.1:3456',
        changeOrigin: true,
      },
      '/assets-fonts': {
        target: 'http://127.0.0.1:3456',
        changeOrigin: true,
      },
      '/exports': {
        target: 'http://127.0.0.1:3456',
        changeOrigin: true,
      },
    },
  },
});
