import { AudioLines, Cpu, Download, ShieldCheck, Sparkles, WifiOff } from 'lucide-react';
import type { Translations } from '../i18n/translations';
import type { Language } from '../lib/types';

interface HeaderProps {
  lang: Language;
  onLangChange: (lang: Language) => void;
  t: Translations;
  webGpuAvailable: boolean;
  isOffline: boolean;
  canInstallPwa: boolean;
  onInstallPwa: () => void;
}

export function Header({
  lang,
  onLangChange,
  t,
  webGpuAvailable,
  isOffline,
  canInstallPwa,
  onInstallPwa,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/80 backdrop-blur-xl">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 via-violet-500 to-sky-400 shadow-lg shadow-indigo-500/20">
            <AudioLines className="h-5 w-5 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-semibold tracking-tight text-white sm:text-lg">
                {t.appName}
              </h1>
              <span className="hidden items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300 sm:inline-flex">
                <ShieldCheck className="h-3 w-3" />
                {t.privacyBadge}
              </span>
            </div>
            <p className="text-xs text-slate-400">{t.appSubtitle}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isOffline && (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-300">
              <WifiOff className="h-3.5 w-3.5" />
              {t.offlineReady}
            </span>
          )}

          <span
            className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium md:inline-flex ${
              webGpuAvailable
                ? 'border-sky-500/30 bg-sky-500/10 text-sky-300'
                : 'border-slate-700 bg-slate-900 text-slate-300'
            }`}
          >
            {webGpuAvailable ? (
              <Sparkles className="h-3.5 w-3.5" />
            ) : (
              <Cpu className="h-3.5 w-3.5" />
            )}
            {webGpuAvailable ? t.backendWebGpu : t.backendWasm}
          </span>

          {canInstallPwa && (
            <button
              type="button"
              onClick={onInstallPwa}
              className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-500/40 bg-indigo-500/15 px-3 py-1.5 text-xs font-medium text-indigo-200 transition hover:bg-indigo-500/25 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t.installApp}</span>
            </button>
          )}

          <div
            className="inline-flex rounded-lg border border-slate-800 bg-slate-900/90 p-0.5 text-xs font-medium"
            role="group"
            aria-label="Language"
          >
            <button
              type="button"
              onClick={() => onLangChange('en')}
              className={`rounded-md px-2.5 py-1 transition cursor-pointer ${
                lang === 'en'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => onLangChange('ru')}
              className={`rounded-md px-2.5 py-1 transition cursor-pointer ${
                lang === 'ru'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              RU
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
