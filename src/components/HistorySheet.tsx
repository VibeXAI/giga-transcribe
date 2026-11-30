import { Captions, Clock, FileText, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import type { Translations } from '@/i18n/translations';
import { downloadExport, formatHms } from '@/lib/exporters';
import type { HistoryEntry } from '@/lib/history';
import type { Language } from '@/lib/types';

interface HistorySheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  lang: Language;
  t: Translations;
  items: HistoryEntry[];
  onSelectEntry: (entry: HistoryEntry) => void;
  onDeleteEntry: (id: string) => void;
  onClearAll: () => void;
}

export function HistorySheet({
  open,
  onOpenChange,
  lang,
  t,
  items,
  onSelectEntry,
  onDeleteEntry,
  onClearAll,
}: HistorySheetProps) {
  const formatDate = (ts: number) => {
    try {
      return new Intl.DateTimeFormat(lang === 'ru' ? 'ru-RU' : 'en-US', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(ts));
    } catch {
      return '';
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex w-full flex-col sm:max-w-md">
        <SheetHeader>
          <SheetTitle>{t.historyTitle}</SheetTitle>
          <SheetDescription>{t.historySubtitle}</SheetDescription>
        </SheetHeader>

        <div className="flex-1 space-y-2.5 overflow-y-auto px-4 py-2">
          {items.length === 0 ? (
            <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
              {t.historyEmpty}
            </div>
          ) : (
            items.map((entry) => (
              <div
                key={entry.id}
                className="group rounded-xl border bg-card p-3.5 transition hover:border-primary/40"
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectEntry(entry);
                      onOpenChange(false);
                    }}
                    className="min-w-0 flex-1 cursor-pointer text-left"
                  >
                    <p className="truncate text-sm font-semibold group-hover:text-primary">
                      {entry.result.fileName}
                    </p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground">
                      <span>{formatDate(entry.createdAt)}</span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-0.5">
                        <Clock className="size-3" />
                        {formatHms(entry.result.durationSec)}
                      </span>
                      <span>·</span>
                      <span>
                        {entry.wordCount} {t.wordsShort}
                      </span>
                    </div>
                  </button>

                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    onClick={() => onDeleteEntry(entry.id)}
                    title={t.historyDelete}
                    className="cursor-pointer text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>

                {entry.previewText && (
                  <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                    {entry.previewText}
                  </p>
                )}

                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                  <Button
                    type="button"
                    variant="secondary"
                    size="xs"
                    onClick={() => {
                      onSelectEntry(entry);
                      onOpenChange(false);
                    }}
                    className="cursor-pointer"
                  >
                    {t.historyOpen}
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={() => downloadExport(entry.result, 'txt')}
                    className="cursor-pointer gap-1"
                  >
                    <FileText className="size-3" />
                    TXT
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={() => downloadExport(entry.result, 'srt')}
                    className="cursor-pointer gap-1"
                  >
                    <Captions className="size-3" />
                    SRT
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>

        {items.length > 0 && (
          <SheetFooter className="border-t pt-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onClearAll}
              className="w-full cursor-pointer text-destructive hover:text-destructive"
            >
              <Trash2 className="size-3.5" />
              {t.historyClearAll}
            </Button>
          </SheetFooter>
        )}
      </SheetContent>
    </Sheet>
  );
}
