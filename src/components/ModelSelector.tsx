import {
  Check,
  CheckCircle2,
  Download,
  HardDrive,
  Laptop,
  Loader2,
  MinusCircle,
  PlusCircle,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import type { Translations } from '../i18n/translations';
import { formatBytes } from '../lib/audio';
import type { Language, ModelCacheState, ModelSpec } from '../lib/types';
import { MODEL_CATALOG } from '../models/catalog';

interface ModelSelectorProps {
  lang: Language;
  t: Translations;
  selectedModelId: string;
  cacheStates: Record<string, ModelCacheState>;
  disabled: boolean;
  storageUsageBytes: number | null;
  onSelectModel: (modelId: string) => void;
  onDownloadModel: (modelId: string) => void;
  onCancelDownload: () => void;
  onDeleteCache: (modelId: string) => void;
}

function RatingDots({ value, max = 5, accent }: { value: number; max?: number; accent: string }) {
  return (
    <span className="inline-flex items-center gap-0.5">
      {Array.from({ length: max }).map((_, idx) => (
        <span
          key={idx}
          className={`h-1.5 w-3 rounded-full ${idx < value ? accent : 'bg-slate-800'}`}
        />
      ))}
    </span>
  );
}

function tierBadgeClass(tier: ModelSpec['tier']): string {
  switch (tier) {
    case 'recommended':
      return 'border-indigo-500/40 bg-indigo-500/15 text-indigo-300';
    case 'accuracy':
      return 'border-violet-500/40 bg-violet-500/15 text-violet-300';
    case 'mobile':
      return 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300';
    case 'multilingual':
      return 'border-sky-500/40 bg-sky-500/15 text-sky-300';
    case 'fast':
      return 'border-amber-500/40 bg-amber-500/15 text-amber-300';
  }
}

export function ModelSelector({
  lang,
  t,
  selectedModelId,
  cacheStates,
  disabled,
  storageUsageBytes,
  onSelectModel,
  onDownloadModel,
  onCancelDownload,
  onDeleteCache,
}: ModelSelectorProps) {
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold text-white">{t.modelsTitle}</h2>
          <p className="mt-0.5 text-sm text-slate-400">{t.modelsSubtitle}</p>
        </div>
        {storageUsageBytes !== null && storageUsageBytes > 0 && (
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-1.5 text-xs text-slate-300">
            <HardDrive className="h-3.5 w-3.5 text-slate-400" />
            <span>{t.storageUsed}:</span>
            <span className="font-semibold text-white">{formatBytes(storageUsageBytes)}</span>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {MODEL_CATALOG.map((model) => {
          const isSelected = model.id === selectedModelId;
          const state = cacheStates[model.id] ?? {
            status: 'idle',
            progress: 0,
            downloadedBytes: 0,
            totalBytes: model.sizeMB * 1024 * 1024,
          };

          const mobileLabel =
            model.mobileFriendly === 'great'
              ? t.mobileGreat
              : model.mobileFriendly === 'moderate'
                ? t.mobileModerate
                : t.mobileDesktop;

          return (
            <article
              key={model.id}
              onClick={() => {
                if (!disabled) onSelectModel(model.id);
              }}
              className={`group relative flex flex-col justify-between rounded-2xl border p-4 transition-all ${
                disabled ? 'cursor-default' : 'cursor-pointer'
              } ${
                isSelected
                  ? 'border-indigo-500/80 bg-slate-900/90 shadow-lg shadow-indigo-500/10 ring-1 ring-indigo-500/40'
                  : 'border-slate-800/90 bg-slate-900/45 hover:border-slate-700 hover:bg-slate-900/70'
              }`}
            >
              <div>
                {/* Header row */}
                <div className="flex items-start justify-between gap-2">
                  <span
                    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${tierBadgeClass(
                      model.tier,
                    )}`}
                  >
                    {model.badge[lang]}
                  </span>

                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                      isSelected
                        ? 'bg-indigo-500 text-white'
                        : 'border border-slate-700 text-slate-400 group-hover:border-slate-600 group-hover:text-slate-200'
                    }`}
                  >
                    {isSelected && <Check className="h-3 w-3" />}
                    {isSelected ? t.modelSelected : t.modelSelect}
                  </span>
                </div>

                {/* Title & tagline */}
                <h3 className="mt-3 text-base font-semibold text-white">{model.name}</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">
                  {model.tagline[lang]}
                </p>

                {/* Metrics grid */}
                <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 rounded-xl border border-slate-800/80 bg-slate-950/60 p-2.5 text-[11px]">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-slate-400">{t.modelSize}</span>
                    <span className="font-semibold text-slate-200">~{model.sizeMB} MB</span>
                  </div>
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-slate-400">{t.modelPunctuation}</span>
                    <span
                      className={`font-semibold ${
                        model.hasPunctuation ? 'text-emerald-400' : 'text-slate-400'
                      }`}
                    >
                      {model.hasPunctuation ? t.yes : t.no}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-slate-400">{t.modelSpeed}</span>
                    <RatingDots value={model.speedRating} accent="bg-sky-400" />
                  </div>
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-slate-400">{t.modelQuality}</span>
                    <RatingDots value={model.qualityRating} accent="bg-indigo-400" />
                  </div>
                  <div className="col-span-2 flex items-center justify-between gap-2 border-t border-slate-800/70 pt-1.5">
                    <span className="text-slate-400">{model.languages[lang]}</span>
                    <span className="inline-flex items-center gap-1 text-slate-300">
                      {model.mobileFriendly === 'great' ? (
                        <Smartphone className="h-3 w-3 text-emerald-400" />
                      ) : (
                        <Laptop className="h-3 w-3 text-slate-400" />
                      )}
                      {mobileLabel}
                    </span>
                  </div>
                </div>

                {/* Pros & Cons */}
                <div className="mt-3 space-y-2 text-xs">
                  <div>
                    <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-emerald-400/90">
                      {t.modelPros}
                    </div>
                    <ul className="space-y-1">
                      {model.pros.map((pro, idx) => (
                        <li key={idx} className="flex items-start gap-1.5 text-slate-300">
                          <PlusCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                          <span className="leading-snug">{pro[lang]}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-rose-400/90">
                      {t.modelCons}
                    </div>
                    <ul className="space-y-1">
                      {model.cons.map((con, idx) => (
                        <li key={idx} className="flex items-start gap-1.5 text-slate-400">
                          <MinusCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400/80" />
                          <span className="leading-snug">{con[lang]}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>

              {/* Cache / Download footer */}
              <div
                className="mt-4 border-t border-slate-800/80 pt-3"
                onClick={(e) => e.stopPropagation()}
              >
                {state.status === 'downloading' && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-1.5 font-medium text-indigo-300">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        {t.modelDownloading} {Math.round(state.progress * 100)}%
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {formatBytes(state.downloadedBytes)} / {formatBytes(state.totalBytes)}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-sky-400 transition-all duration-200"
                        style={{ width: `${Math.max(3, Math.round(state.progress * 100))}%` }}
                      />
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={onCancelDownload}
                        className="inline-flex items-center gap-1 text-[11px] text-slate-400 transition hover:text-rose-300 cursor-pointer"
                      >
                        <X className="h-3 w-3" />
                        {t.modelCancelDownload}
                      </button>
                    </div>
                  </div>
                )}

                {state.status === 'cached' && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400">
                      <CheckCircle2 className="h-4 w-4" />
                      {t.modelCached}
                    </span>
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => onDeleteCache(model.id)}
                      title={t.modelDeleteCache}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-slate-400 transition hover:bg-rose-500/10 hover:text-rose-300 disabled:opacity-40 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                {(state.status === 'idle' || state.status === 'error') && (
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`truncate text-xs ${
                        state.status === 'error' ? 'text-rose-400' : 'text-slate-400'
                      }`}
                      title={state.error}
                    >
                      {state.status === 'error' ? t.modelError : t.modelNotDownloaded}
                    </span>
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => onDownloadModel(model.id)}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/90 px-2.5 py-1.5 text-xs font-medium text-slate-100 transition hover:border-indigo-500/60 hover:bg-indigo-500/20 disabled:opacity-40 cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" />
                      {state.status === 'error' ? t.modelRetryDownload : t.modelDownloadNow}
                    </button>
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
