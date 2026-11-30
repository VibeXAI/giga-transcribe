export type Language = 'en' | 'ru';

export type ModelEngine = 'gigaam-ctc' | 'gigaam-rnnt' | 'whisper';

export type ModelTier = 'recommended' | 'accuracy' | 'mobile' | 'multilingual' | 'fast';

export type ExportFormat = 'txt' | 'txt-ts' | 'md' | 'srt' | 'vtt' | 'json';

export type ExecutionBackend = 'webgpu' | 'wasm';

export type VadMode = 'silero' | 'fixed';

export interface LocalizedText {
  en: string;
  ru: string;
}

export interface ModelFileSpec {
  key: string;
  url: string;
  sizeBytes: number;
}

export interface ModelSpec {
  id: string;
  name: string;
  shortName: string;
  engine: ModelEngine;
  defaultModel?: boolean;
  tier: ModelTier;
  badge: LocalizedText;
  tagline: LocalizedText;
  description: LocalizedText;
  languages: LocalizedText;
  hasPunctuation: boolean;
  sizeMB: number;
  ramRecommendedGB: number;
  mobileFriendly: 'great' | 'moderate' | 'desktop';
  speedRating: 1 | 2 | 3 | 4 | 5;
  qualityRating: 1 | 2 | 3 | 4 | 5;
  pros: LocalizedText[];
  cons: LocalizedText[];
  /** Files fetched directly by our custom GigaAM ONNX engine */
  files?: ModelFileSpec[];
  /** Hugging Face repo id for @huggingface/transformers Whisper pipeline */
  hfRepoId?: string;
  /** Optional language override for Whisper */
  supportsLanguageSelect?: boolean;
}

export interface ModelCacheState {
  status: 'idle' | 'downloading' | 'cached' | 'error';
  progress: number; // 0..1
  downloadedBytes: number;
  totalBytes: number;
  error?: string;
}

export interface SpeechChunk {
  start: number;
  end: number;
}

export interface TranscriptSegment {
  index: number;
  start: number;
  end: number;
  text: string;
}

export interface TranscriptionResult {
  fileName: string;
  fileSizeBytes: number;
  durationSec: number;
  modelId: string;
  modelName: string;
  backend: ExecutionBackend;
  elapsedSec: number;
  cancelled: boolean;
  segments: TranscriptSegment[];
}

export type PipelineStage =
  | 'idle'
  | 'extract'
  | 'vad'
  | 'load_model'
  | 'transcribe'
  | 'done'
  | 'cancelled'
  | 'error';

export interface PipelineProgress {
  stage: PipelineStage;
  progress: number; // 0..1
  message: string;
  currentChunk?: number;
  totalChunks?: number;
  audioPosSec?: number;
  audioDurationSec?: number;
  speedX?: number;
  etaSec?: number;
  backend?: ExecutionBackend;
}

/** Messages from Main Thread -> Transcription Worker */
export type WorkerRequest =
  | {
      type: 'preload';
      modelId: string;
      ortWasmBaseUrl: string;
    }
  | {
      type: 'cancel_preload';
    }
  | {
      type: 'transcribe';
      jobId: string;
      modelId: string;
      pcm: Float32Array;
      durationSec: number;
      vadMode: VadMode;
      whisperLanguage?: string;
      preferWebGpu: boolean;
      ortWasmBaseUrl: string;
    }
  | {
      type: 'cancel';
      jobId: string;
    }
  | {
      type: 'evict_model';
      modelId: string;
    };

/** Messages from Transcription Worker -> Main Thread */
export type WorkerResponse =
  | {
      type: 'preload_progress';
      modelId: string;
      progress: number;
      downloadedBytes: number;
      totalBytes: number;
    }
  | {
      type: 'preload_done';
      modelId: string;
    }
  | {
      type: 'preload_error';
      modelId: string;
      error: string;
      aborted?: boolean;
    }
  | {
      type: 'stage';
      jobId: string;
      stage: PipelineStage;
      progress: number;
      currentChunk?: number;
      totalChunks?: number;
      audioPosSec?: number;
      audioDurationSec?: number;
      speedX?: number;
      etaSec?: number;
      backend?: ExecutionBackend;
      detail?: string;
    }
  | {
      type: 'segment';
      jobId: string;
      segment: TranscriptSegment;
    }
  | {
      type: 'done';
      jobId: string;
      segments: TranscriptSegment[];
      backend: ExecutionBackend;
      elapsedSec: number;
      cancelled: boolean;
    }
  | {
      type: 'error';
      jobId: string;
      error: string;
    };
