import {
  Captions,
  Check,
  ChevronDown,
  Copy,
  Download,
  FileText,
  MoreHorizontal,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { Translations } from '@/i18n/translations';
import { downloadExport, formatHms, toTxt } from '@/lib/exporters';
import { computeTranscriptStats } from '@/lib/stats';
import type { TranscriptionResult } from '@/lib/types';

interface ResultCardProps {
  t: Translations;
  result: TranscriptionResult | null;
}

export function ResultCard({ t, result }: ResultCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);

  const stats = useMemo(
    () => (result ? computeTranscriptStats(result.segments) : null),
    [result],
  );

  const fullText = useMemo(
    () => (result ? toTxt(result.segments).trim() : ''),
    [result],
  );

  if (!result || !stats) return null;

  const handleCopy = async () => {
    if (!fullText) return;
    try {
      await navigator.clipboard.writeText(fullText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <Card className="shadow-sm">
      <CardHeader className="pb-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle className="text-base">{t.resultTitle}</CardTitle>
            <Badge variant="secondary" className="font-normal text-xs">
              {result.fileName}
            </Badge>
            {result.cancelled && (
              <Badge variant="outline" className="text-xs text-amber-600 dark:text-amber-400">
                {t.partialBadge}
              </Badge>
            )}
          </div>

          {stats.wordCount > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={() => void handleCopy()}
              className="cursor-pointer gap-1.5"
            >
              {copied ? (
                <Check className="size-3.5 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <Copy className="size-3.5" />
              )}
              {copied ? t.copied : t.copyText}
            </Button>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {stats.wordCount === 0 ? (
          <div className="rounded-lg border bg-muted/40 p-4 text-sm text-muted-foreground">
            {t.resultEmptySpeech}
          </div>
        ) : (
          <>
            {/* Key statistics tiles */}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="rounded-xl border bg-muted/30 px-3.5 py-2.5">
                <div className="text-xs text-muted-foreground">{t.statWords}</div>
                <div className="mt-0.5 text-xl font-semibold tabular-nums">
                  {stats.wordCount.toLocaleString()}
                </div>
              </div>

              <div className="rounded-xl border bg-muted/30 px-3.5 py-2.5">
                <div className="text-xs text-muted-foreground">{t.statSentences}</div>
                <div className="mt-0.5 text-xl font-semibold tabular-nums">
                  {stats.sentenceCount.toLocaleString()}
                </div>
              </div>

              <div className="rounded-xl border bg-muted/30 px-3.5 py-2.5">
                <div className="text-xs text-muted-foreground">{t.statSegments}</div>
                <div className="mt-0.5 text-xl font-semibold tabular-nums">
                  {stats.segmentCount.toLocaleString()}
                </div>
              </div>

              <div className="rounded-xl border bg-muted/30 px-3.5 py-2.5">
                <div className="text-xs text-muted-foreground">{t.statDuration}</div>
                <div className="mt-0.5 text-xl font-semibold tabular-nums">
                  {formatHms(result.durationSec)}
                </div>
              </div>
            </div>

            {/* Compact preview box (no giant wall of text by default) */}
            <div className="rounded-xl border bg-muted/25 p-3.5">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">
                  {t.previewLabel}
                </span>
                {stats.isTruncated && (
                  <button
                    type="button"
                    onClick={() => setExpanded((v) => !v)}
                    className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-primary hover:underline"
                  >
                    {expanded ? t.hideFullText : t.showFullText}
                    <ChevronDown
                      className={`size-3.5 transition-transform ${expanded ? 'rotate-180' : ''}`}
                    />
                  </button>
                )}
              </div>

              <p
                className={`text-sm leading-relaxed text-foreground/90 ${
                  expanded ? 'max-h-72 overflow-y-auto whitespace-pre-wrap' : ''
                }`}
              >
                {expanded ? fullText : stats.previewText}
              </p>
            </div>

            {/* Download formats */}
            <div className="space-y-2 border-t pt-3.5">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => downloadExport(result, 'txt')}
                  className="cursor-pointer gap-1.5"
                >
                  <FileText className="size-4" />
                  {t.downloadTxt}
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => downloadExport(result, 'srt')}
                  className="cursor-pointer gap-1.5"
                >
                  <Captions className="size-4 text-primary" />
                  {t.downloadSrt}
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => downloadExport(result, 'vtt')}
                  className="cursor-pointer gap-1.5"
                >
                  <Captions className="size-4" />
                  {t.downloadVtt}
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => downloadExport(result, 'txt-ts')}
                  className="cursor-pointer gap-1.5"
                >
                  <Download className="size-3.5" />
                  {t.downloadTxtTs}
                </Button>

                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="cursor-pointer gap-1"
                    >
                      <MoreHorizontal className="size-4" />
                      {t.moreFormats}
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem
                      onClick={() => downloadExport(result, 'md')}
                      className="cursor-pointer"
                    >
                      {t.downloadMd}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => downloadExport(result, 'json')}
                      className="cursor-pointer"
                    >
                      {t.downloadJson}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>

              <p className="text-[11px] text-muted-foreground">{t.subtitlesHint}</p>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
