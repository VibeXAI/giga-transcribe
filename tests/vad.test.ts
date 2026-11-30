import { describe, expect, it } from 'vitest';
import { SAMPLE_RATE } from '../src/lib/mel';
import { createFixedChunks, findLowEnergySplit, mergeAndSplitChunks } from '../src/lib/vad';

describe('VAD chunk merging and low-energy splitting', () => {
  it('merges nearby speech intervals separated by short pauses', () => {
    const chunks = mergeAndSplitChunks(
      [
        { start: 1.0, end: 4.0 },
        { start: 4.3, end: 8.0 },
        { start: 15.0, end: 18.0 },
      ],
      20.0,
      undefined,
      { maxChunkSec: 22.0, mergeGapSec: 0.6, padSec: 0.1 },
    );

    expect(chunks).toHaveLength(2);
    expect(chunks[0].start).toBeCloseTo(0.9, 2);
    expect(chunks[0].end).toBeCloseTo(8.1, 2);
    expect(chunks[1].start).toBeCloseTo(14.9, 2);
    expect(chunks[1].end).toBeCloseTo(18.1, 2);
  });

  it('splits oversized segments at the quietest point inside the search window', () => {
    // 30 seconds of loud tone with a 1-second silence at [17.0s, 18.0s]
    const totalSec = 30;
    const pcm = new Float32Array(totalSec * SAMPLE_RATE);
    for (let i = 0; i < pcm.length; i++) {
      const t = i / SAMPLE_RATE;
      pcm[i] = t >= 17.0 && t <= 18.0 ? 0.0 : 0.6 * Math.sin(2 * Math.PI * 300 * t);
    }

    const splitAt = findLowEnergySplit(pcm, 14.3, 22.0);
    expect(splitAt).toBeGreaterThanOrEqual(17.0);
    expect(splitAt).toBeLessThanOrEqual(18.0);

    const chunks = mergeAndSplitChunks([{ start: 0, end: 30 }], 30, pcm, {
      maxChunkSec: 22.0,
      padSec: 0,
    });
    expect(chunks).toHaveLength(2);
    expect(chunks[0].end).toBeGreaterThanOrEqual(17.0);
    expect(chunks[0].end).toBeLessThanOrEqual(18.0);
    expect(chunks[1].end).toBe(30);
  });

  it('creates bounded fixed chunks', () => {
    const chunks = createFixedChunks(55, undefined, 20);
    expect(chunks).toHaveLength(3);
    for (const c of chunks) {
      expect(c.end - c.start).toBeLessThanOrEqual(20.001);
    }
  });
});
