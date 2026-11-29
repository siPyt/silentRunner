import { resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src'),
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three/examples')) {
            return 'three-addons';
          }
          if (id.includes('node_modules/postprocessing') || id.includes('node_modules/n8ao')) {
            return 'three-postfx';
          }
          if (id.includes('node_modules/three')) {
            return 'three-engine';
          }
          if (id.includes('node_modules/@capacitor')) {
            return 'capacitor-native';
          }
          if (id.includes('node_modules/@ionic/core/components')) {
            return 'ionic-components';
          }
          if (id.includes('node_modules/@ionic') || id.includes('node_modules/ionicons')) {
            return 'ionic-framework';
          }
          if (id.includes('node_modules/react') || id.includes('node_modules/react-dom')) {
            return 'react-vendor';
          }
          return undefined;
        },
      },
    },
  },
});
