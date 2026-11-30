import { describe, expect, it } from 'vitest';
import {
  formatHms,
  formatSrtTime,
  formatVttTime,
  renderExport,
  toJson,
  toMd,
  toSrt,
  toTxt,
  toTxtTs,
  toVtt,
} from '../src/lib/exporters';
import type { TranscriptionResult } from '../src/lib/types';

const sampleResult: TranscriptionResult = {
  fileName: 'lecture.mp4',
  fileSizeBytes: 12_345_678,
  durationSec: 125.5,
  modelId: 'gigaam-v3-e2e-ctc-int8',
  modelName: 'GigaAM v3 E2E CTC (INT8)',
  backend: 'wasm',
  elapsedSec: 14.2,
  cancelled: false,
  segments: [
    { index: 1, start: 0.5, end: 3.25, text: 'Привет, мир!' },
    { index: 2, start: 4.0, end: 7.5, text: 'Это локальная транскрибация.' },
    { index: 3, start: 12.0, end: 15.125, text: 'Новый абзац после паузы.' },
  ],
};

describe('Transcript exporters', () => {
  it('formats timestamps accurately', () => {
    expect(formatHms(3661)).toBe('01:01:01');
    expect(formatSrtTime(65.432)).toBe('00:01:05,432');
    expect(formatVttTime(65.432)).toBe('00:01:05.432');
  });

  it('renders plain text with paragraph breaks on pauses >= 3s', () => {
    const txt = toTxt(sampleResult.segments);
    expect(txt).toBe('Привет, мир! Это локальная транскрибация.\n\nНовый абзац после паузы.\n');
  });

  it('renders timestamped text, SRT, VTT, Markdown, and JSON', () => {
    expect(toTxtTs(sampleResult.segments)).toContain('[00:00:00 - 00:00:03] Привет, мир!');
    expect(toSrt(sampleResult.segments)).toContain('1\n00:00:00,500 --> 00:00:03,250\nПривет, мир!');
    expect(toVtt(sampleResult.segments)).toContain('WEBVTT\n\n00:00:00.500 --> 00:00:03.250');
    expect(toMd(sampleResult)).toContain('# Transcript: lecture.mp4');

    const parsed = JSON.parse(toJson(sampleResult));
    expect(parsed.filename).toBe('lecture.mp4');
    expect(parsed.segments).toHaveLength(3);
  });

  it('adds .partial suffix when cancelled', () => {
    const rendered = renderExport({ ...sampleResult, cancelled: true }, 'srt');
    expect(rendered.filename).toBe('lecture.partial.srt');
  });
});
