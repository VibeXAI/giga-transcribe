import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ORT_DIST_DIR = resolve(__dirname, 'node_modules/onnxruntime-web/dist');

/**
 * In `vite dev`, serves ONNX Runtime Web WASM/MJS binaries locally from /ort/ for instant dev startup.
 * In `vite build`, strips duplicated auto-emitted 29 MB ORT WASM assets from dist/assets/ so the
 * static output stays tiny (< 2 MB) and deploys cleanly to Cloudflare Pages (25 MiB file limit),
 * GitHub Pages, Netlify, and Vercel. Production loads ORT WASM from jsDelivr (cached offline by PWA)
 * or a custom VITE_ORT_WASM_URL.
 */
function ortRuntimePlugin(): Plugin {
  return {
    name: 'ort-runtime-optimizer',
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
          res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        }
        res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
        res.end(readFileSync(filePath));
      });
    },
    generateBundle(_options, bundle) {
      for (const fileName of Object.keys(bundle)) {
        if (/ort-wasm-.*\.wasm$/.test(fileName)) {
          delete bundle[fileName];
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
        name: 'GigaTranscribe Web',
        short_name: 'GigaTranscribe',
        description:
          '100% private, offline-capable AI audio & video transcription in your browser powered by GigaAM v3, Whisper, and Silero VAD.',
        theme_color: '#0b0f19',
        background_color: '#0b0f19',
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
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/cdn\.jsdelivr\.net\/npm\/onnxruntime-web@.*\/dist\/.*\.(wasm|mjs)$/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'ort-wasm-runtime-v1',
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
