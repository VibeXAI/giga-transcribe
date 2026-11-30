import { AlertCircle, Clock, Gauge, Loader2 } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import type { Translations } from '@/i18n/translations';
import { formatHms } from '@/lib/exporters';
import { computeTranscriptStats } from '@/lib/stats';
import type { PipelineProgress, PipelineStage, TranscriptSegment } from '@/lib/types';

interface ProgressPanelProps {
  t: Translations;
  progress: PipelineProgress;
  segments: TranscriptSegment[];
}

export function ProgressPanel({ t, progress, segments }: ProgressPanelProps) {
  if (
    progress.stage === 'idle' ||
    progress.stage === 'done' ||
    progress.stage === 'cancelled'
  ) {
    return null;
  }

  const stageLabels: Record<PipelineStage, string> = {
    idle: '',
    extract: t.stageExtract,
    vad: t.stageVad,
    load_model: t.stageLoadModel,
    transcribe: t.stageTranscribe,
    done: t.stageDone,
    cancelled: t.stageCancelled,
    error: t.stageError,
  };

  if (progress.stage === 'error') {
    return (
      <Card className="border-destructive/40 bg-destructive/5 py-0">
        <CardContent className="flex items-start gap-3 p-4 text-sm">
          <AlertCircle className="mt-0.5 size-4 shrink-0 text-destructive" />
          <div>
            <p className="font-semibold text-destructive">{t.stageError}</p>
            {progress.message && (
              <p className="mt-0.5 text-xs text-muted-foreground">{progress.message}</p>
            )}
          </div>
        </CardContent>
      </Card>
    );
  }

  const pct = Math.min(100, Math.max(2, Math.round(progress.progress * 100)));
  const stats = computeTranscriptStats(segments);

  return (
    <Card className="py-0 shadow-xs">
      <CardContent className="space-y-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Loader2 className="size-4 animate-spin text-primary" />
            <span className="text-sm font-medium">{stageLabels[progress.stage]}</span>
          </div>

          <div className="flex items-center gap-3 text-xs text-muted-foreground tabular-nums">
            {progress.currentChunk !== undefined && progress.totalChunks !== undefined && (
              <span>
                {progress.currentChunk} / {progress.totalChunks}
              </span>
            )}
            <span className="font-semibold text-foreground">{pct}%</span>
          </div>
        </div>

        <Progress value={pct} className="h-2" />

        {/* Live counters */}
        <div className="grid grid-cols-2 gap-2 pt-1 sm:grid-cols-4">
          <div className="rounded-lg border bg-muted/35 px-3 py-2">
            <div className="text-[11px] text-muted-foreground">{t.statWords}</div>
            <div className="text-sm font-semibold tabular-nums">{stats.wordCount}</div>
          </div>

          <div className="rounded-lg border bg-muted/35 px-3 py-2">
            <div className="text-[11px] text-muted-foreground">{t.statSentences}</div>
            <div className="text-sm font-semibold tabular-nums">{stats.sentenceCount}</div>
          </div>

          <div className="rounded-lg border bg-muted/35 px-3 py-2">
            <div className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
              <Gauge className="size-3" />
              {t.statSpeed}
            </div>
            <div className="text-sm font-semibold tabular-nums">
              {progress.speedX && progress.speedX > 0 ? `${progress.speedX.toFixed(1)}×` : '—'}
            </div>
          </div>

          <div className="rounded-lg border bg-muted/35 px-3 py-2">
            <div className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
              <Clock className="size-3" />
              {t.statEta}
            </div>
            <div className="text-sm font-semibold tabular-nums">
              {progress.etaSec !== undefined && progress.etaSec > 0
                ? formatHms(progress.etaSec)
                : '—'}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
