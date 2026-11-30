import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ORT_DIST_DIR = resolve(__dirname, 'node_modules/onnxruntime-web/dist');

/**
 * Complete set of ONNX Runtime Web WASM + ESM glue files required by
 * `onnxruntime-web/webgpu` (`.asyncify`, `.jspi`, `.jsep`, and plain fallback for older Safari).
 * Bundling them directly under `dist/ort/` avoids external CDN blocks and SPA HTML fallback errors.
 */
const ORT_RUNTIME_FILES = [
  'ort-wasm-simd-threaded.asyncify.mjs',
  'ort-wasm-simd-threaded.asyncify.wasm',
  'ort-wasm-simd-threaded.jspi.mjs',
  'ort-wasm-simd-threaded.jsep.mjs',
  'ort-wasm-simd-threaded.mjs',
  'ort-wasm-simd-threaded.wasm',
];

function ortRuntimePlugin(): Plugin {
  return {
    name: 'ort-runtime-static',
    configureServer(server) {
      server.middlewares.use('/ort', (req, res, next) => {
        const cleanPath = (req.url ?? '').split('?')[0].replace(/^\/+/, '');
        if (!cleanPath || cleanPath.includes('..')) {
          next();
          return;
        }
        const filePath = join(ORT_DIST_DIR, cleanPath);
        if (!existsSync(filePath)) {
          next();
          return;
        }
        if (cleanPath.endsWith('.wasm')) {
          res.setHeader('Content-Type', 'application/wasm');
        } else if (cleanPath.endsWith('.mjs') || cleanPath.endsWith('.js')) {
          res.setHeader('Content-Type', 'text/javascript; charset=utf-8');
        }
        res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
        res.end(readFileSync(filePath));
      });
    },
    generateBundle(_options, bundle) {
      // Remove duplicate auto-emitted hashed .wasm files from dist/assets/ since dist/ort/ serves them cleanly
      for (const fileName of Object.keys(bundle)) {
        if (/ort-wasm-.*\.wasm$/.test(fileName)) {
          delete bundle[fileName];
        }
      }
    },
    writeBundle(options) {
      const outDir = options.dir ?? resolve(__dirname, 'dist');
      const targetDir = join(outDir, 'ort');
      mkdirSync(targetDir, { recursive: true });
      for (const file of ORT_RUNTIME_FILES) {
        const src = join(ORT_DIST_DIR, file);
        if (existsSync(src)) {
          copyFileSync(src, join(targetDir, file));
        }
      }
    },
  };
}

const COOP_COEP_HEADERS = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'credentialless',
};

export default defineConfig({
  base: './',
  resolve: {
    alias: {
      '@': resolve(__dirname, './src'),
    },
    dedupe: ['onnxruntime-web'],
  },
  plugins: [
    react(),
    tailwindcss(),
    ortRuntimePlugin(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'GigaTranscribe',
        short_name: 'GigaTranscribe',
        description:
          'Convert video, audio, and voice recordings into text and subtitles right in your browser.',
        theme_color: '#ea580c',
        background_color: '#09090b',
        display: 'standalone',
        start_url: './',
        scope: './',
        icons: [
          {
            src: './favicon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        navigateFallbackDenylist: [/^\/ort\//],
        globPatterns: ['**/*.{js,mjs,css,html,svg,png,woff2}'],
        globIgnores: ['**/ort/*.wasm'],
        runtimeCaching: [
          {
            urlPattern: /\/ort\/.*\.(wasm|mjs)$/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'ort-wasm-runtime-v2',
              cacheableResponse: {
                statuses: [0, 200],
              },
              expiration: {
                maxEntries: 12,
                maxAgeSeconds: 60 * 60 * 24 * 90,
              },
            },
          },
        ],
      },
    }),
  ],
  worker: {
    format: 'es',
    plugins: () => [ortRuntimePlugin()],
  },
  build: {
    chunkSizeWarningLimit: 1200,
  },
  optimizeDeps: {
    exclude: ['onnxruntime-web', '@huggingface/transformers'],
  },
  server: {
    headers: COOP_COEP_HEADERS,
  },
  preview: {
    headers: COOP_COEP_HEADERS,
  },
});
