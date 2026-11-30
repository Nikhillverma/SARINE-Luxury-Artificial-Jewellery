import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, loadEnv} from 'vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const configuredApiBase = env.VITE_HOSTINGER_API_BASE_URL?.trim();
  let apiTarget = 'http://127.0.0.1:3001';
  if (configuredApiBase) {
    try {
      apiTarget = new URL(configuredApiBase).origin;
    } catch {
      throw new Error('VITE_HOSTINGER_API_BASE_URL must be a valid absolute URL, including https:// and /api.');
    }
  }
  const devOrigin = env.VITE_FRONTEND_ORIGIN?.trim() || 'http://localhost:3000';

  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    optimizeDeps: {},
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
      proxy: {
        '/api': {
          target: apiTarget,
          changeOrigin: true,
          headers: {
            origin: devOrigin,
          },
        },
      },
    },
  };
});
