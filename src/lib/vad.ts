import type * as ort from 'onnxruntime-web';
import { SAMPLE_RATE } from './mel';
import type { SpeechChunk } from './types';

export interface MergeSplitOptions {
  maxChunkSec?: number;
  minChunkSec?: number;
  mergeGapSec?: number;
  padSec?: number;
}

/**
 * Find the lowest-RMS-energy point inside [rangeStart, rangeEnd] for clean speech splitting.
 */
export function findLowEnergySplit(
  pcm: Float32Array,
  rangeStart: number,
  rangeEnd: number,
  sampleRate = SAMPLE_RATE,
): number {
  if (rangeEnd <= rangeStart) return rangeEnd;

  const startIdx = Math.max(0, Math.floor(rangeStart * sampleRate));
  const endIdx = Math.min(pcm.length, Math.floor(rangeEnd * sampleRate));
  const length = endIdx - startIdx;
  const winSamples = Math.floor(0.2 * sampleRate); // 200 ms window
  const stepSamples = Math.floor(0.05 * sampleRate); // 50 ms stride

  if (length <= winSamples) return rangeEnd;

  let minEnergy = Number.POSITIVE_INFINITY;
  let bestOffset = length;

  for (let offset = 0; offset <= length - winSamples; offset += stepSamples) {
    let sumSq = 0;
    const base = startIdx + offset;
    for (let i = 0; i < winSamples; i++) {
      const s = pcm[base + i];
      sumSq += s * s;
    }
    const energy = sumSq / winSamples;
    if (energy < minEnergy) {
      minEnergy = energy;
      bestOffset = offset + (winSamples >> 1);
    }
  }

  return rangeStart + bestOffset / sampleRate;
}

/**
 * Pad, collapse overlaps, greedily merge short pauses, and split oversized segments
 * at low-energy boundaries so every chunk stays within maxChunkSec.
 */
export function mergeAndSplitChunks(
  rawSegments: SpeechChunk[],
  totalDuration: number,
  pcm?: Float32Array,
  options: MergeSplitOptions = {},
): SpeechChunk[] {
  const {
    maxChunkSec = 22.0,
    minChunkSec = 0.3,
    mergeGapSec = 0.6,
    padSec = 0.15,
  } = options;

  if (totalDuration <= 0 || rawSegments.length === 0) return [];

  const padded: SpeechChunk[] = [];
  for (const seg of rawSegments) {
    const start = Math.max(0, seg.start - padSec);
    const end = Math.min(totalDuration, seg.end + padSec);
    if (end > start) {
      padded.push({ start, end });
    }
  }

  if (padded.length === 0) return [];
  padded.sort((a, b) => a.start - b.start || a.end - b.end);

  // Collapse overlapping ranges
  const collapsed: SpeechChunk[] = [padded[0]];
  for (let i = 1; i < padded.length; i++) {
    const seg = padded[i];
    const prev = collapsed[collapsed.length - 1];
    if (seg.start <= prev.end) {
      collapsed[collapsed.length - 1] = {
        start: prev.start,
        end: Math.max(prev.end, seg.end),
      };
    } else {
      collapsed.push(seg);
    }
  }

  // Greedily merge nearby speech intervals up to maxChunkSec
  const merged: SpeechChunk[] = [collapsed[0]];
  for (let i = 1; i < collapsed.length; i++) {
    const seg = collapsed[i];
    const prev = merged[merged.length - 1];
    const gap = seg.start - prev.end;
    const combinedLen = seg.end - prev.start;
    if (gap <= mergeGapSec && combinedLen <= maxChunkSec) {
      merged[merged.length - 1] = { start: prev.start, end: seg.end };
    } else {
      merged.push(seg);
    }
  }

  // Split any segment exceeding maxChunkSec at low-energy boundaries
  const finalChunks: SpeechChunk[] = [];
  for (const seg of merged) {
    let curStart = seg.start;
    while (seg.end - curStart > maxChunkSec + 1e-6) {
      const hardEnd = curStart + maxChunkSec;
      const searchStart = curStart + maxChunkSec * 0.65;
      let splitAt = pcm
        ? findLowEnergySplit(pcm, searchStart, hardEnd)
        : hardEnd;
      if (splitAt <= curStart + minChunkSec) {
        splitAt = hardEnd;
      }
      finalChunks.push({
        start: Number(curStart.toFixed(3)),
        end: Number(splitAt.toFixed(3)),
      });
      curStart = splitAt;
    }

    if (seg.end - curStart >= minChunkSec || finalChunks.length === 0) {
      finalChunks.push({
        start: Number(curStart.toFixed(3)),
        end: Number(seg.end.toFixed(3)),
      });
    }
  }

  if (finalChunks.length > 1) {
    const filtered = finalChunks.filter((c) => c.end - c.start >= minChunkSec);
    if (filtered.length > 0) return filtered;
  }

  return finalChunks;
}

export function createFixedChunks(
  totalDuration: number,
  pcm?: Float32Array,
  maxChunkSec = 20.0,
): SpeechChunk[] {
  if (totalDuration <= 0) return [];
  return mergeAndSplitChunks([{ start: 0, end: totalDuration }], totalDuration, pcm, {
    maxChunkSec,
    padSec: 0,
  });
}

/**
 * Run Silero VAD v5 ONNX over a 16 kHz mono float32 waveform.
 * Follows Silero VAD v5 OnnxWrapper: 512-sample frames + 64-sample context ([1, 576]),
 * LSTM state [2, 1, 128], and scalar int64 sr=16000.
 */
export async function runSileroVadOnnx(
  ortModule: typeof ort,
  session: ort.InferenceSession,
  pcm: Float32Array,
  options?: {
    threshold?: number;
    minSilenceDurationMs?: number;
    speechPadMs?: number;
    maxChunkSec?: number;
    onProgress?: (fraction: number) => void;
    isCancelled?: () => boolean;
  },
): Promise<SpeechChunk[]> {
  const {
    threshold = 0.5,
    minSilenceDurationMs = 250,
    speechPadMs = 30,
    maxChunkSec = 22.0,
    onProgress,
    isCancelled,
  } = options ?? {};

  const totalSamples = pcm.length;
  const totalDuration = totalSamples / SAMPLE_RATE;
  if (totalSamples === 0) return [];

  const frameSize = 512;
  const contextSize = 64;
  const negThreshold = Math.max(threshold - 0.15, 0.01);
  const minSilenceSamples = Math.round((SAMPLE_RATE * minSilenceDurationMs) / 1000);
  const speechPadSamples = Math.round((SAMPLE_RATE * speechPadMs) / 1000);

  let stateData = new Float32Array(2 * 1 * 128);
  const context = new Float32Array(contextSize);
  const frameWithContext = new Float32Array(contextSize + frameSize);
  const srTensor = new ortModule.Tensor('int64', BigInt64Array.from([BigInt(SAMPLE_RATE)]), []);

  const inputNames = session.inputNames;
  const outputNames = session.outputNames;
  const inputName = inputNames.find((n) => n === 'input') ?? inputNames[0];
  const stateName = inputNames.find((n) => n === 'state') ?? inputNames[1];
  const srName = inputNames.find((n) => n === 'sr') ?? inputNames[2];
  const probOutName = outputNames.find((n) => n === 'output') ?? outputNames[0];
  const stateOutName = outputNames.find((n) => n !== probOutName) ?? outputNames[1];

  const rawSegments: SpeechChunk[] = [];
  let triggered = false;
  let tempEndSample = 0;
  let currentStartSample = 0;

  const totalFrames = Math.ceil(totalSamples / frameSize);
  const reportEvery = Math.max(1, Math.floor(totalFrames / 80));

  for (let frameIdx = 0; frameIdx < totalFrames; frameIdx++) {
    if (isCancelled?.()) {
      throw new DOMException('VAD cancelled by user', 'AbortError');
    }

    const offset = frameIdx * frameSize;
    frameWithContext.set(context, 0);

    const remaining = totalSamples - offset;
    if (remaining >= frameSize) {
      frameWithContext.set(pcm.subarray(offset, offset + frameSize), contextSize);
    } else {
      frameWithContext.fill(0, contextSize);
      frameWithContext.set(pcm.subarray(offset, totalSamples), contextSize);
    }

    // Save tail as next frame's context
    context.set(frameWithContext.subarray(frameSize, frameSize + contextSize), 0);

    const feeds: Record<string, ort.Tensor> = {
      [inputName]: new ortModule.Tensor('float32', frameWithContext, [1, contextSize + frameSize]),
      [stateName]: new ortModule.Tensor('float32', stateData, [2, 1, 128]),
    };
    if (srName) {
      feeds[srName] = srTensor;
    }

    const outputs = await session.run(feeds);
    const speechProb = (outputs[probOutName].data as Float32Array)[0];
    const nextState = outputs[stateOutName].data as Float32Array;
    stateData = new Float32Array(nextState);

    const currentSample = offset + frameSize;

    if (speechProb >= threshold && tempEndSample !== 0) {
      tempEndSample = 0;
    }

    if (speechProb >= threshold && !triggered) {
      triggered = true;
      currentStartSample = Math.max(0, currentSample - speechPadSamples - frameSize);
    } else if (speechProb < negThreshold && triggered) {
      if (tempEndSample === 0) {
        tempEndSample = currentSample;
      }
      if (currentSample - tempEndSample >= minSilenceSamples) {
        const endSample = Math.min(totalSamples, tempEndSample + speechPadSamples);
        if (endSample > currentStartSample) {
          rawSegments.push({
            start: currentStartSample / SAMPLE_RATE,
            end: endSample / SAMPLE_RATE,
          });
        }
        triggered = false;
        tempEndSample = 0;
      }
    }

    if (onProgress && (frameIdx % reportEvery === 0 || frameIdx === totalFrames - 1)) {
      onProgress((frameIdx + 1) / totalFrames);
    }
  }

  if (triggered && totalSamples > currentStartSample) {
    rawSegments.push({
      start: currentStartSample / SAMPLE_RATE,
      end: totalDuration,
    });
  }

  onProgress?.(1);

  return mergeAndSplitChunks(rawSegments, totalDuration, pcm, {
    maxChunkSec,
  });
}
