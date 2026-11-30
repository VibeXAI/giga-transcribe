import {
  Check,
  CheckCircle2,
  CircleHelp,
  Download,
  Loader2,
  Minus,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Progress } from '@/components/ui/progress';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import type { Translations } from '@/i18n/translations';
import type { Language, ModelCacheState, ModelSpec } from '@/lib/types';
import { MODEL_CATALOG } from '@/models/catalog';

interface ModelPickerModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  lang: Language;
  t: Translations;
  selectedModelId: string;
  cacheStates: Record<string, ModelCacheState>;
  disabled: boolean;
  onSelectModel: (modelId: string) => void;
  onDownloadModel: (modelId: string) => void;
  onCancelDownload: () => void;
  onDeleteCache: (modelId: string) => void;
}

function MeterBars({ value, max = 5 }: { value: number; max?: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${value}/${max}`}>
      {Array.from({ length: max }).map((_, idx) => (
        <span
          key={idx}
          className={`h-2 w-2.5 rounded-[2px] ${
            idx < value ? 'bg-primary' : 'bg-muted-foreground/20'
          }`}
        />
      ))}
    </span>
  );
}

export function ModelPickerModal({
  open,
  onOpenChange,
  lang,
  t,
  selectedModelId,
  cacheStates,
  disabled,
  onSelectModel,
  onDownloadModel,
  onCancelDownload,
  onDeleteCache,
}: ModelPickerModalProps) {
  const getDeviceLabel = (m: ModelSpec) => {
    if (m.mobileFriendly === 'great') return t.devicePhonePc;
    if (m.mobileFriendly === 'moderate') return t.deviceModernPhonePc;
    return t.devicePc;
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[88vh] w-full flex-col overflow-hidden sm:max-w-[min(56rem,calc(100vw-2rem))]">
        <DialogHeader className="shrink-0 pr-6">
          <DialogTitle>{t.modelModalTitle}</DialogTitle>
          <DialogDescription>{t.modelModalDescription}</DialogDescription>
        </DialogHeader>

        <div className="min-h-0 min-w-0 w-full flex-1 overflow-auto rounded-lg border">
          <Table className="min-w-[680px]">
            <TableHeader>
              <TableRow className="bg-muted/40 hover:bg-muted/40">
                <TableHead>{t.colModel}</TableHead>
                <TableHead>{t.colLanguages}</TableHead>
                <TableHead>{t.colSize}</TableHead>
                <TableHead>{t.colPunctuation}</TableHead>
                <TableHead>{t.colSpeed}</TableHead>
                <TableHead>{t.colQuality}</TableHead>
                <TableHead>{t.colDevice}</TableHead>
                <TableHead className="text-right">{t.colAction}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {MODEL_CATALOG.map((model) => {
                const isSelected = model.id === selectedModelId;
                const state = cacheStates[model.id] ?? {
                  status: 'idle',
                  progress: 0,
                  downloadedBytes: 0,
                  totalBytes: model.sizeMB * 1024 * 1024,
                };
                const pct = Math.round(state.progress * 100);

                return (
                  <TableRow
                    key={model.id}
                    onClick={() => {
                      if (!disabled) {
                        onSelectModel(model.id);
                        onOpenChange(false);
                      }
                    }}
                    className={`cursor-pointer ${
                      isSelected ? 'bg-primary/6 hover:bg-primary/10' : ''
                    }`}
                  >
                    {/* Model name + Pros/Cons ? Popover */}
                    <TableCell className="font-medium">
                      <div className="flex items-center gap-1.5">
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold text-foreground">
                              {model.shortName}
                            </span>
                            <Popover>
                              <PopoverTrigger asChild>
                                <button
                                  type="button"
                                  onClick={(e) => e.stopPropagation()}
                                  className="inline-flex size-5 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition hover:bg-muted hover:text-foreground"
                                  aria-label={`${model.name} info`}
                                >
                                  <CircleHelp className="size-3.5" />
                                </button>
                              </PopoverTrigger>
                              <PopoverContent
                                side="right"
                                align="start"
                                className="w-80 space-y-3 text-xs"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <div>
                                  <p className="font-semibold text-foreground">{model.name}</p>
                                  <p className="mt-0.5 text-muted-foreground">
                                    {model.tagline[lang]}
                                  </p>
                                </div>

                                <div className="space-y-1.5">
                                  <p className="font-semibold text-emerald-600 dark:text-emerald-400">
                                    {t.prosTitle}
                                  </p>
                                  <ul className="space-y-1">
                                    {model.pros.map((pro, i) => (
                                      <li key={i} className="flex items-start gap-1.5">
                                        <Plus className="mt-0.5 size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                                        <span>{pro[lang]}</span>
                                      </li>
                                    ))}
                                  </ul>
                                </div>

                                <div className="space-y-1.5">
                                  <p className="font-semibold text-amber-600 dark:text-amber-400">
                                    {t.consTitle}
                                  </p>
                                  <ul className="space-y-1 text-muted-foreground">
                                    {model.cons.map((con, i) => (
                                      <li key={i} className="flex items-start gap-1.5">
                                        <Minus className="mt-0.5 size-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                                        <span>{con[lang]}</span>
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                              </PopoverContent>
                            </Popover>
                          </div>
                          <div className="text-[11px] text-muted-foreground">
                            {model.badge[lang]}
                          </div>
                        </div>
                      </div>
                    </TableCell>

                    <TableCell className="text-xs">{model.languages[lang]}</TableCell>
                    <TableCell className="text-xs tabular-nums">~{model.sizeMB} MB</TableCell>
                    <TableCell>
                      <Badge variant={model.hasPunctuation ? 'secondary' : 'outline'} className="text-[11px]">
                        {model.hasPunctuation ? t.yes : t.no}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <MeterBars value={model.speedRating} />
                    </TableCell>
                    <TableCell>
                      <MeterBars value={model.qualityRating} />
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {getDeviceLabel(model)}
                    </TableCell>

                    {/* Action / Cache Controls */}
                    <TableCell
                      className="text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {state.status === 'downloading' ? (
                        <div className="ml-auto flex w-32 flex-col items-end gap-1">
                          <div className="flex w-full items-center justify-between text-[11px]">
                            <span className="inline-flex items-center gap-1 font-medium text-primary">
                              <Loader2 className="size-3 animate-spin" />
                              {pct}%
                            </span>
                            <button
                              type="button"
                              onClick={onCancelDownload}
                              className="cursor-pointer text-muted-foreground hover:text-destructive"
                              title={t.cancelDownloadBtn}
                            >
                              <X className="size-3.5" />
                            </button>
                          </div>
                          <Progress value={Math.max(4, pct)} className="h-1.5" />
                        </div>
                      ) : (
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {state.status === 'cached' ? (
                            <span
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400"
                              title={t.cachedStatus}
                            >
                              <CheckCircle2 className="size-3.5" />
                            </span>
                          ) : (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-xs"
                              disabled={disabled}
                              onClick={() => onDownloadModel(model.id)}
                              title={t.downloadModelBtn}
                              className="cursor-pointer"
                            >
                              <Download className="size-3.5" />
                            </Button>
                          )}

                          <Button
                            type="button"
                            variant={isSelected ? 'default' : 'outline'}
                            size="xs"
                            disabled={disabled}
                            onClick={() => {
                              onSelectModel(model.id);
                              onOpenChange(false);
                            }}
                            className="cursor-pointer"
                          >
                            {isSelected && <Check className="size-3" />}
                            {isSelected ? t.selectedModelBtn : t.selectModelBtn}
                          </Button>

                          {state.status === 'cached' && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-xs"
                              disabled={disabled}
                              onClick={() => onDeleteCache(model.id)}
                              title={t.deleteCacheTitle}
                              className="cursor-pointer text-muted-foreground hover:text-destructive"
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          )}
                        </div>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </DialogContent>
    </Dialog>
  );
}
