import { History } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FileDropzone } from '@/components/FileDropzone';
import { GithubIcon } from '@/components/GithubIcon';
import { Header } from '@/components/Header';
import { HistorySheet } from '@/components/HistorySheet';
import { ModelPickerModal } from '@/components/ModelPickerModal';
import { ProgressPanel } from '@/components/ProgressPanel';
import { ResultCard } from '@/components/ResultCard';
import { TooltipProvider } from '@/components/ui/tooltip';
import { detectInitialLanguage, TRANSLATIONS } from '@/i18n/translations';
import { extractAudio16kMono } from '@/lib/audio';
import {
  evictModelFromCache,
  getAllCachedModelIds,
  requestPersistentStorage,
} from '@/lib/cache';
import { formatHms } from '@/lib/exporters';
import {
  clearHistory,
  deleteHistoryEntry,
  loadHistory,
  saveHistoryEntry,
  type HistoryEntry,
} from '@/lib/history';
import { applyTheme, detectInitialTheme, type ThemeMode } from '@/lib/theme';
import type {
  Language,
  ModelCacheState,
  PipelineProgress,
  TranscriptSegment,
  TranscriptionResult,
  WorkerRequest,
  WorkerResponse,
} from '@/lib/types';
import { DEFAULT_MODEL_ID, getModelById, MODEL_CATALOG } from '@/models/catalog';

const GITHUB_REPO_URL = 'https://github.com/VibeXAI/giga-transcribe';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/**
 * Resolves `./ort/` relative to current page so same-origin `.mjs` worker glue works
 * on both root domains (`/`) and GitHub Pages subpaths (`/<repo>/`).
 */
function getOrtWasmBaseUrl(): string {
  const custom = import.meta.env.VITE_ORT_WASM_URL as string | undefined;
  if (custom) {
    return custom.endsWith('/') ? custom : `${custom}/`;
  }
  return new URL('./ort/', window.location.href).href;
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
  const [theme, setTheme] = useState<ThemeMode>(detectInitialTheme);
  const t = TRANSLATIONS[lang];

  const [selectedModelId, setSelectedModelId] = useState<string>(DEFAULT_MODEL_ID);
  const [cacheStates, setCacheStates] =
    useState<Record<string, ModelCacheState>>(buildInitialCacheStates);
  const [preferWebGpu, setPreferWebGpu] = useState(true);
  const [whisperLanguage, setWhisperLanguage] = useState<string>('auto');
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  const [modelModalOpen, setModelModalOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyItems, setHistoryItems] = useState<HistoryEntry[]>([]);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [progress, setProgress] = useState<PipelineProgress>({
    stage: 'idle',
    progress: 0,
    message: '',
  });
  const [liveSegments, setLiveSegments] = useState<TranscriptSegment[]>([]);
  const [result, setResult] = useState<TranscriptionResult | null>(null);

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
  const activeModelCache = cacheStates[selectedModelId] ?? {
    status: 'idle',
    progress: 0,
    downloadedBytes: 0,
    totalBytes: activeModel.sizeMB * 1024 * 1024,
  };

  const isRunning =
    progress.stage === 'extract' ||
    progress.stage === 'vad' ||
    progress.stage === 'load_model' ||
    progress.stage === 'transcribe';

  // Sync theme class & document language
  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  // Load saved history on mount
  useEffect(() => {
    void loadHistory().then(setHistoryItems);
  }, []);

  const handleLangChange = (nextLang: Language) => {
    setLang(nextLang);
    try {
      localStorage.setItem('giga_transcribe_lang', nextLang);
    } catch {
      // ignore
    }
  };

  const handleToggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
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

  // Initialize Worker, check cached models, and preload default model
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
        setLiveSegments((prev) => [...prev, msg.segment]);
      } else if (msg.type === 'done') {
        if (msg.jobId !== activeJobIdRef.current) return;
        const meta = activeJobMetaRef.current;
        if (meta) {
          const finalResult: TranscriptionResult = {
            fileName: meta.fileName,
            fileSizeBytes: meta.fileSizeBytes,
            durationSec: meta.durationSec,
            modelId: meta.modelId,
            modelName: meta.modelName,
            backend: msg.backend,
            elapsedSec: msg.elapsedSec,
            cancelled: msg.cancelled,
            segments: msg.segments,
          };
          setResult(finalResult);
          setCacheStates((prev) => ({
            ...prev,
            [meta.modelId]: {
              status: 'cached',
              progress: 1,
              downloadedBytes: getModelById(meta.modelId).sizeMB * 1024 * 1024,
              totalBytes: getModelById(meta.modelId).sizeMB * 1024 * 1024,
            },
          }));
          if (msg.segments.length > 0) {
            void saveHistoryEntry(finalResult).then(setHistoryItems);
          }
        }
        setLiveSegments(msg.segments);
        setProgress({
          stage: msg.cancelled ? 'cancelled' : 'done',
          progress: 1,
          message: '',
          backend: msg.backend,
        });
        activeJobIdRef.current = null;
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

      if (!cachedIds.has(DEFAULT_MODEL_ID) && navigator.onLine) {
        triggerPreload(DEFAULT_MODEL_ID);
      }
    };
    void bootstrapCache();

    return () => {
      worker.terminate();
      workerRef.current = null;
    };
  }, [triggerPreload]);

  // PWA install prompt listener
  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', onBeforeInstall);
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
  };

  const handleStart = async () => {
    if (!selectedFile || !workerRef.current || isRunning) return;

    workerRef.current.postMessage({ type: 'cancel_preload' } satisfies WorkerRequest);

    const jobId = `job-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    activeJobIdRef.current = jobId;
    setLiveSegments([]);
    setResult(null);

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
        vadMode: 'silero',
        whisperLanguage,
        preferWebGpu,
        ortWasmBaseUrl: getOrtWasmBaseUrl(),
      };

      workerRef.current.postMessage(req, [extracted.pcm.buffer]);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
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

  const handleDeleteHistoryItem = async (id: string) => {
    const updated = await deleteHistoryEntry(id);
    setHistoryItems(updated);
  };

  const handleClearHistory = async () => {
    await clearHistory();
    setHistoryItems([]);
  };

  return (
    <TooltipProvider delayDuration={200}>
      <div className="flex min-h-screen flex-col">
        <Header
          lang={lang}
          onLangChange={handleLangChange}
          theme={theme}
          onToggleTheme={handleToggleTheme}
          t={t}
          historyCount={historyItems.length}
          onOpenHistory={() => setHistoryOpen(true)}
          canInstallPwa={Boolean(installPrompt)}
          onInstallPwa={() => void handleInstallPwa()}
        />

        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-5 px-4 py-7 sm:px-6 sm:py-10">
          {/* Concise human-centered intro right above the dropzone */}
          <section className="space-y-1.5">
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              {t.heroTitle}
            </h1>
            <p className="max-w-2xl text-sm text-muted-foreground sm:text-base">
              {t.heroSubtitle}
            </p>
          </section>

          {/* First-screen workspace: upload + mic + compact model/WebGPU bar */}
          <FileDropzone
            t={t}
            selectedFile={selectedFile}
            activeModel={activeModel}
            activeModelCache={activeModelCache}
            isRunning={isRunning}
            whisperLanguage={whisperLanguage}
            preferWebGpu={preferWebGpu}
            onFileSelected={setSelectedFile}
            onOpenModelModal={() => setModelModalOpen(true)}
            onWhisperLanguageChange={setWhisperLanguage}
            onPreferWebGpuChange={setPreferWebGpu}
            onStart={() => void handleStart()}
            onCancel={handleCancel}
          />

          {/* Live progress & counters */}
          <ProgressPanel t={t} progress={progress} segments={liveSegments} />

          {/* Preview-focused result card with statistics & multi-format downloads */}
          <ResultCard t={t} result={result} />

          {/* Subtle recent history strip when idle */}
          {!isRunning && historyItems.length > 0 && (
            <section className="pt-2">
              <div className="mb-2 flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                  <History className="size-3.5" />
                  {t.historyTitle}
                </span>
                {historyItems.length > 3 && (
                  <button
                    type="button"
                    onClick={() => setHistoryOpen(true)}
                    className="cursor-pointer text-xs font-medium text-primary hover:underline"
                  >
                    {t.historyButton} ({historyItems.length})
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {historyItems.slice(0, 3).map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => setResult(entry.result)}
                    className="flex cursor-pointer flex-col justify-between rounded-xl border bg-card p-3 text-left transition hover:border-primary/50"
                  >
                    <p className="truncate text-xs font-semibold">{entry.result.fileName}</p>
                    <p className="mt-1 line-clamp-1 text-[11px] text-muted-foreground">
                      {entry.previewText}
                    </p>
                    <div className="mt-2 flex items-center gap-1.5 text-[11px] text-muted-foreground tabular-nums">
                      <span>
                        {entry.wordCount} {t.wordsShort}
                      </span>
                      <span>·</span>
                      <span>{formatHms(entry.result.durationSec)}</span>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}
        </main>

        <footer className="mt-auto border-t py-4 text-xs text-muted-foreground">
          <div className="mx-auto flex max-w-4xl items-center justify-between px-4 sm:px-6">
            <span>GigaTranscribe</span>
            <a
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 font-medium text-foreground/80 transition hover:text-primary"
            >
              <GithubIcon className="size-3.5" />
              github.com/VibeXAI/giga-transcribe
            </a>
          </div>
        </footer>

        {/* Model Selection Table Modal */}
        <ModelPickerModal
          open={modelModalOpen}
          onOpenChange={setModelModalOpen}
          lang={lang}
          t={t}
          selectedModelId={selectedModelId}
          cacheStates={cacheStates}
          disabled={isRunning}
          onSelectModel={(modelId) => {
            setSelectedModelId(modelId);
            if (cacheStates[modelId]?.status === 'idle' && navigator.onLine) {
              triggerPreload(modelId);
            }
          }}
          onDownloadModel={triggerPreload}
          onCancelDownload={handleCancelDownload}
          onDeleteCache={(id) => void handleDeleteCache(id)}
        />

        {/* Client-side History Drawer */}
        <HistorySheet
          open={historyOpen}
          onOpenChange={setHistoryOpen}
          lang={lang}
          t={t}
          items={historyItems}
          onSelectEntry={(entry) => setResult(entry.result)}
          onDeleteEntry={(id) => void handleDeleteHistoryItem(id)}
          onClearAll={() => void handleClearHistory()}
        />
      </div>
    </TooltipProvider>
  );
}

export default App;
