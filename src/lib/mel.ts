/**
 * Bit-accurate torchaudio-compatible Log-Mel Spectrogram extractor for GigaAM v3.
 *
 * Matches:
 *   torchaudio.transforms.MelSpectrogram(
 *     sample_rate=16000, n_mels=64, win_length=320, hop_length=160,
 *     n_fft=320, mel_scale="htk", norm=None, center=False
 *   )
 * followed by:
 *   torch.log(x.clamp(1e-9, 1e9))
 */

export const SAMPLE_RATE = 16000;
export const N_MELS = 64;
export const N_FFT = 320;
export const WIN_LENGTH = 320;
export const HOP_LENGTH = 160;
const N_BINS = (N_FFT >> 1) + 1; // 161
const SUB_N = 64; // 320 = 5 * 64
const RADIX_R = 5;

// Precompute periodic Hann window matching torch.hann_window(320, periodic=True)
const HANN_WINDOW = new Float32Array(WIN_LENGTH);
for (let i = 0; i < WIN_LENGTH; i++) {
  HANN_WINDOW[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / WIN_LENGTH));
}

// Precompute 64-point radix-2 FFT bit-reversal table and twiddle factors
const BIT_REV_64 = new Uint8Array(SUB_N);
for (let i = 0; i < SUB_N; i++) {
  let x = i;
  let r = 0;
  for (let b = 0; b < 6; b++) {
    r = (r << 1) | (x & 1);
    x >>= 1;
  }
  BIT_REV_64[i] = r;
}

const TWIDDLE_64_COS = new Float64Array(SUB_N >> 1);
const TWIDDLE_64_SIN = new Float64Array(SUB_N >> 1);
for (let i = 0; i < SUB_N >> 1; i++) {
  const angle = (-2 * Math.PI * i) / SUB_N;
  TWIDDLE_64_COS[i] = Math.cos(angle);
  TWIDDLE_64_SIN[i] = Math.sin(angle);
}

// Precompute radix-5 outer combine twiddles W_320^(r * k) for r = 1..4, k = 0..160
const COMBINE_COS = new Float64Array(RADIX_R * N_BINS);
const COMBINE_SIN = new Float64Array(RADIX_R * N_BINS);
for (let r = 0; r < RADIX_R; r++) {
  for (let k = 0; k < N_BINS; k++) {
    const angle = (-2 * Math.PI * r * k) / N_FFT;
    COMBINE_COS[r * N_BINS + k] = Math.cos(angle);
    COMBINE_SIN[r * N_BINS + k] = Math.sin(angle);
  }
}

function hzToMelHtk(hz: number): number {
  return 2595.0 * Math.log10(1.0 + hz / 700.0);
}

function melToHzHtk(mel: number): number {
  return 700.0 * (Math.pow(10.0, mel / 2595.0) - 1.0);
}

/**
 * Create HTK triangular mel filterbank matching torchaudio.functional.melscale_fbanks
 * with norm=None. Returned as flat Float32Array of shape [N_MELS, N_BINS].
 */
export function createMelFilterbank(
  sampleRate = SAMPLE_RATE,
  nFft = N_FFT,
  nMels = N_MELS,
  fMin = 0,
  fMax = sampleRate / 2,
): Float32Array {
  const nBins = (nFft >> 1) + 1;
  const allFreqs = new Float64Array(nBins);
  for (let i = 0; i < nBins; i++) {
    allFreqs[i] = (sampleRate / 2) * (i / (nBins - 1));
  }

  const mMin = hzToMelHtk(fMin);
  const mMax = hzToMelHtk(fMax);
  const mPts = new Float64Array(nMels + 2);
  const fPts = new Float64Array(nMels + 2);
  for (let i = 0; i < nMels + 2; i++) {
    mPts[i] = mMin + ((mMax - mMin) * i) / (nMels + 1);
    fPts[i] = melToHzHtk(mPts[i]);
  }

  const fb = new Float32Array(nMels * nBins);
  for (let m = 0; m < nMels; m++) {
    const fLeft = fPts[m];
    const fCenter = fPts[m + 1];
    const fRight = fPts[m + 2];
    const downDenom = fCenter - fLeft;
    const upDenom = fRight - fCenter;
    const rowOffset = m * nBins;

    for (let k = 0; k < nBins; k++) {
      const freq = allFreqs[k];
      const downSlope = downDenom > 0 ? (freq - fLeft) / downDenom : 0;
      const upSlope = upDenom > 0 ? (fRight - freq) / upDenom : 0;
      const val = Math.max(0, Math.min(downSlope, upSlope));
      fb[rowOffset + k] = val;
    }
  }
  return fb;
}

const MEL_FB = createMelFilterbank();

// Sparse representation of mel filterbank rows for fast matmul (each filter touches only ~5-15 non-zero bins!)
interface SparseFilterRow {
  startBin: number;
  endBin: number; // exclusive
  weights: Float32Array;
}

const SPARSE_MEL_FB: SparseFilterRow[] = [];
for (let m = 0; m < N_MELS; m++) {
  const rowOffset = m * N_BINS;
  let start = N_BINS;
  let end = 0;
  for (let k = 0; k < N_BINS; k++) {
    if (MEL_FB[rowOffset + k] > 0) {
      if (k < start) start = k;
      if (k + 1 > end) end = k + 1;
    }
  }
  if (start >= end) {
    SPARSE_MEL_FB.push({ startBin: 0, endBin: 0, weights: new Float32Array(0) });
  } else {
    SPARSE_MEL_FB.push({
      startBin: start,
      endBin: end,
      weights: MEL_FB.slice(rowOffset + start, rowOffset + end),
    });
  }
}

/** In-place 64-point radix-2 complex FFT (re, im length 64). */
function fft64(re: Float64Array, im: Float64Array): void {
  // Bit-reversal permutation
  for (let i = 0; i < SUB_N; i++) {
    const j = BIT_REV_64[i];
    if (j > i) {
      const tr = re[i];
      re[i] = re[j];
      re[j] = tr;
      const ti = im[i];
      im[i] = im[j];
      im[j] = ti;
    }
  }

  for (let size = 2; size <= SUB_N; size <<= 1) {
    const half = size >> 1;
    const step = SUB_N / size;
    for (let i = 0; i < SUB_N; i += size) {
      for (let j = 0; j < half; j++) {
        const twIdx = j * step;
        const wr = TWIDDLE_64_COS[twIdx];
        const wi = TWIDDLE_64_SIN[twIdx];

        const idx1 = i + j;
        const idx2 = idx1 + half;
        const vr = re[idx2] * wr - im[idx2] * wi;
        const vi = re[idx2] * wi + im[idx2] * wr;

        re[idx2] = re[idx1] - vr;
        im[idx2] = im[idx1] - vi;
        re[idx1] += vr;
        im[idx1] += vi;
      }
    }
  }
}

export interface MelSpectrogramResult {
  /** Flat Float32Array of shape [1, 64, numFrames] (mel-major, matching ONNX [B, 64, T]) */
  features: Float32Array;
  numFrames: number;
  numMels: number;
}

/**
 * Compute GigaAM v3 Log-Mel Spectrogram for a 16 kHz mono float32 waveform.
 * Returns features in layout [1, 64, T] ready for ONNX Runtime Web.
 */
export function computeLogMelSpectrogram(waveform: Float32Array): MelSpectrogramResult {
  const numSamples = waveform.length;
  if (numSamples < WIN_LENGTH) {
    return { features: new Float32Array(0), numFrames: 0, numMels: N_MELS };
  }

  const numFrames = Math.floor((numSamples - WIN_LENGTH) / HOP_LENGTH) + 1;
  const features = new Float32Array(N_MELS * numFrames);

  // Reusable scratch buffers
  const subRe = Array.from({ length: RADIX_R }, () => new Float64Array(SUB_N));
  const subIm = Array.from({ length: RADIX_R }, () => new Float64Array(SUB_N));
  const powerSpec = new Float64Array(N_BINS);

  for (let t = 0; t < numFrames; t++) {
    const offset = t * HOP_LENGTH;

    // Split windowed 320-sample frame into 5 subsequences of length 64
    for (let r = 0; r < RADIX_R; r++) {
      const re = subRe[r];
      const im = subIm[r];
      for (let m = 0; m < SUB_N; m++) {
        const n = m * RADIX_R + r;
        re[m] = waveform[offset + n] * HANN_WINDOW[n];
        im[m] = 0;
      }
      fft64(re, im);
    }

    // Combine 5 sub-FFTs into bins k = 0..160 and compute power spectrum |X[k]|^2
    for (let k = 0; k < N_BINS; k++) {
      const kMod = k & 63; // k % 64
      let sumRe = subRe[0][kMod];
      let sumIm = subIm[0][kMod];

      for (let r = 1; r < RADIX_R; r++) {
        const twIdx = r * N_BINS + k;
        const wr = COMBINE_COS[twIdx];
        const wi = COMBINE_SIN[twIdx];
        const xr = subRe[r][kMod];
        const xi = subIm[r][kMod];
        sumRe += xr * wr - xi * wi;
        sumIm += xr * wi + xi * wr;
      }

      powerSpec[k] = sumRe * sumRe + sumIm * sumIm;
    }

    // Apply sparse mel filterbank + natural log clamp(1e-9, 1e9)
    for (let m = 0; m < N_MELS; m++) {
      const row = SPARSE_MEL_FB[m];
      const weights = row.weights;
      const start = row.startBin;
      let energy = 0;
      for (let i = 0; i < weights.length; i++) {
        energy += powerSpec[start + i] * weights[i];
      }
      if (energy < 1e-9) energy = 1e-9;
      else if (energy > 1e9) energy = 1e9;
      features[m * numFrames + t] = Math.log(energy);
    }
  }

  return { features, numFrames, numMels: N_MELS };
}
