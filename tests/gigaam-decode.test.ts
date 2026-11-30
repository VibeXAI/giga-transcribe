import { describe, expect, it } from 'vitest';
import {
  decodeTokenIds,
  greedyDecodeCtc,
  hasNonFiniteValues,
  parseGigaAmVocab,
} from '../src/lib/gigaam-decode';

describe('GigaAM vocabulary and CTC greedy decoding', () => {
  const sampleVocabText = [
    '<unk> 0',
    '▁ 1',
    'П 2',
    'рив 3',
    'ет 4',
    ', 5',
    '▁мир 6',
    '! 7',
    '<blk> 8',
  ].join('\n');

  it('parses vocab text and identifies blank/unk tokens', () => {
    const vocab = parseGigaAmVocab(sampleVocabText);
    expect(vocab.blankId).toBe(8);
    expect(vocab.unkId).toBe(0);
    expect(vocab.tokens[6]).toBe('▁мир');
  });

  it('decodes SentencePiece tokens into clean UTF-8 Russian text', () => {
    const vocab = parseGigaAmVocab(sampleVocabText);
    expect(decodeTokenIds([1, 2, 3, 4, 5, 6, 7], vocab)).toBe('Привет, мир!');
  });

  it('collapses repeated tokens and strips blanks in greedy CTC decoding', () => {
    const vocab = parseGigaAmVocab(sampleVocabText);
    const V = 9;
    // Sequence: [blk, П, П, рив, blk, ет, ',', ▁мир, ▁мир, !, blk]
    const targetIds = [8, 2, 2, 3, 8, 4, 5, 6, 6, 7, 8];
    const T = targetIds.length;
    const logProbs = new Float32Array(T * V).fill(-10);
    targetIds.forEach((id, t) => {
      logProbs[t * V + id] = 0;
    });

    const text = greedyDecodeCtc(logProbs, T, V, T, vocab);
    expect(text).toBe('Привет, мир!');
  });

  it('detects NaN/Infinity in broken GPU buffers via hasNonFiniteValues', () => {
    expect(hasNonFiniteValues(new Float32Array([0.1, -2.3, 4.5]))).toBe(false);
    expect(hasNonFiniteValues(new Float32Array([0.1, Number.NaN, 4.5]))).toBe(true);
    expect(hasNonFiniteValues(new Float32Array([Number.POSITIVE_INFINITY]))).toBe(true);
  });
});
