import { describe, expect, it } from 'vitest';
import { computeLogMelSpectrogram, createMelFilterbank, N_MELS } from '../src/lib/mel';

describe('GigaAM v3 Log-Mel Spectrogram', () => {
  it('matches torchaudio HTK mel filterbank sum', () => {
    const fb = createMelFilterbank();
    let sum = 0;
    for (let i = 0; i < fb.length; i++) sum += fb[i];
    expect(sum).toBeCloseTo(156.17374, 3);
  });

  it('matches golden PyTorch torchaudio output on deterministic dual-sine waveform', () => {
    // 1600 samples (0.1s at 16 kHz): 0.5*sin(2*pi*440*t) + 0.25*sin(2*pi*1000*t)
    const wav = new Float32Array(1600);
    for (let i = 0; i < wav.length; i++) {
      const t = i / 16000;
      wav[i] = 0.5 * Math.sin(2 * Math.PI * 440 * t) + 0.25 * Math.sin(2 * Math.PI * 1000 * t);
    }

    const { features, numFrames, numMels } = computeLogMelSpectrogram(wav);
    expect(numMels).toBe(N_MELS);
    expect(numFrames).toBe(9);
    expect(features.length).toBe(64 * 9);

    // Golden reference values generated directly with torchaudio.transforms.MelSpectrogram
    const expectedFrame0First8 = [
      -9.82405, -8.58018, -8.10708, -8.35034, -6.52913, -5.97118, -5.30284, -3.9865,
    ];
    const expectedFrame4First8 = [
      -11.15473, -9.91087, -8.57538, -8.81864, -6.7168, -6.04667, -5.3523, -4.01417,
    ];
    const expectedFrame4Mels20To27 = [
      -8.67624, 4.90137, 5.99787, 4.14225, -11.21465, -11.88156, -12.26298, -12.84067,
    ];

    for (let m = 0; m < 8; m++) {
      expect(features[m * numFrames + 0]).toBeCloseTo(expectedFrame0First8[m], 2);
      expect(features[m * numFrames + 4]).toBeCloseTo(expectedFrame4First8[m], 2);
    }
    for (let i = 0; i < 8; i++) {
      const m = 20 + i;
      expect(features[m * numFrames + 4]).toBeCloseTo(expectedFrame4Mels20To27[i], 2);
    }
  });

  it('returns empty features for audio shorter than one window', () => {
    const res = computeLogMelSpectrogram(new Float32Array(100));
    expect(res.numFrames).toBe(0);
    expect(res.features.length).toBe(0);
  });
});
