import type { Language } from '../lib/types';

export interface Translations {
  appName: string;
  appSubtitle: string;
  privacyBadge: string;
  offlineReady: string;
  installApp: string;
  backendWebGpu: string;
  backendWasm: string;

  // Hero / Intro
  heroTitle: string;
  heroDescription: string;

  // Model selector
  modelsTitle: string;
  modelsSubtitle: string;
  modelCached: string;
  modelDownloading: string;
  modelNotDownloaded: string;
  modelError: string;
  modelDownloadNow: string;
  modelCancelDownload: string;
  modelRetryDownload: string;
  modelDeleteCache: string;
  modelSelected: string;
  modelSelect: string;
  modelPros: string;
  modelCons: string;
  modelSize: string;
  modelSpeed: string;
  modelQuality: string;
  modelLanguages: string;
  modelPunctuation: string;
  yes: string;
  no: string;
  mobileGreat: string;
  mobileModerate: string;
  mobileDesktop: string;
  autoPreloadNotice: string;
  storageUsed: string;

  // Upload & Settings
  inputTitle: string;
  dropzoneTitle: string;
  dropzoneSubtitle: string;
  dropzoneFormats: string;
  pickFile: string;
  recordMic: string;
  stopMic: string;
  recording: string;
  fileReady: string;
  changeFile: string;
  startTranscribe: string;
  cancelTranscribe: string;
  settingsTitle: string;
  vadLabel: string;
  vadSilero: string;
  vadFixed: string;
  whisperLangLabel: string;
  whisperLangAuto: string;
  webGpuToggle: string;
  webGpuHint: string;

  // Progress stages
  stageExtract: string;
  stageVad: string;
  stageLoadModel: string;
  stageTranscribe: string;
  stageDone: string;
  stageCancelled: string;
  stageError: string;
  speedLabel: string;
  etaLabel: string;
  segmentsCount: string;

  // Transcript view
  transcriptTitle: string;
  transcriptEmpty: string;
  searchPlaceholder: string;
  copyText: string;
  copied: string;
  exportLabel: string;
  viewTimestamps: string;
  viewPlain: string;
  partialNotice: string;
  clearResult: string;

  // Footer
  footerNote: string;
  githubLink: string;
}

export const TRANSLATIONS: Record<Language, Translations> = {
  en: {
    appName: 'GigaTranscribe Web',
    appSubtitle: 'Local AI Audio & Video Transcription',
    privacyBadge: '100% Local · Zero Backend',
    offlineReady: 'Offline Ready',
    installApp: 'Install App',
    backendWebGpu: 'WebGPU Ready',
    backendWasm: 'WASM CPU',

    heroTitle: 'Transcribe audio & video right in your browser',
    heroDescription:
      'Models download once into your browser cache and run completely offline on your device. Large videos are read locally without uploading a single byte to any server.',

    modelsTitle: 'Choose AI Model',
    modelsSubtitle:
      'Compare accuracy, speed, size, and device compatibility. The default GigaAM v3 model starts preloading automatically.',
    modelCached: 'Cached locally',
    modelDownloading: 'Downloading…',
    modelNotDownloaded: 'Not downloaded',
    modelError: 'Download error',
    modelDownloadNow: 'Download model',
    modelCancelDownload: 'Pause / Cancel',
    modelRetryDownload: 'Retry download',
    modelDeleteCache: 'Remove from cache',
    modelSelected: 'Active model',
    modelSelect: 'Select',
    modelPros: 'Pros',
    modelCons: 'Cons',
    modelSize: 'Size',
    modelSpeed: 'Speed',
    modelQuality: 'Quality',
    modelLanguages: 'Languages',
    modelPunctuation: 'Punctuation',
    yes: 'Yes',
    no: 'No',
    mobileGreat: 'Phone & PC',
    mobileModerate: 'PC / Modern Phone',
    mobileDesktop: 'PC Recommended',
    autoPreloadNotice:
      'Auto-downloading default model so you can transcribe immediately (and offline next time).',
    storageUsed: 'Local cache',

    inputTitle: 'Audio or Video Source',
    dropzoneTitle: 'Drop a video or audio file here',
    dropzoneSubtitle: 'Files stay 100% on your device — never uploaded anywhere',
    dropzoneFormats: 'MP4, MKV, MOV, WebM, MP3, WAV, M4A, OGG, FLAC',
    pickFile: 'Choose File',
    recordMic: 'Record Microphone',
    stopMic: 'Stop Recording',
    recording: 'Recording…',
    fileReady: 'Ready to transcribe',
    changeFile: 'Change file',
    startTranscribe: 'Start Transcription',
    cancelTranscribe: 'Cancel',
    settingsTitle: 'Options',
    vadLabel: 'Speech Segmentation (VAD)',
    vadSilero: 'Silero VAD (smart pauses)',
    vadFixed: 'Fixed 20s chunks',
    whisperLangLabel: 'Audio Language (Whisper)',
    whisperLangAuto: 'Auto-detect',
    webGpuToggle: 'Prefer WebGPU acceleration',
    webGpuHint: 'Automatically falls back to WASM CPU if unsupported',

    stageExtract: 'Extracting 16 kHz mono audio locally…',
    stageVad: 'Detecting speech segments…',
    stageLoadModel: 'Loading AI model into runtime…',
    stageTranscribe: 'Transcribing speech segments…',
    stageDone: 'Transcription complete',
    stageCancelled: 'Cancelled (partial result preserved)',
    stageError: 'Transcription failed',
    speedLabel: 'Speed',
    etaLabel: 'ETA',
    segmentsCount: 'Segments',

    transcriptTitle: 'Transcript',
    transcriptEmpty: 'Your live transcript will stream here as soon as transcription starts.',
    searchPlaceholder: 'Search transcript…',
    copyText: 'Copy text',
    copied: 'Copied!',
    exportLabel: 'Export',
    viewTimestamps: 'Timestamps',
    viewPlain: 'Clean Text',
    partialNotice: 'Partial transcript — cancelled before completion.',
    clearResult: 'Clear',

    footerNote:
      'Runs 100% client-side with ONNX Runtime Web, Transformers.js, Mediabunny, and Silero VAD.',
    githubLink: 'Open Source (MIT)',
  },
  ru: {
    appName: 'GigaTranscribe Web',
    appSubtitle: 'Локальная транскрибация аудио и видео',
    privacyBadge: '100% локально · Без бэкенда',
    offlineReady: 'Готово к офлайну',
    installApp: 'Установить PWA',
    backendWebGpu: 'WebGPU доступен',
    backendWasm: 'WASM CPU',

    heroTitle: 'Переводите аудио и видео в текст прямо в браузере',
    heroDescription:
      'Модель скачивается один раз в локальный кэш браузера и дальше работает офлайн. Большие видеофайлы читаются прямо с диска — на сервер ничего не загружается.',

    modelsTitle: 'Выбор модели распознавания',
    modelsSubtitle:
      'Сравните плюсы, минусы, размер и требования к устройству. Модель GigaAM v3 по умолчанию начинает загружаться сразу.',
    modelCached: 'Сохранена локально',
    modelDownloading: 'Загрузка…',
    modelNotDownloaded: 'Не загружена',
    modelError: 'Ошибка загрузки',
    modelDownloadNow: 'Скачать модель',
    modelCancelDownload: 'Отменить загрузку',
    modelRetryDownload: 'Повторить загрузку',
    modelDeleteCache: 'Удалить из кэша',
    modelSelected: 'Выбрана',
    modelSelect: 'Выбрать',
    modelPros: 'Плюсы',
    modelCons: 'Минусы',
    modelSize: 'Размер',
    modelSpeed: 'Скорость',
    modelQuality: 'Качество',
    modelLanguages: 'Языки',
    modelPunctuation: 'Пунктуация',
    yes: 'Да',
    no: 'Нет',
    mobileGreat: 'Телефон и ПК',
    mobileModerate: 'ПК / новый смартфон',
    mobileDesktop: 'Рекомендуется ПК',
    autoPreloadNotice:
      'Модель по умолчанию загружается автоматически, чтобы в следующий раз работать сразу и без интернета.',
    storageUsed: 'Локальный кэш',

    inputTitle: 'Видео или аудиофайл',
    dropzoneTitle: 'Перетащите видео или аудио сюда',
    dropzoneSubtitle: 'Файл остаётся на вашем устройстве и никуда не отправляется',
    dropzoneFormats: 'MP4, MKV, MOV, WebM, MP3, WAV, M4A, OGG, FLAC',
    pickFile: 'Выбрать файл',
    recordMic: 'Запись с микрофона',
    stopMic: 'Остановить запись',
    recording: 'Идёт запись…',
    fileReady: 'Файл готов к обработке',
    changeFile: 'Другой файл',
    startTranscribe: 'Начать транскрибацию',
    cancelTranscribe: 'Отменить',
    settingsTitle: 'Настройки',
    vadLabel: 'Сегментация речи (VAD)',
    vadSilero: 'Silero VAD (умный поиск речи)',
    vadFixed: 'Фиксированные фрагменты по 20 с',
    whisperLangLabel: 'Язык аудио (для Whisper)',
    whisperLangAuto: 'Автоопределение',
    webGpuToggle: 'Использовать ускорение WebGPU',
    webGpuHint: 'При отсутствии поддержки автоматически переключится на WASM CPU',

    stageExtract: 'Локальное извлечение аудио (16 кГц моно)…',
    stageVad: 'Поиск фрагментов речи…',
    stageLoadModel: 'Инициализация модели в памяти…',
    stageTranscribe: 'Распознавание речи…',
    stageDone: 'Готово',
    stageCancelled: 'Отменено (частичный результат сохранён)',
    stageError: 'Ошибка обработки',
    speedLabel: 'Скорость',
    etaLabel: 'Осталось',
    segmentsCount: 'Сегментов',

    transcriptTitle: 'Результат',
    transcriptEmpty: 'Текст начнёт появляться здесь в реальном времени сразу после старта.',
    searchPlaceholder: 'Поиск по тексту…',
    copyText: 'Копировать',
    copied: 'Скопировано!',
    exportLabel: 'Экспорт',
    viewTimestamps: 'С таймкодами',
    viewPlain: 'Чистый текст',
    partialNotice: 'Частичный результат — обработка была остановлена до завершения.',
    clearResult: 'Очистить',

    footerNote:
      'Работает на 100% в браузере: ONNX Runtime Web, Transformers.js, Mediabunny и Silero VAD.',
    githubLink: 'Открытый код (MIT)',
  },
};

export function detectInitialLanguage(): Language {
  try {
    const saved = localStorage.getItem('giga_transcribe_lang');
    if (saved === 'en' || saved === 'ru') return saved;
  } catch {
    // ignore storage errors
  }
  return 'en';
}
