import {
  FileAudio,
  FileVideo,
  Mic,
  Play,
  Settings2,
  Square,
  Upload,
  XCircle,
} from 'lucide-react';
import { useRef, useState } from 'react';
import type { Translations } from '../i18n/translations';
import { formatBytes } from '../lib/audio';
import type { ModelSpec, VadMode } from '../lib/types';

interface FileDropzoneProps {
  t: Translations;
  selectedFile: File | null;
  activeModel: ModelSpec;
  isRunning: boolean;
  vadMode: VadMode;
  whisperLanguage: string;
  preferWebGpu: boolean;
  webGpuAvailable: boolean;
  onFileSelected: (file: File) => void;
  onVadModeChange: (mode: VadMode) => void;
  onWhisperLanguageChange: (lang: string) => void;
  onPreferWebGpuChange: (val: boolean) => void;
  onStart: () => void;
  onCancel: () => void;
}

const WHISPER_LANGUAGES = [
  { code: 'auto', label: 'Auto' },
  { code: 'russian', label: 'Русский (Russian)' },
  { code: 'english', label: 'English' },
  { code: 'german', label: 'Deutsch (German)' },
  { code: 'spanish', label: 'Español (Spanish)' },
  { code: 'french', label: 'Français (French)' },
  { code: 'ukrainian', label: 'Українська (Ukrainian)' },
  { code: 'chinese', label: '中文 (Chinese)' },
  { code: 'japanese', label: '日本語 (Japanese)' },
];

export function FileDropzone({
  t,
  selectedFile,
  activeModel,
  isRunning,
  vadMode,
  whisperLanguage,
  preferWebGpu,
  webGpuAvailable,
  onFileSelected,
  onVadModeChange,
  onWhisperLanguageChange,
  onPreferWebGpuChange,
  onStart,
  onCancel,
}: FileDropzoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);

  const [isDragging, setIsDragging] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const timerRef = useRef<number | null>(null);

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    onFileSelected(files[0]);
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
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
        const file = new File([blob], `recording-${stamp}.${ext}`, { type: blob.type });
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

  return (
    <section className="rounded-2xl border border-slate-800/90 bg-slate-900/55 p-5 shadow-xl shadow-black/20">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold text-white">{t.inputTitle}</h2>
        <span className="text-xs text-slate-400">
          {t.modelSelected}: <strong className="text-indigo-300">{activeModel.shortName}</strong>
        </span>
      </div>

      {/* Drop area */}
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
        className={`relative flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition ${
          isDragging
            ? 'border-indigo-400 bg-indigo-500/10'
            : selectedFile
              ? 'border-slate-700 bg-slate-950/60'
              : 'border-slate-700/80 bg-slate-950/40 hover:border-slate-600'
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
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-300">
              {isVideo ? <FileVideo className="h-6 w-6" /> : <FileAudio className="h-6 w-6" />}
            </div>
            <div className="max-w-md truncate text-sm font-semibold text-white">
              {selectedFile.name}
            </div>
            <div className="text-xs text-slate-400">
              {formatBytes(selectedFile.size)} · {t.fileReady}
            </div>
          </div>
        ) : (
          <>
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-800/90 text-indigo-300">
              <Upload className="h-6 w-6" />
            </div>
            <p className="mt-3 text-sm font-medium text-white">{t.dropzoneTitle}</p>
            <p className="mt-1 text-xs text-slate-400">{t.dropzoneSubtitle}</p>
            <p className="mt-2 text-[11px] font-mono text-slate-500">{t.dropzoneFormats}</p>
          </>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            disabled={isRunning || isRecording}
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-medium text-white transition hover:border-slate-500 hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
          >
            <Upload className="h-4 w-4" />
            {selectedFile ? t.changeFile : t.pickFile}
          </button>

          {!isRecording ? (
            <button
              type="button"
              disabled={isRunning}
              onClick={() => void startRecording()}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800/80 px-4 py-2 text-xs font-medium text-slate-200 transition hover:border-rose-500/50 hover:bg-rose-500/10 hover:text-rose-200 disabled:opacity-40 cursor-pointer"
            >
              <Mic className="h-4 w-4 text-rose-400" />
              {t.recordMic}
            </button>
          ) : (
            <button
              type="button"
              onClick={stopRecording}
              className="inline-flex items-center gap-2 rounded-xl border border-rose-500/60 bg-rose-500/20 px-4 py-2 text-xs font-medium text-rose-200 transition hover:bg-rose-500/30 cursor-pointer"
            >
              <Square className="h-3.5 w-3.5 fill-rose-400 text-rose-400 animate-pulse" />
              {t.stopMic} ({recordSeconds}s)
            </button>
          )}
        </div>
      </div>

      {/* Options + Run Action */}
      <div className="mt-4 flex flex-col gap-4 rounded-xl border border-slate-800/80 bg-slate-950/50 p-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {/* VAD mode */}
          <label className="flex flex-col gap-1 text-xs">
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-300">
              <Settings2 className="h-3.5 w-3.5 text-slate-400" />
              {t.vadLabel}
            </span>
            <select
              disabled={isRunning}
              value={vadMode}
              onChange={(e) => onVadModeChange(e.target.value as VadMode)}
              className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-slate-100 outline-none focus:border-indigo-500 disabled:opacity-50"
            >
              <option value="silero">{t.vadSilero}</option>
              <option value="fixed">{t.vadFixed}</option>
            </select>
          </label>

          {/* Whisper language selector */}
          {activeModel.supportsLanguageSelect && (
            <label className="flex flex-col gap-1 text-xs">
              <span className="font-medium text-slate-300">{t.whisperLangLabel}</span>
              <select
                disabled={isRunning}
                value={whisperLanguage}
                onChange={(e) => onWhisperLanguageChange(e.target.value)}
                className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-slate-100 outline-none focus:border-indigo-500 disabled:opacity-50"
              >
                {WHISPER_LANGUAGES.map((item) => (
                  <option key={item.code} value={item.code}>
                    {item.code === 'auto' ? t.whisperLangAuto : item.label}
                  </option>
                ))}
              </select>
            </label>
          )}

          {/* WebGPU toggle */}
          <label className="flex items-start gap-2.5 rounded-lg border border-slate-800/80 bg-slate-900/60 px-3 py-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              disabled={isRunning || !webGpuAvailable}
              checked={preferWebGpu && webGpuAvailable}
              onChange={(e) => onPreferWebGpuChange(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-indigo-500"
            />
            <span>
              <span className="block font-medium text-slate-200">{t.webGpuToggle}</span>
              <span className="block text-[11px] text-slate-400">{t.webGpuHint}</span>
            </span>
          </label>
        </div>

        {/* Start / Cancel button */}
        <div className="flex shrink-0 items-center gap-2">
          {!isRunning ? (
            <button
              type="button"
              disabled={!selectedFile || isRecording}
              onClick={onStart}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-6 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/25 transition hover:from-indigo-500 hover:to-violet-500 disabled:cursor-not-allowed disabled:opacity-40 lg:w-auto cursor-pointer"
            >
              <Play className="h-4 w-4 fill-current" />
              {t.startTranscribe}
            </button>
          ) : (
            <button
              type="button"
              onClick={onCancel}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-rose-500/60 bg-rose-500/20 px-6 py-2.5 text-sm font-semibold text-rose-200 transition hover:bg-rose-500/30 lg:w-auto cursor-pointer"
            >
              <XCircle className="h-4 w-4" />
              {t.cancelTranscribe}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
