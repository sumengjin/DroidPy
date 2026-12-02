/**
 * Android WebView builds do not use browser PWA registration.
 * vite.config.ts aliases virtual:pwa-register to this module only for APK assets.
 */
export function registerSW(): () => Promise<void> {
  return async () => undefined;
}
