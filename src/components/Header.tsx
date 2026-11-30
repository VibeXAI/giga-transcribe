import { AudioLines, Download, History, Moon, Sun } from 'lucide-react';
import { GithubIcon } from '@/components/GithubIcon';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { Translations } from '@/i18n/translations';
import type { ThemeMode } from '@/lib/theme';
import type { Language } from '@/lib/types';

const GITHUB_REPO_URL = 'https://github.com/VibeXAI/giga-transcribe';

interface HeaderProps {
  lang: Language;
  onLangChange: (lang: Language) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  t: Translations;
  historyCount: number;
  onOpenHistory: () => void;
  canInstallPwa: boolean;
  onInstallPwa: () => void;
}

export function Header({
  lang,
  onLangChange,
  theme,
  onToggleTheme,
  t,
  historyCount,
  onOpenHistory,
  canInstallPwa,
  onInstallPwa,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-4xl items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex items-center gap-2.5">
          <div className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-xs">
            <AudioLines className="size-4" />
          </div>
          <span className="text-base font-semibold tracking-tight">{t.appName}</span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onOpenHistory}
            className="cursor-pointer gap-1.5"
          >
            <History className="size-4 text-muted-foreground" />
            <span className="hidden sm:inline">{t.historyButton}</span>
            {historyCount > 0 && (
              <Badge variant="secondary" className="h-5 min-w-5 px-1.5 text-[11px]">
                {historyCount}
              </Badge>
            )}
          </Button>

          {canInstallPwa && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onInstallPwa}
              className="hidden cursor-pointer gap-1.5 sm:inline-flex"
            >
              <Download className="size-3.5" />
              <span>{t.installApp}</span>
            </Button>
          )}

          {/* Language toggle */}
          <div
            className="inline-flex h-8 items-center rounded-md border bg-muted/50 p-0.5 text-xs font-medium"
            role="group"
            aria-label="Language"
          >
            <button
              type="button"
              onClick={() => onLangChange('ru')}
              className={`h-7 cursor-pointer rounded-sm px-2 transition ${
                lang === 'ru'
                  ? 'bg-background text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              RU
            </button>
            <button
              type="button"
              onClick={() => onLangChange('en')}
              className={`h-7 cursor-pointer rounded-sm px-2 transition ${
                lang === 'en'
                  ? 'bg-background text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              EN
            </button>
          </div>

          {/* Theme toggle */}
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            onClick={onToggleTheme}
            title={theme === 'dark' ? t.themeLight : t.themeDark}
            aria-label={theme === 'dark' ? t.themeLight : t.themeDark}
            className="cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
          </Button>

          {/* GitHub link */}
          <Button
            asChild
            variant="outline"
            size="icon-sm"
            title={t.githubLabel}
            aria-label={t.githubLabel}
          >
            <a href={GITHUB_REPO_URL} target="_blank" rel="noreferrer">
              <GithubIcon className="size-4" />
            </a>
          </Button>
        </div>
      </div>
    </header>
  );
}
