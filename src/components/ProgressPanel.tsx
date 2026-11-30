import { AlertTriangle, CheckCircle2, Clock, Cpu, Gauge, Loader2, Sparkles } from 'lucide-react';
import type { Translations } from '../i18n/translations';
import { formatHms } from '../lib/exporters';
import type { PipelineProgress, PipelineStage } from '../lib/types';

interface ProgressPanelProps {
  t: Translations;
  progress: PipelineProgress;
  segmentCount: number;
}

const ORDERED_STAGES: PipelineStage[] = ['extract', 'vad', 'load_model', 'transcribe'];

export function ProgressPanel({ t, progress, segmentCount }: ProgressPanelProps) {
  if (progress.stage === 'idle') return null;

  const stageLabel: Record<PipelineStage, string> = {
    idle: '',
    extract: t.stageExtract,
    vad: t.stageVad,
    load_model: t.stageLoadModel,
    transcribe: t.stageTranscribe,
    done: t.stageDone,
    cancelled: t.stageCancelled,
    error: t.stageError,
  };

  const pct = Math.min(100, Math.max(0, Math.round(progress.progress * 100)));
  const isError = progress.stage === 'error';
  const isDone = progress.stage === 'done';
  const isCancelled = progress.stage === 'cancelled';
  const isActive = !isError && !isDone && !isCancelled;

  const activeIdx = ORDERED_STAGES.indexOf(progress.stage);

  return (
    <section
      className={`rounded-2xl border p-4 transition ${
        isError
          ? 'border-rose-500/40 bg-rose-950/20'
          : isDone
            ? 'border-emerald-500/35 bg-emerald-950/15'
            : isCancelled
              ? 'border-amber-500/35 bg-amber-950/15'
              : 'border-indigo-500/35 bg-slate-900/75'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          {isActive && <Loader2 className="h-4 w-4 animate-spin text-indigo-400" />}
          {isDone && <CheckCircle2 className="h-4 w-4 text-emerald-400" />}
          {(isError || isCancelled) && (
            <AlertTriangle
              className={`h-4 w-4 ${isError ? 'text-rose-400' : 'text-amber-400'}`}
            />
          )}
          <span className="text-sm font-semibold text-white">
            {progress.message || stageLabel[progress.stage]}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300">
          {progress.backend && (
            <span className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5 text-[11px] font-medium uppercase text-sky-300">
              {progress.backend === 'webgpu' ? (
                <Sparkles className="h-3 w-3" />
              ) : (
                <Cpu className="h-3 w-3" />
              )}
              {progress.backend}
            </span>
          )}
          {progress.speedX !== undefined && progress.speedX > 0 && (
            <span className="inline-flex items-center gap-1">
              <Gauge className="h-3.5 w-3.5 text-sky-400" />
              {t.speedLabel}: <strong className="text-white">{progress.speedX.toFixed(1)}x</strong>
            </span>
          )}
          {progress.etaSec !== undefined && progress.etaSec > 0 && isActive && (
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5 text-indigo-400" />
              {t.etaLabel}: <strong className="text-white">{formatHms(progress.etaSec)}</strong>
            </span>
          )}
          {segmentCount > 0 && (
            <span>
              {t.segmentsCount}: <strong className="text-white">{segmentCount}</strong>
            </span>
          )}
          {!isError && <span className="font-mono font-semibold text-indigo-300">{pct}%</span>}
        </div>
      </div>

      {/* Progress bar */}
      {!isError && (
        <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className={`h-full rounded-full transition-all duration-200 ${
              isDone
                ? 'bg-emerald-500'
                : isCancelled
                  ? 'bg-amber-500'
                  : 'bg-gradient-to-r from-indigo-500 via-violet-500 to-sky-400'
            }`}
            style={{ width: `${Math.max(isActive ? 2 : 0, pct)}%` }}
          />
        </div>
      )}

      {/* Stage pills */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
        <div className="flex flex-wrap items-center gap-1.5">
          {ORDERED_STAGES.map((stage, idx) => {
            const completed = isDone || (activeIdx > idx && activeIdx !== -1);
            const current = stage === progress.stage;
            return (
              <span
                key={stage}
                className={`rounded-md px-2 py-0.5 ${
                  current
                    ? 'bg-indigo-500/20 font-semibold text-indigo-300'
                    : completed
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : 'bg-slate-800/70 text-slate-500'
                }`}
              >
                {idx + 1}. {stage === 'extract' ? 'Audio' : stage === 'vad' ? 'VAD' : stage === 'load_model' ? 'Model' : 'ASR'}
              </span>
            );
          })}
        </div>

        {progress.currentChunk !== undefined && progress.totalChunks !== undefined && (
          <span className="font-mono">
            {progress.currentChunk}/{progress.totalChunks}
            {progress.audioPosSec !== undefined && progress.audioDurationSec !== undefined
              ? ` · ${formatHms(progress.audioPosSec)} / ${formatHms(progress.audioDurationSec)}`
              : ''}
          </span>
        )}
      </div>
    </section>
  );
}
