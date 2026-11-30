import {
  CheckCircle2,
  ChevronDown,
  CircleHelp,
  FileAudio,
  FileVideo,
  Loader2,
  Mic,
  Play,
  Square,
  Upload,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { Translations } from '@/i18n/translations';
import { formatBytes } from '@/lib/audio';
import type { ModelCacheState, ModelSpec } from '@/lib/types';

interface FileDropzoneProps {
  t: Translations;
  selectedFile: File | null;
  activeModel: ModelSpec;
  activeModelCache: ModelCacheState;
  isRunning: boolean;
  whisperLanguage: string;
  preferWebGpu: boolean;
  onFileSelected: (file: File) => void;
  onOpenModelModal: () => void;
  onWhisperLanguageChange: (lang: string) => void;
  onPreferWebGpuChange: (val: boolean) => void;
  onStart: () => void;
  onCancel: () => void;
}

const WHISPER_LANGUAGES = [
  { code: 'auto', label: 'Auto' },
  { code: 'russian', label: 'Русский' },
  { code: 'english', label: 'English' },
  { code: 'german', label: 'Deutsch' },
  { code: 'spanish', label: 'Español' },
  { code: 'french', label: 'Français' },
  { code: 'ukrainian', label: 'Українська' },
  { code: 'chinese', label: '中文' },
  { code: 'japanese', label: '日本語' },
];

export function FileDropzone({
  t,
  selectedFile,
  activeModel,
  activeModelCache,
  isRunning,
  whisperLanguage,
  preferWebGpu,
  onFileSelected,
  onOpenModelModal,
  onWhisperLanguageChange,
  onPreferWebGpuChange,
  onStart,
  onCancel,
}: FileDropzoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    onFileSelected(files[0]);
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/mp4')
          ? 'audio/mp4'
          : '';
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      recordedChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordedChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        const blob = new Blob(recordedChunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        const ext = blob.type.includes('mp4') ? 'm4a' : 'webm';
        const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
        const file = new File([blob], `voice-${stamp}.${ext}`, { type: blob.type });
        onFileSelected(file);
        setIsRecording(false);
        setRecordSeconds(0);
        if (timerRef.current !== null) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setIsRecording(true);
      setRecordSeconds(0);
      timerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch {
      setIsRecording(false);
    }
  };

  const stopRecording = () => {
    mediaRecorderRef.current?.stop();
  };

  const isVideo =
    selectedFile &&
    (selectedFile.type.startsWith('video/') ||
      /\.(mp4|mkv|mov|webm|avi|m4v|ts|flv|mpeg|mpg)$/i.test(selectedFile.name));

  const dlPct = Math.round(activeModelCache.progress * 100);

  return (
    <Card className="gap-0 overflow-hidden py-0 shadow-sm">
      <CardContent className="p-4 sm:p-5">
        {/* Main Dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            if (!isRunning) setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            if (!isRunning) handleFiles(e.dataTransfer.files);
          }}
          onClick={() => {
            if (!isRunning && !isRecording && !selectedFile) {
              inputRef.current?.click();
            }
          }}
          className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-8 text-center transition sm:py-10 ${
            !selectedFile && !isRunning && !isRecording ? 'cursor-pointer' : ''
          } ${
            isDragging
              ? 'border-primary bg-primary/6'
              : selectedFile
                ? 'border-border bg-muted/30'
                : 'border-border hover:border-primary/50 hover:bg-muted/25'
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            className="hidden"
            disabled={isRunning}
            accept="audio/*,video/*,.mp4,.mkv,.mov,.webm,.avi,.mp3,.wav,.m4a,.ogg,.flac,.opus,.aac,.ts"
            onChange={(e) => handleFiles(e.target.files)}
          />

          {selectedFile ? (
            <div className="flex flex-col items-center gap-2">
              <div className="flex size-11 items-center justify-center rounded-xl bg-primary/12 text-primary">
                {isVideo ? <FileVideo className="size-5" /> : <FileAudio className="size-5" />}
              </div>
              <div className="max-w-md truncate text-sm font-semibold">
                {selectedFile.name}
              </div>
              <div className="text-xs text-muted-foreground">{formatBytes(selectedFile.size)}</div>
            </div>
          ) : (
            <>
              <div className="flex size-11 items-center justify-center rounded-xl bg-primary/12 text-primary">
                <Upload className="size-5" />
              </div>
              <p className="mt-3 text-base font-medium">{t.dropzoneTitle}</p>
              <p className="mt-1 text-xs text-muted-foreground">{t.dropzoneHint}</p>
            </>
          )}

          <div
            className="mt-4 flex flex-wrap items-center justify-center gap-2"
            onClick={(e) => e.stopPropagation()}
          >
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isRunning || isRecording}
              onClick={() => inputRef.current?.click()}
              className="cursor-pointer"
            >
              <Upload className="size-3.5" />
              {selectedFile ? t.changeFile : t.pickFile}
            </Button>

            {!isRecording ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isRunning}
                onClick={() => void startRecording()}
                className="cursor-pointer"
              >
                <Mic className="size-3.5 text-primary" />
                {t.recordMic}
              </Button>
            ) : (
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={stopRecording}
                className="cursor-pointer"
              >
                <Square className="size-3 fill-current animate-pulse" />
                {t.stopMic} ({recordSeconds}s)
              </Button>
            )}
          </div>
        </div>

        {/* Compact Controls Footer */}
        <div className="mt-4 flex flex-col gap-3 border-t pt-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            {/* Active Model Selector Button -> opens modal */}
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isRunning}
              onClick={onOpenModelModal}
              className="cursor-pointer gap-2"
            >
              <span className="text-muted-foreground">{t.activeModelLabel}:</span>
              <span className="font-semibold text-foreground">{activeModel.shortName}</span>
              {activeModelCache.status === 'cached' && (
                <CheckCircle2 className="size-3.5 text-emerald-600 dark:text-emerald-400" />
              )}
              {activeModelCache.status === 'downloading' && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-primary">
                  <Loader2 className="size-3 animate-spin" />
                  {dlPct}%
                </span>
              )}
              <ChevronDown className="size-3.5 text-muted-foreground" />
            </Button>

            {/* Whisper Language selector (only for multilingual Whisper models) */}
            {activeModel.supportsLanguageSelect && (
              <Select
                disabled={isRunning}
                value={whisperLanguage}
                onValueChange={onWhisperLanguageChange}
              >
                <SelectTrigger size="sm" className="w-[155px] text-xs">
                  <SelectValue placeholder={t.whisperLangLabel} />
                </SelectTrigger>
                <SelectContent>
                  {WHISPER_LANGUAGES.map((item) => (
                    <SelectItem key={item.code} value={item.code} className="text-xs">
                      {item.code === 'auto' ? t.whisperLangAuto : item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}

            {/* WebGPU Checkbox + ? Help Popover */}
            <div className="inline-flex items-center gap-1.5">
              <label
                htmlFor="webgpu-checkbox"
                className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium select-none"
              >
                <Checkbox
                  id="webgpu-checkbox"
                  disabled={isRunning}
                  checked={preferWebGpu}
                  onCheckedChange={(checked) => onPreferWebGpuChange(checked === true)}
                />
                <span>{t.webGpuLabel}</span>
              </label>

              <Popover>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    className="inline-flex size-5 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition hover:bg-muted hover:text-foreground"
                    aria-label={t.webGpuHelpTitle}
                  >
                    <CircleHelp className="size-3.5" />
                  </button>
                </PopoverTrigger>
                <PopoverContent side="top" align="start" className="w-72 space-y-1.5 text-xs">
                  <p className="font-semibold text-foreground">{t.webGpuHelpTitle}</p>
                  <p className="leading-relaxed text-muted-foreground">{t.webGpuHelpText}</p>
                </PopoverContent>
              </Popover>
            </div>
          </div>

          {/* Primary Action Button */}
          <div className="sm:ml-auto">
            {!isRunning ? (
              <Button
                type="button"
                size="default"
                disabled={!selectedFile || isRecording}
                onClick={onStart}
                className="w-full cursor-pointer font-semibold sm:w-auto"
              >
                <Play className="size-4 fill-current" />
                {t.startTranscribe}
              </Button>
            ) : (
              <Button
                type="button"
                variant="destructive"
                size="default"
                onClick={onCancel}
                className="w-full cursor-pointer font-semibold sm:w-auto"
              >
                <Square className="size-3.5 fill-current" />
                {t.cancelTranscribe}
              </Button>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
