export interface GigaAmVocab {
  tokens: string[];
  blankId: number;
  unkId: number;
}

/**
 * Check whether an output tensor buffer contains NaN or Infinity (e.g. from broken WebGPU INT8 drivers).
 */
export function hasNonFiniteValues(data: Float32Array, checkLimit = 512): boolean {
  const n = Math.min(data.length, checkLimit);
  for (let i = 0; i < n; i++) {
    if (!Number.isFinite(data[i])) return true;
  }
  return false;
}

/**
 * Parse `istupakov/gigaam-v3-onnx` vocabulary text files (`<token> <id>` per line).
 */
export function parseGigaAmVocab(vocabText: string): GigaAmVocab {
  const entries: Array<{ token: string; id: number }> = [];
  let maxId = -1;

  for (const rawLine of vocabText.split(/\r?\n/)) {
    const line = rawLine.trimEnd();
    if (!line) continue;
    const sepIdx = line.lastIndexOf(' ');
    if (sepIdx <= 0) continue;

    const token = line.slice(0, sepIdx);
    const id = Number(line.slice(sepIdx + 1));
    if (!Number.isFinite(id) || id < 0) continue;

    entries.push({ token, id });
    if (id > maxId) maxId = id;
  }

  const tokens = new Array<string>(maxId + 1).fill('');
  let blankId = maxId;
  let unkId = -1;

  for (const { token, id } of entries) {
    tokens[id] = token;
    if (token === '<blk>') blankId = id;
    if (token === '<unk>') unkId = id;
  }

  return { tokens, blankId, unkId };
}

/**
 * Convert SentencePiece / character token IDs into clean readable text.
 */
export function decodeTokenIds(ids: number[], vocab: GigaAmVocab): string {
  let out = '';
  for (const id of ids) {
    if (id === vocab.blankId || id === vocab.unkId || id < 0 || id >= vocab.tokens.length) {
      continue;
    }
    out += vocab.tokens[id];
  }
  return out.replace(/\u2581/g, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * Greedy CTC decoding over flat log_probs [1, T, V] with optional valid length.
 * Collapses consecutive duplicates and strips blank tokens.
 */
export function greedyDecodeCtc(
  logProbs: Float32Array,
  timeSteps: number,
  vocabSize: number,
  validLength: number,
  vocab: GigaAmVocab,
): string {
  const steps = Math.max(0, Math.min(timeSteps, validLength));
  const ids: number[] = [];
  let prev = -1;

  for (let t = 0; t < steps; t++) {
    const base = t * vocabSize;
    let bestId = vocab.blankId;
    let bestVal = Number.NEGATIVE_INFINITY;

    for (let v = 0; v < vocabSize; v++) {
      const val = logProbs[base + v];
      if (val > bestVal) {
        bestVal = val;
        bestId = v;
      }
    }

    if (bestId !== prev && bestId !== vocab.blankId) {
      ids.push(bestId);
    }
    prev = bestId;
  }

  return decodeTokenIds(ids, vocab);
}
