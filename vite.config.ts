import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(() => {
  const isAndroidNativeBuild = process.env.DROIDPY_ANDROID_BUILD === 'true';
  const outputDir = isAndroidNativeBuild ? 'dist-android' : 'dist';

  return {
    plugins: [
      react(),
      tailwindcss(),
      ...(isAndroidNativeBuild ? [] : [
        VitePWA({
          registerType: 'autoUpdate',
          includeAssets: ['icon.svg', 'apple-touch-icon.png', 'pwa-192x192.png', 'pwa-512x512.png'],
          manifest: {
            id: '/',
            name: 'DroidPy — Android Python IDE',
            short_name: 'DroidPy',
            description: 'Android 優先 Python IDE，結合離線 Pyodide 3.12、原生 Termux Python、互動式終端機、爬蟲瀏覽器與 Cookie 工作台。',
            theme_color: '#0B0F17',
            background_color: '#0B0F17',
            display: 'standalone',
            orientation: 'any',
            start_url: '/',
            scope: '/',
            icons: [
              { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
              { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
              { src: '/pwa-maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
            ],
          },
          workbox: {
            maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
            globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
            runtimeCaching: [
              {
                urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
                handler: 'CacheFirst',
                options: {
                  cacheName: 'google-fonts-cache',
                  expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 },
                  cacheableResponse: { statuses: [0, 200] },
                },
              },
              {
                urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
                handler: 'CacheFirst',
                options: {
                  cacheName: 'gstatic-fonts-cache',
                  expiration: { maxEntries: 15, maxAgeSeconds: 60 * 60 * 24 * 365 },
                  cacheableResponse: { statuses: [0, 200] },
                },
              },
              {
                urlPattern: /^https:\/\/cdn\.jsdelivr\.net\/pyodide\/.*/i,
                handler: 'CacheFirst',
                options: {
                  cacheName: 'pyodide-runtime-cache',
                  expiration: { maxEntries: 120, maxAgeSeconds: 60 * 60 * 24 * 90 },
                  cacheableResponse: { statuses: [0, 200] },
                },
              },
            ],
          },
          devOptions: { enabled: true, type: 'module' },
        }),
      ]),
      // Copies src/assets into the selected output so root-relative URLs such as
      // /src/assets/... continue to resolve in both browser and Android builds.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) return;
          const distDir = path.resolve(__dirname, outputDir);
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
          if (isAndroidNativeBuild) {
            for (const webOnlyAsset of [
              'pwa-192x192.png',
              'pwa-512x512.png',
              'pwa-maskable-512x512.png',
              'apple-touch-icon.png',
              'manifest.webmanifest',
              'sw.js',
            ]) {
              fs.rmSync(path.resolve(distDir, webOnlyAsset), {force: true});
            }
          }
          const strayUploads = path.resolve(distDir, 'assets/aistudio');
          if (fs.existsSync(strayUploads)) {
            fs.rmSync(strayUploads, {recursive: true, force: true});
          }
        },
      },
    ],
    build: {
      outDir: outputDir,
      emptyOutDir: true,
    },
    resolve: {
      alias: {
        ...(isAndroidNativeBuild ? {
          // Android does not ship or register a Service Worker. Keep the same
          // application import valid while replacing PWA registration with a no-op.
          'virtual:pwa-register': path.resolve(__dirname, 'src/services/pwaRegisterStub.ts'),
        } : {}),
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
