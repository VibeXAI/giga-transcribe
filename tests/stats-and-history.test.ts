import { describe, expect, it } from 'vitest';
import { clearHistory, deleteHistoryEntry, loadHistory, saveHistoryEntry } from '../src/lib/history';
import { computeTranscriptStats } from '../src/lib/stats';
import type { TranscriptionResult } from '../src/lib/types';

const mockResult: TranscriptionResult = {
  fileName: 'meeting.mp4',
  fileSizeBytes: 5_000_000,
  durationSec: 42.5,
  modelId: 'gigaam-v3-e2e-ctc-int8',
  modelName: 'GigaAM v3 E2E CTC (INT8)',
  backend: 'wasm',
  elapsedSec: 3.1,
  cancelled: false,
  segments: [
    { index: 1, start: 0, end: 5, text: 'Добрый день, коллеги! Начинаем встречу.' },
    { index: 2, start: 6, end: 12, text: 'Сегодня обсудим три ключевых вопроса проекта.' },
  ],
};

describe('Transcript statistics and preview', () => {
  it('computes accurate word count, sentence count, and truncated preview', () => {
    const stats = computeTranscriptStats(mockResult.segments, 45);
    expect(stats.wordCount).toBe(11);
    expect(stats.sentenceCount).toBe(3);
    expect(stats.segmentCount).toBe(2);
    expect(stats.isTruncated).toBe(true);
    expect(stats.previewText.endsWith('…')).toBe(true);
  });

  it('handles empty segments gracefully', () => {
    const stats = computeTranscriptStats([]);
    expect(stats.wordCount).toBe(0);
    expect(stats.sentenceCount).toBe(0);
    expect(stats.previewText).toBe('');
  });
});

describe('Client-side history store', () => {
  it('saves, loads, deletes, and clears history entries', async () => {
    await clearHistory();
    expect(await loadHistory()).toHaveLength(0);

    const afterSave = await saveHistoryEntry(mockResult);
    expect(afterSave).toHaveLength(1);
    expect(afterSave[0].wordCount).toBe(11);
    expect(afterSave[0].result.fileName).toBe('meeting.mp4');

    const afterDelete = await deleteHistoryEntry(afterSave[0].id);
    expect(afterDelete).toHaveLength(0);
  });
});
