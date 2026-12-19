import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { ViteImageOptimizer } from 'vite-plugin-image-optimizer';

export default defineConfig({
  plugins: [
    react(),
    ...(process.env.SKIP_IMAGE_OPT === 'true'
      ? []
      : [
          ViteImageOptimizer({
            jpg: { quality: 80 },
            jpeg: { quality: 80 },
            png: { quality: 85, compressionLevel: 8 },
            webp: { quality: 80 },
          }),
        ]),
  ],
  optimizeDeps: {
    exclude: ['lucide-react'],
  },
  server: {
    proxy: {
      '/api': {
        target: process.env.VITE_PROXY_TARGET || process.env.VITE_BASE_URL || 'http://localhost:5000',
        changeOrigin: true,
      },
    },
  },
  define: {
    'process.env.GOOGLE_CLIENT_ID': JSON.stringify(process.env.GOOGLE_CLIENT_ID),
    'process.env.MAPBOX_TOKEN': JSON.stringify(process.env.MAPBOX_TOKEN),
  },
});
