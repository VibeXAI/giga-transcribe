import type { ModelSpec } from '../lib/types';

export const SILERO_VAD_MODEL = {
  id: 'silero-vad-v5',
  url: 'https://huggingface.co/onnx-community/silero-vad/resolve/main/onnx/model.onnx',
  sizeBytes: 2_243_022,
} as const;

export const DEFAULT_MODEL_ID = 'gigaam-v3-e2e-ctc-int8';

export const MODEL_CATALOG: ModelSpec[] = [
  {
    id: 'gigaam-v3-e2e-ctc-int8',
    name: 'GigaAM v3 E2E CTC (INT8)',
    shortName: 'GigaAM v3 CTC',
    engine: 'gigaam-ctc',
    defaultModel: true,
    tier: 'recommended',
    badge: {
      en: 'Default · Best for Russian',
      ru: 'По умолчанию · Лучший баланс',
    },
    tagline: {
      en: 'Fast single-pass Russian ASR with punctuation, capitalization, and numbers',
      ru: 'Быстрая модель для русского с пунктуацией, заглавными буквами и цифрами',
    },
    description: {
      en: 'Quantized INT8 ONNX export of Sber/Salute GigaAM v3 E2E CTC. Runs a single encoder pass per speech segment — fast even on CPU/WASM and ideal as the default local model.',
      ru: 'Квантованная INT8 ONNX-версия GigaAM v3 E2E CTC от Salute/Sber. Делает один проход нейросети на сегмент речи — работает быстро даже на CPU и сразу расставляет знаки препинания.',
    },
    languages: {
      en: 'Russian',
      ru: 'Русский',
    },
    hasPunctuation: true,
    sizeMB: 215,
    ramRecommendedGB: 4,
    mobileFriendly: 'moderate',
    speedRating: 5,
    qualityRating: 5,
    pros: [
      {
        en: 'Top-tier Russian recognition quality with automatic punctuation & casing',
        ru: 'Отличное качество распознавания русской речи с пунктуацией и регистром',
      },
      {
        en: 'Single-pass CTC decoding — significantly faster than RNN-T or Whisper in browsers',
        ru: 'Однопроходное CTC-декодирование — заметно быстрее RNN-T и Whisper в браузере',
      },
      {
        en: 'Downloaded once (~215 MB) and cached locally for offline reuse',
        ru: 'Скачивается один раз (~215 МБ) и дальше работает мгновенно и офлайн',
      },
    ],
    cons: [
      {
        en: 'Russian language only (English words may be transliterated)',
        ru: 'Только русский язык (английские фразы может распознавать хуже)',
      },
      {
        en: 'May exceed browser RAM limits on older/budget smartphones (< 4 GB RAM)',
        ru: 'На старых или бюджетных телефонах (< 4 ГБ ОЗУ) вкладка может упереться в лимит памяти',
      },
    ],
    files: [
      {
        key: 'model',
        url: 'https://huggingface.co/istupakov/gigaam-v3-onnx/resolve/main/v3_e2e_ctc.int8.onnx',
        sizeBytes: 224_893_347,
      },
      {
        key: 'vocab',
        url: 'https://huggingface.co/istupakov/gigaam-v3-onnx/resolve/main/v3_e2e_ctc_vocab.txt',
        sizeBytes: 2_007,
      },
    ],
  },
  {
    id: 'gigaam-v3-e2e-rnnt-int8',
    name: 'GigaAM v3 E2E RNN-T (INT8)',
    shortName: 'GigaAM v3 RNN-T',
    engine: 'gigaam-rnnt',
    tier: 'accuracy',
    badge: {
      en: 'Max Russian Accuracy',
      ru: 'Максимум точности (RU)',
    },
    tagline: {
      en: 'Transducer architecture for maximum accuracy on noisy or complex Russian speech',
      ru: 'Трансдьюсер для максимальной точности на сложной и шумной русской речи',
    },
    description: {
      en: 'Full 3-part ONNX RNN-T transducer (encoder + decoder + joint) with punctuation and text normalization. Slightly more accurate than CTC on difficult audio at the cost of slower decoding.',
      ru: 'Полная 3-компонентная ONNX-модель RNN-T (encoder + decoder + joint) с пунктуацией и нормализацией текста. Даёт максимальное качество на трудной речи, но декодируется медленнее CTC.',
    },
    languages: {
      en: 'Russian',
      ru: 'Русский',
    },
    hasPunctuation: true,
    sizeMB: 216,
    ramRecommendedGB: 6,
    mobileFriendly: 'desktop',
    speedRating: 3,
    qualityRating: 5,
    pros: [
      {
        en: 'Highest accuracy for Russian speech, especially with noise, accents, or overlapping words',
        ru: 'Максимальная точность для русского языка, особенно при шуме и быстрой речи',
      },
      {
        en: 'Built-in punctuation, capitalization, and numeric normalization',
        ru: 'Встроенная пунктуация, заглавные буквы и нормализация чисел',
      },
      {
        en: 'Same compact download footprint (~216 MB INT8)',
        ru: 'Почти такой же размер загрузки (~216 МБ в INT8)',
      },
    ],
    cons: [
      {
        en: 'Slower than CTC in the browser due to sequential frame-by-frame decoder/joint loop',
        ru: 'Медленнее CTC в браузере из-за пошагового цикла decoder/joint по кадрам',
      },
      {
        en: 'Recommended for desktop computers; Russian only',
        ru: 'Рекомендуется для ПК; поддерживает только русский язык',
      },
    ],
    files: [
      {
        key: 'encoder',
        url: 'https://huggingface.co/istupakov/gigaam-v3-onnx/resolve/main/v3_e2e_rnnt_encoder.int8.onnx',
        sizeBytes: 224_627_800,
      },
      {
        key: 'decoder',
        url: 'https://huggingface.co/istupakov/gigaam-v3-onnx/resolve/main/v3_e2e_rnnt_decoder.int8.onnx',
        sizeBytes: 1_150_000,
      },
      {
        key: 'joint',
        url: 'https://huggingface.co/istupakov/gigaam-v3-onnx/resolve/main/v3_e2e_rnnt_joint.int8.onnx',
        sizeBytes: 730_000,
      },
      {
        key: 'vocab',
        url: 'https://huggingface.co/istupakov/gigaam-v3-onnx/resolve/main/v3_e2e_rnnt_vocab.txt',
        sizeBytes: 11_000,
      },
    ],
  },
  {
    id: 'gigaam-v3-ctc-int8',
    name: 'GigaAM v3 CTC Raw (INT8)',
    shortName: 'GigaAM v3 Raw',
    engine: 'gigaam-ctc',
    tier: 'fast',
    badge: {
      en: 'Fastest Raw Russian',
      ru: 'Быстрый без пунктуации',
    },
    tagline: {
      en: 'Minimal 34-token Russian alphabet without punctuation for ultra-fast decoding',
      ru: 'Компактный 34-символьный алфавит без пунктуации для максимально быстрого разбора',
    },
    description: {
      en: 'Classic Russian CTC model with lowercase letters only. Useful when you want raw searchable text as quickly as possible without punctuation overhead.',
      ru: 'Классическая русская CTC-модель со строчными буквами без знаков препинания. Удобна для быстрого поиска по тексту или черновой расшифровки.',
    },
    languages: {
      en: 'Russian',
      ru: 'Русский',
    },
    hasPunctuation: false,
    sizeMB: 214,
    ramRecommendedGB: 4,
    mobileFriendly: 'moderate',
    speedRating: 5,
    qualityRating: 4,
    pros: [
      {
        en: 'Fastest CTC head (only 34 output classes) and very clean word recognition',
        ru: 'Самый лёгкий выходной слой (всего 34 токена) и очень чистое распознавание слов',
      },
      {
        en: 'Zero punctuation hallucinations — great for keyword search and indexing',
        ru: 'Нет ошибок пунктуации — удобно для поиска ключевых слов и индексации',
      },
    ],
    cons: [
      {
        en: 'Outputs lowercase text with no commas, periods, or capitalization',
        ru: 'Выдаёт текст только строчными буквами без запятых и точек',
      },
      {
        en: 'Same ~214 MB encoder size as E2E CTC; Russian only',
        ru: 'Весит те же ~214 МБ, что и E2E CTC; только русский язык',
      },
    ],
    files: [
      {
        key: 'model',
        url: 'https://huggingface.co/istupakov/gigaam-v3-onnx/resolve/main/v3_ctc.int8.onnx',
        sizeBytes: 224_690_000,
      },
      {
        key: 'vocab',
        url: 'https://huggingface.co/istupakov/gigaam-v3-onnx/resolve/main/v3_vocab.txt',
        sizeBytes: 250,
      },
    ],
  },
  {
    id: 'whisper-tiny',
    name: 'Whisper Tiny (Quantized)',
    shortName: 'Whisper Tiny',
    engine: 'whisper',
    tier: 'mobile',
    badge: {
      en: 'Mobile · Ultra-Light',
      ru: 'Для телефонов · Суперлёгкая',
    },
    tagline: {
      en: 'Compact ~45 MB model for phones, slow networks, and 99 languages',
      ru: 'Компактная модель (~45 МБ) для смартфонов, медленного интернета и 99 языков',
    },
    description: {
      en: 'OpenAI Whisper Tiny quantized for browser inference via Transformers.js. Starts almost immediately and runs reliably even on mobile devices with tight memory budgets.',
      ru: 'Квантованная OpenAI Whisper Tiny через Transformers.js. Скачивается за пару секунд и стабильно работает даже на смартфонах с ограниченной оперативной памятью.',
    },
    languages: {
      en: '99 languages (EN, RU, DE, ES, ...)',
      ru: '99 языков (RU, EN, DE, ES, ...)',
    },
    hasPunctuation: true,
    sizeMB: 45,
    ramRecommendedGB: 2,
    mobileFriendly: 'great',
    speedRating: 4,
    qualityRating: 2,
    pros: [
      {
        en: 'Tiny download (~45 MB) and very low RAM usage — runs smoothly on iOS & Android',
        ru: 'Минимальный вес (~45 МБ) и низкое потребление памяти — стабильно на iOS и Android',
      },
      {
        en: 'Supports 99 languages with automatic punctuation',
        ru: 'Поддерживает 99 языков и автоматическую пунктуацию',
      },
    ],
    cons: [
      {
        en: 'Noticeably lower accuracy on Russian compared to GigaAM v3',
        ru: 'Заметно слабее GigaAM v3 по качеству на русском языке',
      },
      {
        en: 'Can occasionally repeat phrases on noisy segments',
        ru: 'На шумных фрагментах иногда может повторять слова',
      },
    ],
    hfRepoId: 'onnx-community/whisper-tiny',
    supportsLanguageSelect: true,
  },
  {
    id: 'whisper-base',
    name: 'Whisper Base (Quantized)',
    shortName: 'Whisper Base',
    engine: 'whisper',
    tier: 'multilingual',
    badge: {
      en: 'Balanced · Multilingual',
      ru: 'Баланс · Мультиязычная',
    },
    tagline: {
      en: 'Lightweight multilingual model (~80 MB) with better quality than Tiny',
      ru: 'Лёгкая мультиязычная модель (~80 МБ), заметно точнее Tiny',
    },
    description: {
      en: 'A practical middle ground for English, European, or mixed-language audio on both modern smartphones and laptops.',
      ru: 'Удачный компромисс для английского, европейских или смешанных аудиозаписей — работает на современных смартфонах и ноутбуках.',
    },
    languages: {
      en: '99 languages (EN, RU, DE, ES, ...)',
      ru: '99 языков (RU, EN, DE, ES, ...)',
    },
    hasPunctuation: true,
    sizeMB: 80,
    ramRecommendedGB: 3,
    mobileFriendly: 'great',
    speedRating: 3,
    qualityRating: 3,
    pros: [
      {
        en: 'Compact (~80 MB), works on modern phones and handles 99 languages',
        ru: 'Компактная (~80 МБ), работает на современных телефонах и знает 99 языков',
      },
      {
        en: 'Good accuracy on English and mixed Russian-English technical speech',
        ru: 'Хорошо справляется с английским и смешанной русско-английской речью',
      },
    ],
    cons: [
      {
        en: 'Still trails GigaAM v3 on pure Russian speech',
        ru: 'На чистом русском всё ещё уступает GigaAM v3',
      },
      {
        en: 'Autoregressive decoding is slower than GigaAM CTC on CPU',
        ru: 'Авторегрессионное декодирование на CPU медленнее, чем GigaAM CTC',
      },
    ],
    hfRepoId: 'onnx-community/whisper-base',
    supportsLanguageSelect: true,
  },
  {
    id: 'whisper-small',
    name: 'Whisper Small (Quantized)',
    shortName: 'Whisper Small',
    engine: 'whisper',
    tier: 'multilingual',
    badge: {
      en: 'High-Quality Multilingual',
      ru: 'Точная мультиязычная',
    },
    tagline: {
      en: 'Strong multilingual accuracy for English, mixed Russian-English, and global languages',
      ru: 'Высокая точность для английского, смешанной речи и мировых языков',
    },
    description: {
      en: 'Quantized Whisper Small delivers strong multilingual transcription with punctuation and capitalization. Best used on desktop browsers (especially with WebGPU).',
      ru: 'Квантованная Whisper Small обеспечивает высокое качество на английском и других языках с пунктуацией. Оптимальна для ПК (особенно с WebGPU).',
    },
    languages: {
      en: '99 languages (EN, RU, DE, ES, ...)',
      ru: '99 языков (RU, EN, DE, ES, ...)',
    },
    hasPunctuation: true,
    sizeMB: 210,
    ramRecommendedGB: 6,
    mobileFriendly: 'desktop',
    speedRating: 2,
    qualityRating: 4,
    pros: [
      {
        en: 'High accuracy across English, Russian-English code-switching, and 99 languages',
        ru: 'Высокая точность на английском, смешанной RU/EN речи и 99 языках',
      },
      {
        en: 'Full punctuation, capitalization, and solid handling of accents',
        ru: 'Пунктуация, заглавные буквы и уверенная работа с акцентами',
      },
    ],
    cons: [
      {
        en: 'Heavier (~210 MB) and slower on CPU than GigaAM CTC',
        ru: 'Тяжелее (~210 МБ) и медленнее на CPU, чем GigaAM CTC',
      },
      {
        en: 'Desktop / WebGPU strongly recommended for long videos',
        ru: 'Для длинных видео желателен ПК с WebGPU',
      },
    ],
    hfRepoId: 'onnx-community/whisper-small',
    supportsLanguageSelect: true,
  },
];

export function getModelById(id: string): ModelSpec {
  const found = MODEL_CATALOG.find((m) => m.id === id);
  if (!found) {
    throw new Error(`Unknown model id: ${id}`);
  }
  return found;
}
