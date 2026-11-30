import { Check, Copy, Download, FileText, Search, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { Translations } from '../i18n/translations';
import { downloadExport, formatHms, toTxt } from '../lib/exporters';
import type { ExportFormat, TranscriptSegment, TranscriptionResult } from '../lib/types';

interface TranscriptViewProps {
  t: Translations;
  segments: TranscriptSegment[];
  result: TranscriptionResult | null;
  isCancelled: boolean;
  onClear: () => void;
}

const EXPORT_BUTTONS: Array<{ format: ExportFormat; label: string }> = [
  { format: 'txt', label: 'TXT' },
  { format: 'txt-ts', label: 'TXT+TS' },
  { format: 'md', label: 'MD' },
  { format: 'srt', label: 'SRT' },
  { format: 'vtt', label: 'VTT' },
  { format: 'json', label: 'JSON' },
];

export function TranscriptView({
  t,
  segments,
  result,
  isCancelled,
  onClear,
}: TranscriptViewProps) {
  const [viewMode, setViewMode] = useState<'timestamps' | 'plain'>('timestamps');
  const [query, setQuery] = useState('');
  const [copied, setCopied] = useState(false);

  const filteredSegments = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return segments;
    return segments.filter((s) => s.text.toLowerCase().includes(q));
  }, [segments, query]);

  const plainText = useMemo(() => toTxt(filteredSegments), [filteredSegments]);

  const handleCopy = async () => {
    const textToCopy = toTxt(segments).trim();
    if (!textToCopy) return;
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // fallback
    }
  };

  const buildExportResult = (): TranscriptionResult => {
    if (result) return result;
    return {
      fileName: 'transcript',
      fileSizeBytes: 0,
      durationSec: segments.length > 0 ? segments[segments.length - 1].end : 0,
      modelId: 'local',
      modelName: 'Local Model',
      backend: 'wasm',
      elapsedSec: 0,
      cancelled: isCancelled,
      segments,
    };
  };

  return (
    <section className="rounded-2xl border border-slate-800/90 bg-slate-900/55 p-5 shadow-xl shadow-black/20">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <FileText className="h-5 w-5 text-indigo-400" />
          <h2 className="text-lg font-semibold text-white">{t.transcriptTitle}</h2>
          {segments.length > 0 && (
            <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-xs font-medium text-slate-300">
              {segments.length}
            </span>
          )}
        </div>

        {segments.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {/* View toggle */}
            <div className="inline-flex rounded-lg border border-slate-800 bg-slate-950 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setViewMode('timestamps')}
                className={`rounded-md px-2.5 py-1 transition cursor-pointer ${
                  viewMode === 'timestamps'
                    ? 'bg-slate-800 font-medium text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {t.viewTimestamps}
              </button>
              <button
                type="button"
                onClick={() => setViewMode('plain')}
                className={`rounded-md px-2.5 py-1 transition cursor-pointer ${
                  viewMode === 'plain'
                    ? 'bg-slate-800 font-medium text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {t.viewPlain}
              </button>
            </div>

            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-100 transition hover:border-indigo-500/60 hover:bg-indigo-500/20 cursor-pointer"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copied ? t.copied : t.copyText}
            </button>

            <button
              type="button"
              onClick={onClear}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-400 transition hover:border-rose-500/40 hover:text-rose-300 cursor-pointer"
              title={t.clearResult}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {isCancelled && segments.length > 0 && (
        <div className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
          {t.partialNotice}
        </div>
      )}

      {segments.length > 0 && (
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          {/* Search */}
          <div className="relative flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.searchPlaceholder}
              className="w-full rounded-lg border border-slate-800 bg-slate-950/80 py-1.5 pr-3 pl-8 text-xs text-slate-100 placeholder:text-slate-500 outline-none focus:border-indigo-500"
            />
          </div>

          {/* Multi-format export */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 inline-flex items-center gap-1 text-xs text-slate-400">
              <Download className="h-3.5 w-3.5" />
              {t.exportLabel}:
            </span>
            {EXPORT_BUTTONS.map((btn) => (
              <button
                key={btn.format}
                type="button"
                onClick={() => downloadExport(buildExportResult(), btn.format)}
                className="rounded-md border border-slate-700/90 bg-slate-800/80 px-2.5 py-1 text-[11px] font-semibold text-slate-200 transition hover:border-indigo-500/60 hover:bg-indigo-500/20 hover:text-white cursor-pointer"
              >
                {btn.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Body */}
      <div className="mt-4 max-h-[540px] overflow-y-auto rounded-xl border border-slate-800/80 bg-slate-950/70 p-4">
        {segments.length === 0 ? (
          <p className="py-12 text-center text-sm text-slate-500">{t.transcriptEmpty}</p>
        ) : viewMode === 'plain' ? (
          <div className="whitespace-pre-wrap text-sm leading-7 text-slate-200">{plainText}</div>
        ) : (
          <div className="space-y-2.5">
            {filteredSegments.map((seg) => (
              <div
                key={seg.index}
                className="flex flex-col gap-1 rounded-lg border border-slate-800/50 bg-slate-900/40 px-3 py-2 sm:flex-row sm:items-baseline sm:gap-3"
              >
                <span className="shrink-0 font-mono text-[11px] font-medium text-indigo-400">
                  [{formatHms(seg.start)} – {formatHms(seg.end)}]
                </span>
                <p className="text-sm leading-relaxed text-slate-200">{seg.text}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
