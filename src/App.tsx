import { Info } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FileDropzone } from './components/FileDropzone';
import { Header } from './components/Header';
import { ModelSelector } from './components/ModelSelector';
import { ProgressPanel } from './components/ProgressPanel';
import { TranscriptView } from './components/TranscriptView';
import { detectInitialLanguage, TRANSLATIONS } from './i18n/translations';
import { extractAudio16kMono } from './lib/audio';
import {
  evictModelFromCache,
  getAllCachedModelIds,
  getStorageEstimate,
  requestPersistentStorage,
} from './lib/cache';
import type {
  Language,
  ModelCacheState,
  PipelineProgress,
  TranscriptSegment,
  TranscriptionResult,
  VadMode,
  WorkerRequest,
  WorkerResponse,
} from './lib/types';
import { DEFAULT_MODEL_ID, getModelById, MODEL_CATALOG } from './models/catalog';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DEFAULT_CDN_ORT_WASM = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/';

function getOrtWasmBaseUrl(): string {
  const custom = import.meta.env.VITE_ORT_WASM_URL as string | undefined;
  if (custom) {
    return custom.endsWith('/') ? custom : `${custom}/`;
  }
  if (import.meta.env.DEV) {
    return new URL('./ort/', window.location.href).href;
  }
  return DEFAULT_CDN_ORT_WASM;
}

function buildInitialCacheStates(): Record<string, ModelCacheState> {
  const states: Record<string, ModelCacheState> = {};
  for (const model of MODEL_CATALOG) {
    states[model.id] = {
      status: 'idle',
      progress: 0,
      downloadedBytes: 0,
      totalBytes: model.sizeMB * 1024 * 1024,
    };
  }
  return states;
}

export function App() {
  const [lang, setLang] = useState<Language>(detectInitialLanguage);
  const t = TRANSLATIONS[lang];

  const [selectedModelId, setSelectedModelId] = useState<string>(DEFAULT_MODEL_ID);
  const [cacheStates, setCacheStates] =
    useState<Record<string, ModelCacheState>>(buildInitialCacheStates);
  const [storageUsageBytes, setStorageUsageBytes] = useState<number | null>(null);
  const [webGpuAvailable, setWebGpuAvailable] = useState(false);
  const [preferWebGpu, setPreferWebGpu] = useState(true);
  const [isOffline, setIsOffline] = useState(!navigator.onLine);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [vadMode, setVadMode] = useState<VadMode>('silero');
  const [whisperLanguage, setWhisperLanguage] = useState<string>('auto');

  const [progress, setProgress] = useState<PipelineProgress>({
    stage: 'idle',
    progress: 0,
    message: '',
  });
  const [segments, setSegments] = useState<TranscriptSegment[]>([]);
  const [result, setResult] = useState<TranscriptionResult | null>(null);
  const [isCancelled, setIsCancelled] = useState(false);

  const workerRef = useRef<Worker | null>(null);
  const activeJobIdRef = useRef<string | null>(null);
  const extractAbortRef = useRef<AbortController | null>(null);
  const activeJobMetaRef = useRef<{
    fileName: string;
    fileSizeBytes: number;
    durationSec: number;
    modelId: string;
    modelName: string;
  } | null>(null);

  const activeModel = useMemo(() => getModelById(selectedModelId), [selectedModelId]);
  const isRunning =
    progress.stage === 'extract' ||
    progress.stage === 'vad' ||
    progress.stage === 'load_model' ||
    progress.stage === 'transcribe';

  const refreshStorageEstimate = useCallback(async () => {
    const est = await getStorageEstimate();
    if (est) setStorageUsageBytes(est.usage);
  }, []);

  const handleLangChange = (nextLang: Language) => {
    setLang(nextLang);
    try {
      localStorage.setItem('giga_transcribe_lang', nextLang);
    } catch {
      // ignore
    }
  };

  const triggerPreload = useCallback((modelId: string) => {
    const worker = workerRef.current;
    if (!worker) return;
    const model = getModelById(modelId);
    setCacheStates((prev) => ({
      ...prev,
      [modelId]: {
        status: 'downloading',
        progress: 0,
        downloadedBytes: 0,
        totalBytes: model.sizeMB * 1024 * 1024,
      },
    }));
    const req: WorkerRequest = {
      type: 'preload',
      modelId,
      ortWasmBaseUrl: getOrtWasmBaseUrl(),
    };
    worker.postMessage(req);
  }, []);

  // Initialize Web Worker, detect WebGPU, check local model cache, and auto-preload default model
  useEffect(() => {
    const worker = new Worker(new URL('./workers/transcribe.worker.ts', import.meta.url), {
      type: 'module',
    });
    workerRef.current = worker;

    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const msg = event.data;

      if (msg.type === 'preload_progress') {
        setCacheStates((prev) => ({
          ...prev,
          [msg.modelId]: {
            status: 'downloading',
            progress: msg.progress,
            downloadedBytes: msg.downloadedBytes,
            totalBytes: msg.totalBytes,
          },
        }));
      } else if (msg.type === 'preload_done') {
        const spec = getModelById(msg.modelId);
        setCacheStates((prev) => ({
          ...prev,
          [msg.modelId]: {
            status: 'cached',
            progress: 1,
            downloadedBytes: spec.sizeMB * 1024 * 1024,
            totalBytes: spec.sizeMB * 1024 * 1024,
          },
        }));
        void refreshStorageEstimate();
      } else if (msg.type === 'preload_error') {
        const spec = getModelById(msg.modelId);
        setCacheStates((prev) => ({
          ...prev,
          [msg.modelId]: {
            status: msg.aborted ? 'idle' : 'error',
            progress: 0,
            downloadedBytes: 0,
            totalBytes: spec.sizeMB * 1024 * 1024,
            error: msg.aborted ? undefined : msg.error,
          },
        }));
      } else if (msg.type === 'stage') {
        if (msg.jobId !== activeJobIdRef.current) return;
        setProgress({
          stage: msg.stage,
          progress: msg.progress,
          message: '',
          currentChunk: msg.currentChunk,
          totalChunks: msg.totalChunks,
          audioPosSec: msg.audioPosSec,
          audioDurationSec: msg.audioDurationSec,
          speedX: msg.speedX,
          etaSec: msg.etaSec,
          backend: msg.backend,
        });
      } else if (msg.type === 'segment') {
        if (msg.jobId !== activeJobIdRef.current) return;
        setSegments((prev) => [...prev, msg.segment]);
      } else if (msg.type === 'done') {
        if (msg.jobId !== activeJobIdRef.current) return;
        const meta = activeJobMetaRef.current;
        if (meta) {
          setResult({
            fileName: meta.fileName,
            fileSizeBytes: meta.fileSizeBytes,
            durationSec: meta.durationSec,
            modelId: meta.modelId,
            modelName: meta.modelName,
            backend: msg.backend,
            elapsedSec: msg.elapsedSec,
            cancelled: msg.cancelled,
            segments: msg.segments,
          });
          setCacheStates((prev) => ({
            ...prev,
            [meta.modelId]: {
              status: 'cached',
              progress: 1,
              downloadedBytes: getModelById(meta.modelId).sizeMB * 1024 * 1024,
              totalBytes: getModelById(meta.modelId).sizeMB * 1024 * 1024,
            },
          }));
        }
        setSegments(msg.segments);
        setIsCancelled(msg.cancelled);
        setProgress({
          stage: msg.cancelled ? 'cancelled' : 'done',
          progress: 1,
          message: '',
          backend: msg.backend,
        });
        activeJobIdRef.current = null;
        void refreshStorageEstimate();
      } else if (msg.type === 'error') {
        if (msg.jobId !== activeJobIdRef.current) return;
        setProgress({
          stage: 'error',
          progress: 0,
          message: msg.error,
        });
        activeJobIdRef.current = null;
      }
    };

    // Detect WebGPU support
    const checkGpu = async () => {
      try {
        const nav = navigator as Navigator & {
          gpu?: { requestAdapter: () => Promise<unknown | null> };
        };
        if (nav.gpu) {
          const adapter = await nav.gpu.requestAdapter();
          setWebGpuAvailable(Boolean(adapter));
        }
      } catch {
        setWebGpuAvailable(false);
      }
    };
    void checkGpu();

    // Request persistent storage, inspect cached models, and immediately preload default model
    const bootstrapCache = async () => {
      await requestPersistentStorage();
      const cachedIds = await getAllCachedModelIds();

      setCacheStates((prev) => {
        const next = { ...prev };
        for (const id of cachedIds) {
          const spec = getModelById(id);
          next[id] = {
            status: 'cached',
            progress: 1,
            downloadedBytes: spec.sizeMB * 1024 * 1024,
            totalBytes: spec.sizeMB * 1024 * 1024,
          };
        }
        return next;
      });

      await refreshStorageEstimate();

      // Auto-preload default model on first visit if online and not yet cached
      if (!cachedIds.has(DEFAULT_MODEL_ID) && navigator.onLine) {
        triggerPreload(DEFAULT_MODEL_ID);
      }
    };
    void bootstrapCache();

    return () => {
      worker.terminate();
      workerRef.current = null;
    };
  }, [refreshStorageEstimate, triggerPreload]);

  // Network & PWA install prompt listeners
  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
    };
  }, []);

  const handleInstallPwa = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  };

  const handleCancelDownload = () => {
    workerRef.current?.postMessage({ type: 'cancel_preload' } satisfies WorkerRequest);
  };

  const handleDeleteCache = async (modelId: string) => {
    const model = getModelById(modelId);
    workerRef.current?.postMessage({ type: 'evict_model', modelId } satisfies WorkerRequest);
    await evictModelFromCache(model);
    setCacheStates((prev) => ({
      ...prev,
      [modelId]: {
        status: 'idle',
        progress: 0,
        downloadedBytes: 0,
        totalBytes: model.sizeMB * 1024 * 1024,
      },
    }));
    await refreshStorageEstimate();
  };

  const handleStart = async () => {
    if (!selectedFile || !workerRef.current || isRunning) return;

    // Cancel any ongoing background preload of another model so bandwidth/memory stays focused
    workerRef.current.postMessage({ type: 'cancel_preload' } satisfies WorkerRequest);

    const jobId = `job-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    activeJobIdRef.current = jobId;
    setSegments([]);
    setResult(null);
    setIsCancelled(false);

    const extractController = new AbortController();
    extractAbortRef.current = extractController;

    setProgress({
      stage: 'extract',
      progress: 0,
      message: '',
    });

    try {
      const extracted = await extractAudio16kMono(selectedFile, {
        signal: extractController.signal,
        onProgress: (frac) => {
          if (activeJobIdRef.current === jobId) {
            setProgress({
              stage: 'extract',
              progress: frac,
              message: '',
            });
          }
        },
      });

      if (activeJobIdRef.current !== jobId) return;

      activeJobMetaRef.current = {
        fileName: selectedFile.name,
        fileSizeBytes: selectedFile.size,
        durationSec: extracted.durationSec,
        modelId: activeModel.id,
        modelName: activeModel.name,
      };

      const req: WorkerRequest = {
        type: 'transcribe',
        jobId,
        modelId: activeModel.id,
        pcm: extracted.pcm,
        durationSec: extracted.durationSec,
        vadMode,
        whisperLanguage,
        preferWebGpu: preferWebGpu && webGpuAvailable,
        ortWasmBaseUrl: getOrtWasmBaseUrl(),
      };

      // Zero-copy transfer of the Float32Array buffer into the Web Worker
      workerRef.current.postMessage(req, [extracted.pcm.buffer]);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setIsCancelled(true);
        setProgress({
          stage: 'cancelled',
          progress: 0,
          message: '',
        });
      } else {
        setProgress({
          stage: 'error',
          progress: 0,
          message: err instanceof Error ? err.message : String(err),
        });
      }
      activeJobIdRef.current = null;
    } finally {
      extractAbortRef.current = null;
    }
  };

  const handleCancel = () => {
    extractAbortRef.current?.abort();
    const jobId = activeJobIdRef.current;
    if (jobId && workerRef.current) {
      workerRef.current.postMessage({ type: 'cancel', jobId } satisfies WorkerRequest);
    }
  };

  const defaultModelDownloading = cacheStates[DEFAULT_MODEL_ID]?.status === 'downloading';

  return (
    <div className="flex min-h-screen flex-col">
      <Header
        lang={lang}
        onLangChange={handleLangChange}
        t={t}
        webGpuAvailable={webGpuAvailable}
        isOffline={isOffline}
        canInstallPwa={Boolean(installPrompt)}
        onInstallPwa={() => void handleInstallPwa()}
      />

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-8 px-4 py-8 sm:px-6">
        {/* Hero */}
        <section className="space-y-3">
          <h2 className="bg-gradient-to-r from-white via-slate-100 to-indigo-200 bg-clip-text text-2xl font-bold tracking-tight text-transparent sm:text-3xl">
            {t.heroTitle}
          </h2>
          <p className="max-w-3xl text-sm leading-relaxed text-slate-400 sm:text-base">
            {t.heroDescription}
          </p>

          {defaultModelDownloading && (
            <div className="inline-flex items-center gap-2 rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-3.5 py-2 text-xs text-indigo-200">
              <Info className="h-4 w-4 shrink-0 text-indigo-400" />
              <span>{t.autoPreloadNotice}</span>
            </div>
          )}
        </section>

        {/* Step 1: Model Selection with Pros & Cons */}
        <ModelSelector
          lang={lang}
          t={t}
          selectedModelId={selectedModelId}
          cacheStates={cacheStates}
          disabled={isRunning}
          storageUsageBytes={storageUsageBytes}
          onSelectModel={setSelectedModelId}
          onDownloadModel={triggerPreload}
          onCancelDownload={handleCancelDownload}
          onDeleteCache={(id) => void handleDeleteCache(id)}
        />

        {/* Step 2: File / Microphone Input & Settings */}
        <FileDropzone
          t={t}
          selectedFile={selectedFile}
          activeModel={activeModel}
          isRunning={isRunning}
          vadMode={vadMode}
          whisperLanguage={whisperLanguage}
          preferWebGpu={preferWebGpu}
          webGpuAvailable={webGpuAvailable}
          onFileSelected={setSelectedFile}
          onVadModeChange={setVadMode}
          onWhisperLanguageChange={setWhisperLanguage}
          onPreferWebGpuChange={setPreferWebGpu}
          onStart={() => void handleStart()}
          onCancel={handleCancel}
        />

        {/* Live Progress */}
        <ProgressPanel t={t} progress={progress} segmentCount={segments.length} />

        {/* Step 3: Live Transcript & Multi-Format Export */}
        <TranscriptView
          t={t}
          segments={segments}
          result={result}
          isCancelled={isCancelled}
          onClear={() => {
            setSegments([]);
            setResult(null);
            setIsCancelled(false);
            setProgress({ stage: 'idle', progress: 0, message: '' });
          }}
        />
      </main>

      <footer className="mt-8 border-t border-slate-800/80 py-5 text-center text-xs text-slate-500">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 sm:px-6">
          <span>{t.footerNote}</span>
          <span className="text-slate-400">{t.githubLink}</span>
        </div>
      </footer>
    </div>
  );
}

export default App;
