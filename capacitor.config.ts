import type { CapacitorConfig } from '@capacitor/cli';
const config: CapacitorConfig = {
  appId: 'com.danilah.asocsolitair', appName: 'Русский солитёр: Ассоциации', webDir: 'dist',
  backgroundColor: '#1c676b', android: { path: 'native/android' },
  // SolitaireWindow owns measured safe bounds. Capacitor8's default SystemBars
  // listener otherwise pads the decor on old WebViews, leaving a white top band.
  plugins: {SystemBars: {insetsHandling: 'disable', hidden: true}},
};
export default config;
