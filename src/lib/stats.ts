import { toTxt } from './exporters';
import type { TranscriptSegment } from './types';

export interface TranscriptStats {
  wordCount: number;
  sentenceCount: number;
  charCount: number;
  segmentCount: number;
  readingTimeMin: number;
  previewText: string;
  isTruncated: boolean;
}

const WORD_REGEX = /[\p{L}\p{N}]+(?:[-'’][\p{L}\p{N}]+)*/gu;

/**
 * Compute human-friendly statistics and a compact preview snippet from transcript segments.
 */
export function computeTranscriptStats(
  segments: TranscriptSegment[],
  maxPreviewChars = 280,
): TranscriptStats {
  const fullText = toTxt(segments).trim();
  if (!fullText) {
    return {
      wordCount: 0,
      sentenceCount: 0,
      charCount: 0,
      segmentCount: segments.length,
      readingTimeMin: 0,
      previewText: '',
      isTruncated: false,
    };
  }

  const words = fullText.match(WORD_REGEX);
  const wordCount = words ? words.length : 0;

  // Count sentence-ending punctuation; for raw unpunctuated models, fall back to segment count
  const punctMatches = fullText.match(/[.!?…]+(?=\s|$)/g);
  const sentenceCount =
    punctMatches && punctMatches.length > 0
      ? punctMatches.length
      : wordCount > 0
        ? Math.max(1, segments.length)
        : 0;

  const charCount = fullText.length;
  const readingTimeMin = wordCount > 0 ? Math.max(1, Math.ceil(wordCount / 180)) : 0;

  const singleLine = fullText.replace(/\s+/g, ' ').trim();
  let previewText = singleLine;
  let isTruncated = false;

  if (singleLine.length > maxPreviewChars) {
    const slice = singleLine.slice(0, maxPreviewChars);
    const lastSpace = slice.lastIndexOf(' ');
    previewText = (lastSpace > maxPreviewChars * 0.6 ? slice.slice(0, lastSpace) : slice).trimEnd() + '…';
    isTruncated = true;
  }

  return {
    wordCount,
    sentenceCount,
    charCount,
    segmentCount: segments.length,
    readingTimeMin,
    previewText,
    isTruncated,
  };
}
