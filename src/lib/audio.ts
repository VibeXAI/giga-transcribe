import { ALL_FORMATS, AudioSampleSink, BlobSource, Input } from 'mediabunny';
import { SAMPLE_RATE } from './mel';

export interface ExtractedAudio {
  pcm: Float32Array;
  durationSec: number;
  sampleRate: number;
  method: 'wav-stream' | 'mediabunny-stream' | 'webaudio-fallback';
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let idx = 0;
  let val = bytes;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx++;
  }
  return `${val.toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}

/**
 * Linear resampler from srcRate -> dstRate (16 kHz) with fractional phase continuity
 * across streamed chunks so large videos can be downsampled packet-by-packet.
 */
class StreamingResampler {
  private readonly ratio: number;
  private phase = 0;
  private hasPrev = false;
  private prevSample = 0;

  constructor(srcRate: number, dstRate = SAMPLE_RATE) {
    this.ratio = srcRate / dstRate;
  }

  process(input: Float32Array): Float32Array {
    if (input.length === 0) return new Float32Array(0);
    if (Math.abs(this.ratio - 1) < 1e-6) {
      return input.slice();
    }

    const outEstimate = Math.ceil(input.length / this.ratio) + 2;
    const out = new Float32Array(outEstimate);
    let outLen = 0;

    if (!this.hasPrev) {
      this.prevSample = input[0];
      this.hasPrev = true;
    }

    let pos = this.phase;
    const len = input.length;

    while (pos < len) {
      const idx = Math.floor(pos);
      const frac = pos - idx;
      const s0 = idx === 0 ? this.prevSample : input[idx - 1];
      const s1 = input[idx];
      out[outLen++] = s0 + (s1 - s0) * frac;
      pos += this.ratio;
    }

    this.phase = pos - len;
    this.prevSample = input[len - 1];
    return out.subarray(0, outLen);
  }
}

/** Growable Float32Array accumulator avoiding quadratic reallocations. */
class Float32Appender {
  private chunks: Float32Array[] = [];
  private totalLength = 0;

  push(chunk: Float32Array): void {
    if (chunk.length === 0) return;
    this.chunks.push(chunk);
    this.totalLength += chunk.length;
  }

  toFloat32Array(): Float32Array {
    const out = new Float32Array(this.totalLength);
    let offset = 0;
    for (const c of this.chunks) {
      out.set(c, offset);
      offset += c.length;
    }
    this.chunks = [];
    return out;
  }
}

/**
 * Stream-parse a standard PCM/Float WAV file directly via File.slice() in ~1 MB blocks
 * without loading the entire file into RAM.
 */
async function tryExtractWavStreaming(
  file: File,
  onProgress?: (fraction: number) => void,
  signal?: AbortSignal,
): Promise<ExtractedAudio | null> {
  if (file.size < 44) return null;

  const headerBuf = await file.slice(0, Math.min(file.size, 65536)).arrayBuffer();
  const view = new DataView(headerBuf);

  const riff =
    String.fromCharCode(view.getUint8(0), view.getUint8(1), view.getUint8(2), view.getUint8(3));
  const wave =
    String.fromCharCode(view.getUint8(8), view.getUint8(9), view.getUint8(10), view.getUint8(11));
  if (riff !== 'RIFF' || wave !== 'WAVE') return null;

  let offset = 12;
  let audioFormat = 0;
  let numChannels = 0;
  let sampleRate = 0;
  let bitsPerSample = 0;
  let dataOffset = -1;
  let dataSize = 0;

  while (offset + 8 <= view.byteLength) {
    const chunkId = String.fromCharCode(
      view.getUint8(offset),
      view.getUint8(offset + 1),
      view.getUint8(offset + 2),
      view.getUint8(offset + 3),
    );
    const chunkSize = view.getUint32(offset + 4, true);
    const bodyStart = offset + 8;

    if (chunkId === 'fmt ' && bodyStart + 16 <= view.byteLength) {
      audioFormat = view.getUint16(bodyStart, true);
      numChannels = view.getUint16(bodyStart + 2, true);
      sampleRate = view.getUint32(bodyStart + 4, true);
      bitsPerSample = view.getUint16(bodyStart + 14, true);
    } else if (chunkId === 'data') {
      dataOffset = bodyStart;
      dataSize = Math.min(chunkSize, file.size - bodyStart);
      break;
    }

    offset = bodyStart + chunkSize + (chunkSize & 1);
  }

  // Only handle uncompressed PCM (1) 16-bit/24-bit or IEEE float (3) 32-bit
  const supported =
    dataOffset > 0 &&
    numChannels > 0 &&
    sampleRate > 0 &&
    ((audioFormat === 1 && (bitsPerSample === 16 || bitsPerSample === 24)) ||
      (audioFormat === 3 && bitsPerSample === 32));
  if (!supported) return null;

  const bytesPerSample = bitsPerSample / 8;
  const blockAlign = bytesPerSample * numChannels;
  const resampler = new StreamingResampler(sampleRate, SAMPLE_RATE);
  const out = new Float32Appender();

  // Read in ~1 MB aligned slices
  const sliceFrames = Math.max(1024, Math.floor((1024 * 1024) / blockAlign));
  const sliceBytes = sliceFrames * blockAlign;
  let readBytes = 0;

  while (readBytes < dataSize) {
    if (signal?.aborted) {
      throw new DOMException('Audio extraction cancelled', 'AbortError');
    }
    const endByte = Math.min(dataSize, readBytes + sliceBytes);
    const alignedLen = Math.floor((endByte - readBytes) / blockAlign) * blockAlign;
    if (alignedLen <= 0) break;

    const chunkBuf = await file.slice(dataOffset + readBytes, dataOffset + readBytes + alignedLen).arrayBuffer();
    const dv = new DataView(chunkBuf);
    const frames = alignedLen / blockAlign;
    const mono = new Float32Array(frames);

    for (let f = 0; f < frames; f++) {
      let sum = 0;
      const frameBase = f * blockAlign;
      for (let ch = 0; ch < numChannels; ch++) {
        const pos = frameBase + ch * bytesPerSample;
        if (audioFormat === 1 && bitsPerSample === 16) {
          sum += dv.getInt16(pos, true) / 32768;
        } else if (audioFormat === 1 && bitsPerSample === 24) {
          const b0 = dv.getUint8(pos);
          const b1 = dv.getUint8(pos + 1);
          const b2 = dv.getInt8(pos + 2);
          const val = (b2 << 16) | (b1 << 8) | b0;
          sum += val / 8388608;
        } else {
          sum += dv.getFloat32(pos, true);
        }
      }
      mono[f] = sum / numChannels;
    }

    out.push(resampler.process(mono));
    readBytes += alignedLen;
    onProgress?.(Math.min(1, readBytes / dataSize));
  }

  const pcm = out.toFloat32Array();
  return {
    pcm,
    durationSec: pcm.length / SAMPLE_RATE,
    sampleRate: SAMPLE_RATE,
    method: 'wav-stream',
  };
}

/**
 * Stream-extract audio track from MP4, MKV, MOV, WebM, MP3, M4A, OGG, FLAC, TS
 * directly off disk via Mediabunny's BlobSource + WebCodecs AudioDecoder.
 * Never loads the video stream into memory!
 */
async function tryExtractWithMediabunny(
  file: File,
  onProgress?: (fraction: number) => void,
  signal?: AbortSignal,
): Promise<ExtractedAudio | null> {
  // Mediabunny decoding relies on WebCodecs AudioDecoder
  if (typeof AudioDecoder === 'undefined') {
    return null;
  }

  const input = new Input({
    formats: ALL_FORMATS,
    source: new BlobSource(file),
  });

  try {
    const audioTrack = await input.getPrimaryAudioTrack();
    if (!audioTrack) {
      throw new Error('NO_AUDIO_TRACK');
    }

    const decodable = await audioTrack.canDecode();
    if (!decodable) {
      return null;
    }

    const totalDuration = await input.computeDuration().catch(() => 0);
    const sink = new AudioSampleSink(audioTrack);
    const out = new Float32Appender();
    let resampler: StreamingResampler | null = null;
    let lastReportTime = 0;

    for await (const sample of sink.samples()) {
      if (signal?.aborted) {
        sample.close();
        throw new DOMException('Audio extraction cancelled', 'AbortError');
      }

      try {
        const frames = sample.numberOfFrames;
        const channels = sample.numberOfChannels;
        if (frames <= 0 || channels <= 0) continue;

        if (!resampler) {
          resampler = new StreamingResampler(sample.sampleRate, SAMPLE_RATE);
        }

        const mono = new Float32Array(frames);
        const planeBuf = new Float32Array(frames);

        for (let ch = 0; ch < channels; ch++) {
          sample.copyTo(planeBuf, {
            planeIndex: ch,
            format: 'f32-planar',
          });
          if (ch === 0) {
            mono.set(planeBuf);
          } else {
            for (let i = 0; i < frames; i++) {
              mono[i] += planeBuf[i];
            }
          }
        }

        if (channels > 1) {
          const inv = 1 / channels;
          for (let i = 0; i < frames; i++) {
            mono[i] *= inv;
          }
        }

        out.push(resampler.process(mono));

        const now = performance.now();
        if (onProgress && totalDuration > 0 && now - lastReportTime > 80) {
          const pos = Math.max(0, sample.timestamp + sample.duration);
          onProgress(Math.min(0.99, pos / totalDuration));
          lastReportTime = now;
        }
      } finally {
        sample.close();
      }
    }

    const pcm = out.toFloat32Array();
    onProgress?.(1);
    return {
      pcm,
      durationSec: pcm.length / SAMPLE_RATE,
      sampleRate: SAMPLE_RATE,
      method: 'mediabunny-stream',
    };
  } finally {
    input.dispose();
  }
}

/**
 * Fallback decoder using Web Audio API for browsers without WebCodecs
 * or audio codecs unsupported by Mediabunny.
 */
async function extractWithWebAudio(
  file: File,
  onProgress?: (fraction: number) => void,
  signal?: AbortSignal,
): Promise<ExtractedAudio> {
  if (signal?.aborted) {
    throw new DOMException('Audio extraction cancelled', 'AbortError');
  }

  onProgress?.(0.1);
  const arrayBuffer = await file.arrayBuffer();
  if (signal?.aborted) {
    throw new DOMException('Audio extraction cancelled', 'AbortError');
  }

  onProgress?.(0.4);
  const audioCtx = new AudioContext();
  let decoded: AudioBuffer;
  try {
    decoded = await audioCtx.decodeAudioData(arrayBuffer);
  } finally {
    await audioCtx.close().catch(() => undefined);
  }

  onProgress?.(0.75);
  const targetFrames = Math.max(1, Math.ceil(decoded.duration * SAMPLE_RATE));
  const offline = new OfflineAudioContext(1, targetFrames, SAMPLE_RATE);
  const source = offline.createBufferSource();
  source.buffer = decoded;
  source.connect(offline.destination);
  source.start(0);
  const rendered = await offline.startRendering();

  onProgress?.(1);
  const pcm = rendered.getChannelData(0).slice();
  return {
    pcm,
    durationSec: pcm.length / SAMPLE_RATE,
    sampleRate: SAMPLE_RATE,
    method: 'webaudio-fallback',
  };
}

/**
 * Extract 16 kHz mono float32 PCM locally from any supported video or audio File.
 * Prefers streaming parsers (WAV stream / Mediabunny WebCodecs) so gigabyte videos
 * never load their video stream into RAM.
 */
export async function extractAudio16kMono(
  file: File,
  options?: {
    onProgress?: (fraction: number) => void;
    signal?: AbortSignal;
  },
): Promise<ExtractedAudio> {
  const { onProgress, signal } = options ?? {};

  // 1. Direct streaming WAV fast path
  if (file.name.toLowerCase().endsWith('.wav') || file.type === 'audio/wav') {
    const wavResult = await tryExtractWavStreaming(file, onProgress, signal);
    if (wavResult) return wavResult;
  }

  // 2. Streaming container demuxer + WebCodecs AudioDecoder (handles multi-GB MP4/MKV/MOV/WebM/MP3/M4A/OGG/FLAC)
  try {
    const streamed = await tryExtractWithMediabunny(file, onProgress, signal);
    if (streamed) return streamed;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    if (err instanceof Error && err.message === 'NO_AUDIO_TRACK') {
      throw new Error('No audio track found in the selected file.');
    }
    // Fall through to Web Audio fallback for unsupported formats/codecs
  }

  // 3. Browser Web Audio API fallback
  return extractWithWebAudio(file, onProgress, signal);
}
