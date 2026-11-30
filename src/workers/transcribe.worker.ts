/// <reference lib="webworker" />

import { env, pipeline, type AutomaticSpeechRecognitionPipeline } from '@huggingface/transformers';
import * as ort from 'onnxruntime-web';
import { fetchAndCacheArrayBuffer, fetchAndCacheText } from '../lib/cache';
import {
  decodeTokenIds,
  greedyDecodeCtc,
  parseGigaAmVocab,
  type GigaAmVocab,
} from '../lib/gigaam-decode';
import { computeLogMelSpectrogram, SAMPLE_RATE } from '../lib/mel';
import type {
  ExecutionBackend,
  ModelSpec,
  SpeechChunk,
  TranscriptSegment,
  WorkerRequest,
  WorkerResponse,
} from '../lib/types';
import { createFixedChunks, runSileroVadOnnx } from '../lib/vad';
import { getModelById, SILERO_VAD_MODEL } from '../models/catalog';

const MAX_TOKENS_PER_FRAME = 3;
const RNNT_PRED_HIDDEN = 320;
const RNNT_PRED_LAYERS = 1;

interface LoadedGigaAmCtc {
  kind: 'gigaam-ctc';
  modelId: string;
  session: ort.InferenceSession;
  vocab: GigaAmVocab;
  backend: ExecutionBackend;
}

interface LoadedGigaAmRnnt {
  kind: 'gigaam-rnnt';
  modelId: string;
  encoder: ort.InferenceSession;
  decoder: ort.InferenceSession;
  joint: ort.InferenceSession;
  vocab: GigaAmVocab;
  backend: ExecutionBackend;
}

interface LoadedWhisper {
  kind: 'whisper';
  modelId: string;
  pipe: AutomaticSpeechRecognitionPipeline;
  backend: ExecutionBackend;
}

type LoadedModel = LoadedGigaAmCtc | LoadedGigaAmRnnt | LoadedWhisper;

let ortConfigured = false;
let sileroSession: ort.InferenceSession | null = null;
let activeModel: LoadedModel | null = null;
let preloadAbortController: AbortController | null = null;
const cancelledJobs = new Set<string>();

function post(msg: WorkerResponse): void {
  self.postMessage(msg);
}

function configureOrt(ortWasmBaseUrl: string): void {
  if (ortConfigured) return;
  ort.env.wasm.wasmPaths = ortWasmBaseUrl;
  ort.env.wasm.simd = true;
  ort.env.wasm.proxy = false;
  // Use multi-threading only when COOP/COEP SharedArrayBuffer isolation is active
  if (self.crossOriginIsolated) {
    ort.env.wasm.numThreads = Math.min(4, Math.max(1, navigator.hardwareConcurrency || 4));
  } else {
    ort.env.wasm.numThreads = 1;
  }

  // Align @huggingface/transformers ONNX backend settings
  env.allowLocalModels = false;
  env.useBrowserCache = true;
  if (env.backends?.onnx?.wasm) {
    env.backends.onnx.wasm.wasmPaths = ortWasmBaseUrl;
  }

  ortConfigured = true;
}

async function hasWebGpu(): Promise<boolean> {
  try {
    const nav = navigator as Navigator & {
      gpu?: { requestAdapter: () => Promise<unknown | null> };
    };
    if (!nav.gpu) return false;
    const adapter = await nav.gpu.requestAdapter();
    return Boolean(adapter);
  } catch {
    return false;
  }
}

async function createOrtSession(
  buffer: ArrayBuffer,
  preferWebGpu: boolean,
): Promise<{ session: ort.InferenceSession; backend: ExecutionBackend }> {
  const bytes = new Uint8Array(buffer);
  const canUseGpu = preferWebGpu && (await hasWebGpu());

  if (canUseGpu) {
    try {
      const session = await ort.InferenceSession.create(bytes, {
        executionProviders: ['webgpu', 'wasm'],
        graphOptimizationLevel: 'all',
      });
      return { session, backend: 'webgpu' };
    } catch {
      // INT8 quantized ops may not be supported on some WebGPU drivers; seamlessly fall back to WASM
    }
  }

  const session = await ort.InferenceSession.create(bytes, {
    executionProviders: ['wasm'],
    graphOptimizationLevel: 'all',
  });
  return { session, backend: 'wasm' };
}

async function releaseActiveModel(): Promise<void> {
  if (!activeModel) return;
  try {
    if (activeModel.kind === 'gigaam-ctc') {
      await activeModel.session.release();
    } else if (activeModel.kind === 'gigaam-rnnt') {
      await Promise.all([
        activeModel.encoder.release(),
        activeModel.decoder.release(),
        activeModel.joint.release(),
      ]);
    } else if (activeModel.kind === 'whisper') {
      await activeModel.pipe.dispose?.();
    }
  } catch {
    // ignore release errors
  }
  activeModel = null;
}

async function ensureSileroVad(signal?: AbortSignal): Promise<ort.InferenceSession> {
  if (sileroSession) return sileroSession;
  const buf = await fetchAndCacheArrayBuffer(
    SILERO_VAD_MODEL.url,
    SILERO_VAD_MODEL.sizeBytes,
    { signal },
  );
  // Silero VAD is tiny (~2 MB) and fastest on WASM with minimal dispatch overhead
  sileroSession = await ort.InferenceSession.create(new Uint8Array(buf), {
    executionProviders: ['wasm'],
    graphOptimizationLevel: 'all',
  });
  return sileroSession;
}

/**
 * Download & persist all assets for a model into browser Cache API with unified progress.
 */
async function downloadGigaAmFiles(
  model: ModelSpec,
  onProgress: (loaded: number, total: number) => void,
  signal?: AbortSignal,
): Promise<Map<string, ArrayBuffer>> {
  const files = model.files ?? [];
  const expectedTotal = files.reduce((acc, f) => acc + f.sizeBytes, 0);
  const perFileLoaded = new Map<string, number>();
  const perFileTotal = new Map<string, number>();
  for (const f of files) {
    perFileLoaded.set(f.key, 0);
    perFileTotal.set(f.key, f.sizeBytes);
  }

  const emitProgress = () => {
    let loaded = 0;
    let total = 0;
    for (const f of files) {
      loaded += perFileLoaded.get(f.key) ?? 0;
      total += perFileTotal.get(f.key) ?? f.sizeBytes;
    }
    onProgress(loaded, Math.max(expectedTotal, total, loaded));
  };

  const results = new Map<string, ArrayBuffer>();
  for (const file of files) {
    const buf = await fetchAndCacheArrayBuffer(file.url, file.sizeBytes, {
      signal,
      onProgress: (l, t) => {
        perFileLoaded.set(file.key, l);
        perFileTotal.set(file.key, t);
        emitProgress();
      },
    });
    results.set(file.key, buf);
  }

  // Also silently cache the tiny 2 MB Silero VAD model alongside GigaAM
  await fetchAndCacheArrayBuffer(SILERO_VAD_MODEL.url, SILERO_VAD_MODEL.sizeBytes, {
    signal,
  }).catch(() => undefined);

  return results;
}

async function loadWhisperPipeline(
  model: ModelSpec,
  onProgress?: (loaded: number, total: number) => void,
): Promise<LoadedWhisper> {
  if (!model.hfRepoId) {
    throw new Error(`Missing Hugging Face repo id for ${model.id}`);
  }

  const fileProgress = new Map<string, { loaded: number; total: number }>();

  const pipe = (await pipeline('automatic-speech-recognition', model.hfRepoId, {
    dtype: 'q8',
    device: 'wasm',
    progress_callback: (info: Record<string, unknown>) => {
      if (!onProgress) return;
      const file = typeof info.file === 'string' ? info.file : 'model';
      const loaded = typeof info.loaded === 'number' ? info.loaded : 0;
      const total = typeof info.total === 'number' ? info.total : 0;
      if (total > 0) {
        fileProgress.set(file, { loaded, total });
        let sumLoaded = 0;
        let sumTotal = 0;
        for (const item of fileProgress.values()) {
          sumLoaded += item.loaded;
          sumTotal += item.total;
        }
        onProgress(sumLoaded, Math.max(sumTotal, model.sizeMB * 1024 * 1024));
      }
    },
  })) as AutomaticSpeechRecognitionPipeline;

  return {
    kind: 'whisper',
    modelId: model.id,
    pipe,
    backend: 'wasm',
  };
}

async function ensureModelLoaded(
  model: ModelSpec,
  preferWebGpu: boolean,
  onDownloadProgress?: (loaded: number, total: number) => void,
  signal?: AbortSignal,
): Promise<LoadedModel> {
  if (activeModel && activeModel.modelId === model.id) {
    return activeModel;
  }

  await releaseActiveModel();

  if (model.engine === 'whisper') {
    const loaded = await loadWhisperPipeline(model, onDownloadProgress);
    activeModel = loaded;
    return loaded;
  }

  const buffers = await downloadGigaAmFiles(
    model,
    (loaded, total) => onDownloadProgress?.(loaded, total),
    signal,
  );

  const vocabBuf = buffers.get('vocab');
  if (!vocabBuf) {
    throw new Error(`Vocabulary file missing for ${model.id}`);
  }
  const vocab = parseGigaAmVocab(new TextDecoder('utf-8').decode(vocabBuf));

  if (model.engine === 'gigaam-ctc') {
    const modelBuf = buffers.get('model');
    if (!modelBuf) throw new Error(`Model file missing for ${model.id}`);
    const { session, backend } = await createOrtSession(modelBuf, preferWebGpu);
    activeModel = {
      kind: 'gigaam-ctc',
      modelId: model.id,
      session,
      vocab,
      backend,
    };
    return activeModel;
  }

  // GigaAM RNN-T (encoder + decoder + joint)
  const encBuf = buffers.get('encoder');
  const decBuf = buffers.get('decoder');
  const jointBuf = buffers.get('joint');
  if (!encBuf || !decBuf || !jointBuf) {
    throw new Error(`Missing RNN-T model components for ${model.id}`);
  }

  const { session: encoder, backend } = await createOrtSession(encBuf, preferWebGpu);
  // Decoder & joint are tiny (~1 MB) and run sequentially per frame -> WASM avoids GPU roundtrip overhead
  const decoder = await ort.InferenceSession.create(new Uint8Array(decBuf), {
    executionProviders: ['wasm'],
    graphOptimizationLevel: 'all',
  });
  const joint = await ort.InferenceSession.create(new Uint8Array(jointBuf), {
    executionProviders: ['wasm'],
    graphOptimizationLevel: 'all',
  });

  activeModel = {
    kind: 'gigaam-rnnt',
    modelId: model.id,
    encoder,
    decoder,
    joint,
    vocab,
    backend,
  };
  return activeModel;
}

function toNumberLength(tensor: ort.Tensor | undefined, fallback: number): number {
  if (!tensor) return fallback;
  const raw = tensor.data[0];
  if (typeof raw === 'bigint') return Number(raw);
  if (typeof raw === 'number') return Math.round(raw);
  return fallback;
}

async function runGigaAmCtcChunk(
  loaded: LoadedGigaAmCtc,
  waveform: Float32Array,
): Promise<string> {
  const { features, numFrames, numMels } = computeLogMelSpectrogram(waveform);
  if (numFrames <= 0) return '';

  const inNames = loaded.session.inputNames;
  const feeds: Record<string, ort.Tensor> = {
    [inNames[0]]: new ort.Tensor('float32', features, [1, numMels, numFrames]),
    [inNames[1]]: new ort.Tensor('int64', BigInt64Array.from([BigInt(numFrames)]), [1]),
  };

  const outputs = await loaded.session.run(feeds);
  const outNames = loaded.session.outputNames;
  const logProbsTensor = outputs[outNames[0]];
  const lenTensor = outNames.length > 1 ? outputs[outNames[1]] : undefined;

  const dims = logProbsTensor.dims;
  const timeSteps = dims[1];
  const vocabSize = dims[2];
  const validLen = toNumberLength(lenTensor, timeSteps);

  return greedyDecodeCtc(
    logProbsTensor.data as Float32Array,
    timeSteps,
    vocabSize,
    validLen,
    loaded.vocab,
  );
}

async function runGigaAmRnntChunk(
  loaded: LoadedGigaAmRnnt,
  waveform: Float32Array,
): Promise<string> {
  const { features, numFrames, numMels } = computeLogMelSpectrogram(waveform);
  if (numFrames <= 0) return '';

  const encIn = loaded.encoder.inputNames;
  const encOutputs = await loaded.encoder.run({
    [encIn[0]]: new ort.Tensor('float32', features, [1, numMels, numFrames]),
    [encIn[1]]: new ort.Tensor('int64', BigInt64Array.from([BigInt(numFrames)]), [1]),
  });

  const encOutNames = loaded.encoder.outputNames;
  const encFeatTensor = encOutputs[encOutNames[0]];
  const encLenTensor = encOutNames.length > 1 ? encOutputs[encOutNames[1]] : undefined;

  const encData = encFeatTensor.data as Float32Array;
  const [, encDim, encTime] = encFeatTensor.dims;
  const validLen = Math.min(encTime, toNumberLength(encLenTensor, encTime));

  const decIn = loaded.decoder.inputNames;
  const decOutNames = loaded.decoder.outputNames;
  const jointIn = loaded.joint.inputNames;
  const jointOutNames = loaded.joint.outputNames;

  const blankId = loaded.vocab.blankId;
  const hyp: number[] = [];

  let lastLabel = blankId;
  let h = new Float32Array(RNNT_PRED_LAYERS * 1 * RNNT_PRED_HIDDEN);
  let c = new Float32Array(RNNT_PRED_LAYERS * 1 * RNNT_PRED_HIDDEN);

  let cachedPredOut: Float32Array | null = null;
  let cachedPredDim = RNNT_PRED_HIDDEN;
  let nextH = h;
  let nextC = c;

  const frameVec = new Float32Array(encDim);

  for (let t = 0; t < validLen; t++) {
    // Extract [1, encDim, 1] slice for frame t from [1, encDim, encTime]
    for (let d = 0; d < encDim; d++) {
      frameVec[d] = encData[d * encTime + t];
    }

    for (let step = 0; step < MAX_TOKENS_PER_FRAME; step++) {
      if (!cachedPredOut) {
        const decOutputs = await loaded.decoder.run({
          [decIn[0]]: new ort.Tensor('int64', BigInt64Array.from([BigInt(lastLabel)]), [1, 1]),
          [decIn[1]]: new ort.Tensor('float32', h, [RNNT_PRED_LAYERS, 1, RNNT_PRED_HIDDEN]),
          [decIn[2]]: new ort.Tensor('float32', c, [RNNT_PRED_LAYERS, 1, RNNT_PRED_HIDDEN]),
        });
        const predTensor = decOutputs[decOutNames[0]];
        cachedPredOut = predTensor.data as Float32Array;
        cachedPredDim = predTensor.dims[predTensor.dims.length - 1] || RNNT_PRED_HIDDEN;
        nextH = new Float32Array(decOutputs[decOutNames[1]].data as Float32Array);
        nextC = new Float32Array(decOutputs[decOutNames[2]].data as Float32Array);
      }

      const jointOutputs = await loaded.joint.run({
        [jointIn[0]]: new ort.Tensor('float32', frameVec, [1, encDim, 1]),
        [jointIn[1]]: new ort.Tensor('float32', cachedPredOut, [1, cachedPredDim, 1]),
      });

      const logits = jointOutputs[jointOutNames[0]].data as Float32Array;
      let bestId = 0;
      let bestVal = logits[0];
      for (let v = 1; v < logits.length; v++) {
        if (logits[v] > bestVal) {
          bestVal = logits[v];
          bestId = v;
        }
      }

      if (bestId === blankId) {
        break;
      }

      hyp.push(bestId);
      lastLabel = bestId;
      h = nextH;
      c = nextC;
      cachedPredOut = null;
    }
  }

  return decodeTokenIds(hyp, loaded.vocab);
}

async function runWhisperChunk(
  loaded: LoadedWhisper,
  waveform: Float32Array,
  whisperLanguage?: string,
): Promise<string> {
  const opts: Record<string, unknown> = {
    task: 'transcribe',
    return_timestamps: false,
  };
  if (whisperLanguage && whisperLanguage !== 'auto') {
    opts.language = whisperLanguage;
  }

  const out = (await loaded.pipe(waveform, opts)) as { text?: string } | Array<{ text?: string }>;
  const text = Array.isArray(out) ? out.map((x) => x.text ?? '').join(' ') : (out.text ?? '');
  return text.trim();
}

async function handlePreload(modelId: string, ortWasmBaseUrl: string): Promise<void> {
  configureOrt(ortWasmBaseUrl);

  preloadAbortController?.abort();
  const controller = new AbortController();
  preloadAbortController = controller;

  const model = getModelById(modelId);
  try {
    if (model.engine === 'whisper') {
      // Download Whisper into Transformers.js browser cache by initializing pipeline once
      const loaded = await loadWhisperPipeline(model, (loadedBytes, totalBytes) => {
        post({
          type: 'preload_progress',
          modelId,
          progress: totalBytes > 0 ? Math.min(0.99, loadedBytes / totalBytes) : 0,
          downloadedBytes: loadedBytes,
          totalBytes,
        });
      });
      await releaseActiveModel();
      activeModel = loaded;
    } else {
      await downloadGigaAmFiles(
        model,
        (loadedBytes, totalBytes) => {
          post({
            type: 'preload_progress',
            modelId,
            progress: totalBytes > 0 ? Math.min(0.99, loadedBytes / totalBytes) : 0,
            downloadedBytes: loadedBytes,
            totalBytes,
          });
        },
        controller.signal,
      );
      // Warm-check vocab is readable
      if (model.files) {
        const vocabSpec = model.files.find((f) => f.key === 'vocab');
        if (vocabSpec) {
          await fetchAndCacheText(vocabSpec.url, vocabSpec.sizeBytes, {
            signal: controller.signal,
          });
        }
      }
    }

    if (controller.signal.aborted) {
      post({ type: 'preload_error', modelId, error: 'Cancelled', aborted: true });
      return;
    }

    post({ type: 'preload_done', modelId });
  } catch (err) {
    const aborted =
      controller.signal.aborted || (err instanceof DOMException && err.name === 'AbortError');
    post({
      type: 'preload_error',
      modelId,
      error: err instanceof Error ? err.message : String(err),
      aborted,
    });
  } finally {
    if (preloadAbortController === controller) {
      preloadAbortController = null;
    }
  }
}

async function handleTranscribe(req: Extract<WorkerRequest, { type: 'transcribe' }>): Promise<void> {
  const { jobId, modelId, pcm, durationSec, vadMode, whisperLanguage, preferWebGpu, ortWasmBaseUrl } =
    req;
  configureOrt(ortWasmBaseUrl);

  const startedAt = performance.now();
  const model = getModelById(modelId);
  const isCancelled = () => cancelledJobs.has(jobId);

  const segments: TranscriptSegment[] = [];
  let backendUsed: ExecutionBackend = 'wasm';
  let cancelled = false;

  try {
    // 1. Speech segmentation (VAD)
    post({
      type: 'stage',
      jobId,
      stage: 'vad',
      progress: 0,
      audioDurationSec: durationSec,
    });

    let chunks: SpeechChunk[];
    if (vadMode === 'silero') {
      try {
        const vadSess = await ensureSileroVad();
        chunks = await runSileroVadOnnx(ort, vadSess, pcm, {
          maxChunkSec: model.engine === 'whisper' ? 28.0 : 22.0,
          onProgress: (frac) =>
            post({
              type: 'stage',
              jobId,
              stage: 'vad',
              progress: frac,
              audioDurationSec: durationSec,
            }),
          isCancelled,
        });
      } catch (vadErr) {
        if (vadErr instanceof DOMException && vadErr.name === 'AbortError') {
          throw vadErr;
        }
        // Fallback to fixed low-energy chunks if Silero VAD fails to load offline
        chunks = createFixedChunks(durationSec, pcm, 20.0);
      }
    } else {
      chunks = createFixedChunks(durationSec, pcm, 20.0);
      post({
        type: 'stage',
        jobId,
        stage: 'vad',
        progress: 1,
        audioDurationSec: durationSec,
      });
    }

    if (isCancelled()) {
      cancelled = true;
    }

    // 2. Load ASR model
    if (!cancelled) {
      post({
        type: 'stage',
        jobId,
        stage: 'load_model',
        progress: 0,
        totalChunks: chunks.length,
        audioDurationSec: durationSec,
      });

      const loaded = await ensureModelLoaded(model, preferWebGpu, (loadedBytes, totalBytes) => {
        post({
          type: 'stage',
          jobId,
          stage: 'load_model',
          progress: totalBytes > 0 ? Math.min(0.95, loadedBytes / totalBytes) : 0,
          totalChunks: chunks.length,
          audioDurationSec: durationSec,
        });
      });

      backendUsed = loaded.backend;
      post({
        type: 'stage',
        jobId,
        stage: 'load_model',
        progress: 1,
        totalChunks: chunks.length,
        audioDurationSec: durationSec,
        backend: backendUsed,
      });

      // 3. Transcribe speech chunks sequentially with live streaming
      const totalChunks = chunks.length;
      const totalSpeechSec = chunks.reduce((acc, c) => acc + (c.end - c.start), 0);
      let processedSpeechSec = 0;
      const asrStart = performance.now();

      for (let i = 0; i < totalChunks; i++) {
        if (isCancelled()) {
          cancelled = true;
          break;
        }

        const chunk = chunks[i];
        const startSample = Math.max(0, Math.round(chunk.start * SAMPLE_RATE));
        const endSample = Math.min(pcm.length, Math.round(chunk.end * SAMPLE_RATE));
        const slice = pcm.subarray(startSample, endSample);

        let text = '';
        if (slice.length >= Math.floor(0.08 * SAMPLE_RATE)) {
          if (loaded.kind === 'gigaam-ctc') {
            text = await runGigaAmCtcChunk(loaded, slice);
          } else if (loaded.kind === 'gigaam-rnnt') {
            text = await runGigaAmRnntChunk(loaded, slice);
          } else {
            text = await runWhisperChunk(loaded, slice, whisperLanguage);
          }
        }

        if (text) {
          const seg: TranscriptSegment = {
            index: segments.length + 1,
            start: chunk.start,
            end: chunk.end,
            text,
          };
          segments.push(seg);
          post({ type: 'segment', jobId, segment: seg });
        }

        processedSpeechSec += chunk.end - chunk.start;
        const asrElapsedSec = Math.max(0.001, (performance.now() - asrStart) / 1000);
        const speedX = processedSpeechSec / asrElapsedSec;
        const remainingSpeech = Math.max(0, totalSpeechSec - processedSpeechSec);
        const etaSec = speedX > 0 ? remainingSpeech / speedX : undefined;

        post({
          type: 'stage',
          jobId,
          stage: 'transcribe',
          progress: (i + 1) / totalChunks,
          currentChunk: i + 1,
          totalChunks,
          audioPosSec: chunk.end,
          audioDurationSec: durationSec,
          speedX,
          etaSec,
          backend: backendUsed,
        });
      }
    }

    const elapsedSec = (performance.now() - startedAt) / 1000;
    post({
      type: 'done',
      jobId,
      segments,
      backend: backendUsed,
      elapsedSec,
      cancelled,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      const elapsedSec = (performance.now() - startedAt) / 1000;
      post({
        type: 'done',
        jobId,
        segments,
        backend: backendUsed,
        elapsedSec,
        cancelled: true,
      });
    } else {
      post({
        type: 'error',
        jobId,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  } finally {
    cancelledJobs.delete(jobId);
  }
}

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data;
  if (msg.type === 'preload') {
    void handlePreload(msg.modelId, msg.ortWasmBaseUrl);
  } else if (msg.type === 'cancel_preload') {
    preloadAbortController?.abort();
  } else if (msg.type === 'transcribe') {
    void handleTranscribe(msg);
  } else if (msg.type === 'cancel') {
    cancelledJobs.add(msg.jobId);
  } else if (msg.type === 'evict_model') {
    if (activeModel && activeModel.modelId === msg.modelId) {
      void releaseActiveModel();
    }
  }
};
