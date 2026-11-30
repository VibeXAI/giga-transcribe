<div align="center">

# GigaTranscribe Web

**Статическое веб-приложение (PWA) для локальной транскрибации аудио и видео прямо в браузере — без бэкенда**  
На базе **GigaAM v3**, **Whisper**, **Silero VAD**, **ONNX Runtime Web** и **Mediabunny**.

[![English](https://img.shields.io/badge/README-English-6366f1?style=for-the-badge)](./README.md)
[![Русский](https://img.shields.io/badge/README-Русский-0ea5e9?style=for-the-badge)](./README.ru.md)
[![License: MIT](https://img.shields.io/badge/License-MIT-10b981?style=for-the-badge)](./LICENSE)

</div>

---

## Особенности

- **Без бэкенда и на 100% приватно** — чистая статика (HTML, JS, CSS на Vite). Видео и аудиофайлы **никогда не отправляются на сервер** и обрабатываются локально на вашем устройстве.
- **Один раз скачал — дальше работает офлайн** — при первом заходе модель по умолчанию (**GigaAM v3 E2E CTC INT8**) начинает загружаться автоматически и сохраняется в постоянный локальный кэш браузера (Cache API + `navigator.storage.persist()`). В следующий раз модель открывается мгновенно, даже без интернета.
- **Установка как PWA** — можно установить на рабочий стол ПК (Windows / macOS / Linux) или на экран смартфона (Android / iOS).
- **Бережная работа с большими видео** — потоковый парсер WAV и [Mediabunny](https://github.com/Vanilagy/mediabunny) (`BlobSource` + WebCodecs `AudioDecoder`) извлекают аудиодорожку с диска кусками без загрузки гигабайтного видеопотока целиком в оперативную память.
- **Выбор из 6 моделей с описанием плюсов и минусов** — прямо в интерфейсе показаны преимущества, ограничения, размер, скорость и совместимость со смартфонами и ПК.
- **Умная сегментация речи (Silero VAD)** — локальный Silero VAD v5 (ONNX) находит фрагменты речи и делит длинные отрывки по точкам минимальной энергии.
- **Живой вывод текста и 6 форматов экспорта** — сегменты появляются по мере распознавания вместе со скоростью (`x`) и оставшимся временем (ETA). Доступны поиск, копирование и экспорт в **TXT**, **TXT+TS**, **Markdown**, **SRT**, **VTT** и **JSON**.
- **Двуязычный интерфейс** — встроенное переключение **EN / RU** (по умолчанию английский).

---

## Доступные модели

| Модель | По умолчанию | Размер | Языки | Пунктуация | Для чего лучше | Главные плюсы | Главные минусы |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- | :--- |
| **GigaAM v3 E2E CTC (INT8)** | **Да** | ~215 МБ | Русский | Да | ПК и современные смартфоны | Отличное качество русского + пунктуация и регистр; быстрый однопроходный CTC даже на CPU | Только русский; может упираться в ОЗУ на старых телефонах (<4 ГБ RAM) |
| **GigaAM v3 E2E RNN-T (INT8)** | — | ~216 МБ | Русский | Да | ПК (максимум точности) | Максимальное качество на шумной и сложной русской речи + пунктуация | Медленнее CTC в браузере из-за пошагового декодирования; только русский |
| **GigaAM v3 CTC Raw (INT8)** | — | ~214 МБ | Русский | Нет | Быстрая индексация | Компактный алфавит (34 токена), высокая скорость, без ошибок пунктуации | Только строчные буквы без знаков препинания; только русский |
| **Whisper Tiny (Q8)** | — | ~45 МБ | 99 языков | Да | Смартфоны и слабый интернет | Минимальный размер (~45 МБ) и малое потребление ОЗУ, стабильно на iOS/Android, 99 языков | Заметно уступает GigaAM v3 по качеству на русском |
| **Whisper Base (Q8)** | — | ~80 МБ | 99 языков | Да | Телефоны и ноутбуки | Удачный баланс размера и качества для английского и смешанной RU/EN речи | На чистом русском слабее GigaAM v3; медленнее CTC на CPU |
| **Whisper Small (Q8)** | — | ~210 МБ | 99 языков | Да | ПК (мультиязычные записи) | Высокая точность на английском, смешанной RU/EN речи и 99 языках | Тяжелее и медленнее на CPU; рекомендуется ПК |

> **Где хранятся веса моделей и WASM-рантайм:** Сама папка `dist/` весит меньше 2 МБ (только HTML/JS/CSS), поэтому без проблем деплоится на Cloudflare Pages (лимит 25 МБ на файл), GitHub Pages, Vercel и Netlify. WASM-рантайм `onnxruntime-web` (кэшируется PWA Service Worker для офлайна, можно переопределить через `VITE_ORT_WASM_URL`) и квантованные ONNX-веса (`istupakov/gigaam-v3-onnx`, `onnx-community/silero-vad`, `onnx-community/whisper-*`) загружаются один раз и сохраняются локально в браузере пользователя.

---

## Локальный запуск

### Требования

- **Node.js 20+** (рекомендуется Node 22)
- **npm 10+**

### Установка и запуск

```bash
git clone https://github.com/VibeXAI/giga-transcribe.git
cd giga-transcribe

npm install
npm run dev
```

Откройте `http://localhost:5173` в браузере.

### Полезные команды

```bash
npm run dev        # Локальный сервер разработки (с заголовками COOP/COEP)
npm run typecheck  # Проверка типов TypeScript
npm test           # Юнит-тесты Vitest (Log-Mel, VAD, CTC, экспортёры)
npm run build      # Сборка статического сайта в папку dist/
npm run preview    # Локальный предпросмотр собранного dist/
```

---

## Деплой как статического сайта

Команда `npm run build` собирает компактный (< 2 МБ) статический сайт в папку `dist/` с относительными путями `./`. Его можно выложить на любой статический хостинг:

### Cloudflare Pages / Netlify / Vercel
Конфиги заголовков уже готовы в репозитории:
- **Cloudflare Pages:** [`public/_headers`](./public/_headers)
- **Netlify:** [`netlify.toml`](./netlify.toml)
- **Vercel:** [`vercel.json`](./vercel.json)

Подключите репозиторий и укажите:
- **Build command:** `npm run build`
- **Publish / Output directory:** `dist`

### GitHub Pages / свой Nginx / S3
Просто раздайте содержимое папки `dist/`. Благодаря `base: './'` в `vite.config.ts` приложение корректно работает как в корне домена, так и по пути `/<repo-name>/`.

> **Совет по ускорению на CPU:** Заголовки
> ```http
> Cross-Origin-Opener-Policy: same-origin
> Cross-Origin-Embedder-Policy: credentialless
> ```
> включают `SharedArrayBuffer` и многопоточный WASM SIMD (ускорение в 2–3 раза). Если хостинг не отдаёт эти заголовки (например, стандартный GitHub Pages), приложение автоматически переключится в однопоточный WASM SIMD и продолжит стабильно работать.

---

## Благодарности и лицензия

- [salute-developers/GigaAM](https://github.com/salute-developers/GigaAM) — модели GigaAM v3 (MIT)
- [istupakov/gigaam-v3-onnx](https://huggingface.co/istupakov/gigaam-v3-onnx) — квантованные INT8 ONNX-версии GigaAM v3 (MIT)
- [snakers4/silero-vad](https://github.com/snakers4/silero-vad) и [onnx-community/silero-vad](https://huggingface.co/onnx-community/silero-vad) — Silero VAD v5 (MIT)
- [OpenAI Whisper](https://github.com/openai/whisper) и [Transformers.js](https://github.com/huggingface/transformers.js) — мультиязычные модели ASR в браузере
- [Mediabunny](https://github.com/Vanilagy/mediabunny) — потоковый медиа-инструментарий на чистом TypeScript

Проект распространяется под лицензией [MIT](./LICENSE).
