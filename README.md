<div align="center">

# GigaTranscribe Web

**100% browser-based, zero-backend AI audio & video transcription (PWA)**  
Powered by **GigaAM v3**, **Whisper**, **Silero VAD**, **ONNX Runtime Web**, and **Mediabunny**.

[![English](https://img.shields.io/badge/README-English-6366f1?style=for-the-badge)](./README.md)
[![Русский](https://img.shields.io/badge/README-Русский-0ea5e9?style=for-the-badge)](./README.ru.md)
[![License: MIT](https://img.shields.io/badge/License-MIT-10b981?style=for-the-badge)](./LICENSE)

</div>

---

## Why GigaTranscribe Web?

- **Zero Backend, 100% Private** — Pure static HTML/JS/CSS built with Vite. Your video and audio files **never leave your device** and are never uploaded to any server.
- **Download Once, Use Offline Forever** — On your first visit, the default **GigaAM v3 E2E CTC (INT8)** model automatically downloads into persistent browser storage (Cache API + `navigator.storage.persist()`). Next visits start instantly, even without internet.
- **Installable PWA** — Install directly to your desktop (Windows / macOS / Linux) or mobile home screen (Android / iOS).
- **Memory-Safe Streaming for Large Videos** — Uses [Mediabunny](https://github.com/Vanilagy/mediabunny) (`BlobSource` + WebCodecs `AudioDecoder`) and a streaming WAV parser to read audio directly from disk in slices, so gigabyte MP4/MKV/MOV/WebM videos don't load their video tracks into RAM.
- **Multiple Models with Transparent Pros & Cons** — Choose between SOTA Russian GigaAM v3 models and ultra-lightweight multilingual Whisper models right in the UI.
- **Smart Speech Segmentation (Silero VAD)** — Runs Silero VAD v5 ONNX locally to detect speech pauses and split long chunks at low-energy boundaries.
- **Live Streaming & 6 Export Formats** — Watch text appear chunk-by-chunk with realtime speed (`x`) and ETA, search instantly, copy, or export to **TXT**, **TXT+TS**, **Markdown**, **SRT**, **VTT**, and **JSON**.
- **Bilingual UI** — Built-in **English** (default) and **Russian** interface switcher.

---

## Included Models

| Model | Default | Size | Languages | Punctuation | Best For | Key Pros | Key Cons |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- | :--- |
| **GigaAM v3 E2E CTC (INT8)** | **Yes** | ~215 MB | Russian | Yes | Desktop & modern phones | Top Russian accuracy + punctuation; single-pass CTC is very fast even on CPU | Russian only; heavy for old phones (<4 GB RAM) |
| **GigaAM v3 E2E RNN-T (INT8)** | — | ~216 MB | Russian | Yes | Desktop (max accuracy) | Highest Russian accuracy on noisy/complex speech + punctuation | Slower frame-by-frame transducer decoding in browser; Russian only |
| **GigaAM v3 CTC Raw (INT8)** | — | ~214 MB | Russian | No | Fast raw indexing | Ultra-compact 34-token head; zero punctuation hallucinations | Lowercase only, no punctuation; Russian only |
| **Whisper Tiny (Q8)** | — | ~45 MB | 99 langs | Yes | Phones & slow networks | Tiny download, low RAM, works reliably on iOS/Android, 99 languages | Lower Russian accuracy than GigaAM v3 |
| **Whisper Base (Q8)** | — | ~80 MB | 99 langs | Yes | Modern phones & laptops | Good compact balance for English, European, or mixed RU/EN speech | Trails GigaAM v3 on pure Russian; slower than CTC on CPU |
| **Whisper Small (Q8)** | — | ~210 MB | 99 langs | Yes | Desktop multilingual | High accuracy on English, mixed RU/EN, and 99 languages | Heavier and slower on CPU; desktop recommended |

> **Note on model weights & WASM runtime:** The static `dist/` bundle itself is tiny (< 2 MB of HTML/JS/CSS), so it deploys effortlessly to Cloudflare Pages (25 MiB per-file limit), GitHub Pages, Vercel, or Netlify. ONNX Runtime Web WASM binaries (cached offline by the PWA Service Worker, or customizable via `VITE_ORT_WASM_URL`) and quantized ONNX weights (`istupakov/gigaam-v3-onnx`, `onnx-community/silero-vad`, and `onnx-community/whisper-*`) are downloaded once and stored locally in your browser.

---

## Architecture

```mermaid
flowchart LR
    File["Local Video / Audio File or Mic"] --> Extract["Streaming Audio Extractor\n(WAV Stream / Mediabunny WebCodecs / WebAudio)"]
    Extract -->|"16 kHz mono PCM\n(Zero-copy Transfer)"| Worker["Web Worker"]
    Worker --> VAD["Silero VAD v5 (ONNX)\n+ Low-Energy Chunk Splitter"]
    VAD --> Mel["Log-Mel Spectrogram\n(torchaudio-compatible HTK)"]
    Mel --> ASR["ONNX Runtime Web / Transformers.js\n(WebGPU or WASM SIMD Threads)"]
    Cache["Browser Cache API\n(Persistent Offline Storage)"] <--> ASR
    ASR -->|"Live Segments"| UI["React UI + Search\n+ TXT / SRT / VTT / MD / JSON"]
```

---

## Local Development

### Prerequisites

- **Node.js 20+** (recommended: Node 22)
- **npm 10+**

### Quick Start

```bash
git clone https://github.com/VibeXAI/giga-transcribe.git
cd giga-transcribe

npm install
npm run dev
```

Open `http://localhost:5173` in your browser.

### Scripts

```bash
npm run dev        # Start local dev server with COOP/COEP headers
npm run typecheck  # Run TypeScript strict type check
npm test           # Run Vitest unit tests (Log-Mel, VAD, CTC decode, exporters)
npm run build      # Typecheck & build static bundle into dist/
npm run preview    # Preview the production dist/ bundle locally
```

---

## Deploying as a Static Site

`npm run build` produces a compact (< 2 MB) static website inside `dist/` using relative `./` paths. You can host `dist/` anywhere:

### Cloudflare Pages / Netlify / Vercel
Ready-to-use header configs are already included:
- **Cloudflare Pages:** [`public/_headers`](./public/_headers)
- **Netlify:** [`netlify.toml`](./netlify.toml)
- **Vercel:** [`vercel.json`](./vercel.json)

Just connect your GitHub repository with:
- **Build command:** `npm run build`
- **Publish / Output directory:** `dist`

### GitHub Pages or Custom Nginx / S3
Upload the contents of `dist/`. Because `vite.config.ts` uses `base: './'`, it works cleanly on both root domains and `/<repo-name>/` subpaths.

> **Tip for Multi-Threaded WASM Speed:** Setting the HTTP headers
> ```http
> Cross-Origin-Opener-Policy: same-origin
> Cross-Origin-Embedder-Policy: credentialless
> ```
> enables `SharedArrayBuffer` for multi-threaded WASM SIMD execution (2–3x faster CPU inference). Without these headers (e.g. default GitHub Pages), the app automatically falls back to single-threaded WASM SIMD and still works smoothly.

---

## Credits & Licenses

- [salute-developers/GigaAM](https://github.com/salute-developers/GigaAM) — GigaAM v3 speech recognition models (MIT)
- [istupakov/gigaam-v3-onnx](https://huggingface.co/istupakov/gigaam-v3-onnx) — Quantized INT8 ONNX exports of GigaAM v3 (MIT)
- [snakers4/silero-vad](https://github.com/snakers4/silero-vad) & [onnx-community/silero-vad](https://huggingface.co/onnx-community/silero-vad) — Silero VAD v5 (MIT)
- [OpenAI Whisper](https://github.com/openai/whisper) & [Transformers.js](https://github.com/huggingface/transformers.js) — Browser multilingual ASR
- [Mediabunny](https://github.com/Vanilagy/mediabunny) — Pure TypeScript browser media toolkit

Licensed under the [MIT License](./LICENSE).
