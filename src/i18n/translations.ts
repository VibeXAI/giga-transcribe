import type { Language } from '../lib/types';

export interface Translations {
  appName: string;
  heroTitle: string;
  heroSubtitle: string;

  // Header actions
  historyButton: string;
  installApp: string;
  themeLight: string;
  themeDark: string;
  githubLabel: string;

  // Dropzone & Main Controls
  dropzoneTitle: string;
  dropzoneHint: string;
  pickFile: string;
  changeFile: string;
  recordMic: string;
  stopMic: string;
  startTranscribe: string;
  cancelTranscribe: string;

  // Compact settings bar
  activeModelLabel: string;
  changeModelButton: string;
  modelReadyBadge: string;
  modelDownloadingBadge: string;
  webGpuLabel: string;
  webGpuHelpTitle: string;
  webGpuHelpText: string;
  whisperLangLabel: string;
  whisperLangAuto: string;

  // Model comparison modal
  modelModalTitle: string;
  modelModalDescription: string;
  colModel: string;
  colSize: string;
  colPunctuation: string;
  colSpeed: string;
  colQuality: string;
  colLanguages: string;
  colDevice: string;
  colAction: string;
  yes: string;
  no: string;
  devicePhonePc: string;
  deviceModernPhonePc: string;
  devicePc: string;
  prosTitle: string;
  consTitle: string;
  selectModelBtn: string;
  selectedModelBtn: string;
  downloadModelBtn: string;
  cancelDownloadBtn: string;
  deleteCacheTitle: string;
  cachedStatus: string;

  // Progress & Live Stats
  stageExtract: string;
  stageVad: string;
  stageLoadModel: string;
  stageTranscribe: string;
  stageDone: string;
  stageCancelled: string;
  stageError: string;
  statWords: string;
  statSentences: string;
  statSegments: string;
  statDuration: string;
  statSpeed: string;
  statEta: string;

  // Result Preview & Downloads
  resultTitle: string;
  resultEmptySpeech: string;
  partialBadge: string;
  previewLabel: string;
  showFullText: string;
  hideFullText: string;
  copyText: string;
  copied: string;
  downloadTxt: string;
  downloadSrt: string;
  downloadVtt: string;
  downloadTxtTs: string;
  downloadMd: string;
  downloadJson: string;
  moreFormats: string;
  subtitlesHint: string;

  // History Sheet
  historyTitle: string;
  historySubtitle: string;
  historyEmpty: string;
  historyOpen: string;
  historyDelete: string;
  historyClearAll: string;
  wordsShort: string;
  sentencesShort: string;
}

export const TRANSLATIONS: Record<Language, Translations> = {
  ru: {
    appName: 'GigaTranscribe',
    heroTitle: 'Перевод видео и аудио в текст и субтитры',
    heroSubtitle:
      'Загрузите запись встречи, лекцию, голосовое сообщение или видеоролик — получите готовый текст и таймкоды для субтитров.',

    historyButton: 'История',
    installApp: 'Установить',
    themeLight: 'Светлая тема',
    themeDark: 'Тёмная тема',
    githubLabel: 'GitHub',

    dropzoneTitle: 'Перетащите видео или аудиофайл сюда',
    dropzoneHint: 'MP4, MKV, MOV, WebM, MP3, WAV, M4A, OGG, FLAC или запись с микрофона',
    pickFile: 'Выбрать файл',
    changeFile: 'Заменить файл',
    recordMic: 'Записать голос',
    stopMic: 'Остановить',
    startTranscribe: 'Начать транскрибацию',
    cancelTranscribe: 'Остановить',

    activeModelLabel: 'Модель',
    changeModelButton: 'Изменить',
    modelReadyBadge: 'Готова',
    modelDownloadingBadge: 'Загрузка',
    webGpuLabel: 'Ускорение WebGPU',
    webGpuHelpTitle: 'Что даёт ускорение WebGPU?',
    webGpuHelpText:
      'Позволяет задействовать видеокарту вашего устройства для более быстрой обработки длинных записей. Если браузер или видеокарта не поддерживают этот режим, приложение автоматически использует процессор.',
    whisperLangLabel: 'Язык речи',
    whisperLangAuto: 'Автоопределение',

    modelModalTitle: 'Выбор модели распознавания',
    modelModalDescription:
      'Выберите подходящую модель под язык записи и ваше устройство. Наведите или нажмите на значок вопроса, чтобы посмотреть плюсы и минусы.',
    colModel: 'Модель',
    colSize: 'Размер',
    colPunctuation: 'Пунктуация',
    colSpeed: 'Скорость',
    colQuality: 'Качество',
    colLanguages: 'Языки',
    colDevice: 'Устройство',
    colAction: 'Выбор',
    yes: 'Да',
    no: 'Нет',
    devicePhonePc: 'ПК и смартфон',
    deviceModernPhonePc: 'ПК / новый смартфон',
    devicePc: 'ПК',
    prosTitle: 'Плюсы',
    consTitle: 'Минусы',
    selectModelBtn: 'Выбрать',
    selectedModelBtn: 'Выбрана',
    downloadModelBtn: 'Скачать',
    cancelDownloadBtn: 'Отмена',
    deleteCacheTitle: 'Удалить загруженную модель из памяти браузера',
    cachedStatus: 'Скачана',

    stageExtract: 'Подготовка аудиодорожки…',
    stageVad: 'Поиск участков с речью…',
    stageLoadModel: 'Подготовка модели распознавания…',
    stageTranscribe: 'Распознавание речи…',
    stageDone: 'Готово',
    stageCancelled: 'Остановлено (результат сохранён)',
    stageError: 'Не удалось обработать файл',
    statWords: 'Слов',
    statSentences: 'Предложений',
    statSegments: 'Таймкодов',
    statDuration: 'Длительность',
    statSpeed: 'Скорость',
    statEta: 'Осталось',

    resultTitle: 'Результат распознавания',
    resultEmptySpeech:
      'В записи не удалось распознать разборчивую речь. Проверьте громкость звука или попробуйте другую модель.',
    partialBadge: 'Частичный результат',
    previewLabel: 'Фрагмент текста',
    showFullText: 'Показать весь текст',
    hideFullText: 'Свернуть',
    copyText: 'Скопировать текст',
    copied: 'Скопировано',
    downloadTxt: 'Скачать TXT',
    downloadSrt: 'Субтитры SRT',
    downloadVtt: 'Субтитры VTT',
    downloadTxtTs: 'TXT с таймкодами',
    downloadMd: 'Markdown (.md)',
    downloadJson: 'JSON (.json)',
    moreFormats: 'Ещё форматы',
    subtitlesHint: 'TXT — чистый текст; SRT и VTT — готовые субтитры с таймкодами для видео и плееров.',

    historyTitle: 'История транскрибаций',
    historySubtitle: 'Последние результаты сохраняются в вашем браузере (до 20 записей).',
    historyEmpty: 'Здесь появятся ваши завершённые транскрибации.',
    historyOpen: 'Открыть',
    historyDelete: 'Удалить',
    historyClearAll: 'Очистить историю',
    wordsShort: 'сл.',
    sentencesShort: 'предл.',
  },
  en: {
    appName: 'GigaTranscribe',
    heroTitle: 'Turn video & audio into text and subtitles',
    heroSubtitle:
      'Drop a meeting recording, lecture, voice note, or video clip to get clean text and ready-to-use subtitle timestamps.',

    historyButton: 'History',
    installApp: 'Install',
    themeLight: 'Light mode',
    themeDark: 'Dark mode',
    githubLabel: 'GitHub',

    dropzoneTitle: 'Drop a video or audio file here',
    dropzoneHint: 'MP4, MKV, MOV, WebM, MP3, WAV, M4A, OGG, FLAC, or record from microphone',
    pickFile: 'Choose file',
    changeFile: 'Change file',
    recordMic: 'Record voice',
    stopMic: 'Stop',
    startTranscribe: 'Start transcription',
    cancelTranscribe: 'Stop',

    activeModelLabel: 'Model',
    changeModelButton: 'Change',
    modelReadyBadge: 'Ready',
    modelDownloadingBadge: 'Downloading',
    webGpuLabel: 'WebGPU acceleration',
    webGpuHelpTitle: 'What does WebGPU acceleration do?',
    webGpuHelpText:
      'Uses your graphics card to speed up transcription on long recordings. If your browser or device does not support it, the app automatically switches to your processor.',
    whisperLangLabel: 'Speech language',
    whisperLangAuto: 'Auto-detect',

    modelModalTitle: 'Choose Recognition Model',
    modelModalDescription:
      'Pick the model that matches your audio language and device. Click or hover the question icon to view pros and cons.',
    colModel: 'Model',
    colSize: 'Size',
    colPunctuation: 'Punctuation',
    colSpeed: 'Speed',
    colQuality: 'Quality',
    colLanguages: 'Languages',
    colDevice: 'Recommended',
    colAction: 'Select',
    yes: 'Yes',
    no: 'No',
    devicePhonePc: 'PC & Phone',
    deviceModernPhonePc: 'PC / Modern Phone',
    devicePc: 'PC',
    prosTitle: 'Pros',
    consTitle: 'Cons',
    selectModelBtn: 'Select',
    selectedModelBtn: 'Active',
    downloadModelBtn: 'Download',
    cancelDownloadBtn: 'Cancel',
    deleteCacheTitle: 'Remove downloaded model from browser storage',
    cachedStatus: 'Ready',

    stageExtract: 'Preparing audio track…',
    stageVad: 'Finding speech segments…',
    stageLoadModel: 'Preparing recognition model…',
    stageTranscribe: 'Transcribing speech…',
    stageDone: 'Completed',
    stageCancelled: 'Stopped (partial result saved)',
    stageError: 'Could not process file',
    statWords: 'Words',
    statSentences: 'Sentences',
    statSegments: 'Timestamps',
    statDuration: 'Duration',
    statSpeed: 'Speed',
    statEta: 'Remaining',

    resultTitle: 'Transcription Result',
    resultEmptySpeech:
      'No intelligible speech was detected in this recording. Check the audio volume or try another model.',
    partialBadge: 'Partial result',
    previewLabel: 'Text preview',
    showFullText: 'View full text',
    hideFullText: 'Collapse',
    copyText: 'Copy text',
    copied: 'Copied',
    downloadTxt: 'Download TXT',
    downloadSrt: 'SRT Subtitles',
    downloadVtt: 'VTT Subtitles',
    downloadTxtTs: 'TXT with timestamps',
    downloadMd: 'Markdown (.md)',
    downloadJson: 'JSON (.json)',
    moreFormats: 'More formats',
    subtitlesHint: 'TXT is clean readable text; SRT and VTT are timed subtitle files for video editors and players.',

    historyTitle: 'Transcription History',
    historySubtitle: 'Recent transcriptions are saved in your browser (up to 20 items).',
    historyEmpty: 'Your finished transcriptions will appear here.',
    historyOpen: 'Open',
    historyDelete: 'Delete',
    historyClearAll: 'Clear history',
    wordsShort: 'words',
    sentencesShort: 'sent.',
  },
};

/**
 * Automatically selects Russian when the user's browser prefers Russian (`ru`, `ru-RU`, etc.),
 * falling back to English otherwise. Manual choice in localStorage always wins.
 */
export function detectInitialLanguage(): Language {
  try {
    const saved = localStorage.getItem('giga_transcribe_lang');
    if (saved === 'ru' || saved === 'en') return saved;

    if (typeof navigator !== 'undefined') {
      const langs = navigator.languages?.length ? navigator.languages : [navigator.language];
      for (const l of langs) {
        if (l && l.toLowerCase().startsWith('ru')) {
          return 'ru';
        }
      }
    }
  } catch {
    // ignore storage errors
  }
  return 'en';
}
