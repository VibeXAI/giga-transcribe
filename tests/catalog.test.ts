import { describe, expect, it } from 'vitest';
import { DEFAULT_MODEL_ID, getModelById, MODEL_CATALOG, SILERO_VAD_MODEL } from '../src/models/catalog';

describe('Model catalog integrity', () => {
  it('includes the default GigaAM v3 E2E CTC INT8 model', () => {
    const def = getModelById(DEFAULT_MODEL_ID);
    expect(def.defaultModel).toBe(true);
    expect(def.engine).toBe('gigaam-ctc');
    expect(def.hasPunctuation).toBe(true);
  });

  it('has complete bilingual pros/cons and valid HTTPS URLs for every model', () => {
    expect(MODEL_CATALOG.length).toBeGreaterThanOrEqual(5);
    expect(SILERO_VAD_MODEL.url.startsWith('https://')).toBe(true);

    for (const model of MODEL_CATALOG) {
      expect(model.pros.length).toBeGreaterThan(0);
      expect(model.cons.length).toBeGreaterThan(0);
      for (const p of model.pros) {
        expect(p.en.length).toBeGreaterThan(5);
        expect(p.ru.length).toBeGreaterThan(5);
      }
      for (const c of model.cons) {
        expect(c.en.length).toBeGreaterThan(5);
        expect(c.ru.length).toBeGreaterThan(5);
      }
      if (model.engine === 'whisper') {
        expect(model.hfRepoId).toBeTruthy();
      } else {
        expect(model.files && model.files.length >= 2).toBe(true);
        for (const f of model.files ?? []) {
          expect(f.url.startsWith('https://')).toBe(true);
        }
      }
    }
  });
});
