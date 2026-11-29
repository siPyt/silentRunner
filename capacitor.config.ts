import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.silentrunning.subsim',
  appName: 'Silent Running',
  webDir: 'dist',
  backgroundColor: '#020813',
  server: {
    androidScheme: 'https',
  },
  plugins: {
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#020813',
      overlaysWebView: true,
    },
  },
};

export default config;
