import { ALL_FORMATS, AudioBufferSink, BlobSource, Input } from 'mediabunny';
import { SAMPLE_RATE } from './mel';

export interface ExtractedAudio {
  pcm: Float32Array;
  durationSec: number;
  sampleRate: number;
  method: 'wav-stream' | 'mediabunny-stream' | 'webaudio';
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
 * Gently normalize quiet recordings (e.g. laptop/phone microphones) so VAD and ASR
 * receive healthy signal amplitude without clipping loud audio.
 */
export function normalizeAudioGain(pcm: Float32Array): { pcm: Float32Array; peak: number } {
  let peak = 0;
  for (let i = 0; i < pcm.length; i++) {
    const abs = Math.abs(pcm[i]);
    if (abs > peak) peak = abs;
  }

  if (peak > 0.0005 && peak < 0.35) {
    const gain = Math.min(15.0, 0.85 / peak);
    for (let i = 0; i < pcm.length; i++) {
      const scaled = pcm[i] * gain;
      pcm[i] = scaled > 1 ? 1 : scaled < -1 ? -1 : scaled;
    }
    return { pcm, peak: Math.min(1, peak * gain) };
  }

  return { pcm, peak };
}

/**
 * Linear resampler from srcRate -> dstRate (16 kHz) with fractional phase continuity
 * across streamed packets.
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

class Float32Appender {
  private chunks: Float32Array[] = [];
  private totalLength = 0;

  push(chunk: Float32Array): void {
    if (chunk.length === 0) return;
    // Copy subarray view into compact standalone slice so large backing buffers aren't retained
    this.chunks.push(chunk.slice());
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
 * Stream-parse uncompressed PCM/Float WAV directly via File.slice() in ~1 MB blocks.
 */
async function tryExtractWavStreaming(
  file: File,
  onProgress?: (fraction: number) => void,
  signal?: AbortSignal,
): Promise<ExtractedAudio | null> {
  if (file.size < 44) return null;

  const headerBuf = await file.slice(0, Math.min(file.size, 65536)).arrayBuffer();
  const view = new DataView(headerBuf);

  const riff = String.fromCharCode(
    view.getUint8(0),
    view.getUint8(1),
    view.getUint8(2),
    view.getUint8(3),
  );
  const wave = String.fromCharCode(
    view.getUint8(8),
    view.getUint8(9),
    view.getUint8(10),
    view.getUint8(11),
  );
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

    const chunkBuf = await file
      .slice(dataOffset + readBytes, dataOffset + readBytes + alignedLen)
      .arrayBuffer();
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

  const rawPcm = out.toFloat32Array();
  const { pcm } = normalizeAudioGain(rawPcm);
  return {
    pcm,
    durationSec: pcm.length / SAMPLE_RATE,
    sampleRate: SAMPLE_RATE,
    method: 'wav-stream',
  };
}

/**
 * Stream-extract audio track from large video/audio files directly off disk via
 * Mediabunny's BlobSource + AudioBufferSink (handles both planar & interleaved WebCodecs formats).
 */
async function tryExtractWithMediabunny(
  file: File,
  onProgress?: (fraction: number) => void,
  signal?: AbortSignal,
): Promise<ExtractedAudio | null> {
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
    const sink = new AudioBufferSink(audioTrack);
    const out = new Float32Appender();
    let resampler: StreamingResampler | null = null;
    let lastReportTime = 0;

    for await (const wrapped of sink.buffers()) {
      if (signal?.aborted) {
        throw new DOMException('Audio extraction cancelled', 'AbortError');
      }

      const audioBuf = wrapped.buffer;
      const frames = audioBuf.length;
      const channels = audioBuf.numberOfChannels;
      if (frames <= 0 || channels <= 0) continue;

      if (!resampler) {
        resampler = new StreamingResampler(audioBuf.sampleRate, SAMPLE_RATE);
      }

      let mono: Float32Array;
      if (channels === 1) {
        mono = audioBuf.getChannelData(0);
      } else {
        mono = new Float32Array(frames);
        const inv = 1 / channels;
        for (let ch = 0; ch < channels; ch++) {
          const chData = audioBuf.getChannelData(ch);
          for (let i = 0; i < frames; i++) {
            mono[i] += chData[i] * inv;
          }
        }
      }

      out.push(resampler.process(mono));

      const now = performance.now();
      if (onProgress && totalDuration > 0 && now - lastReportTime > 80) {
        const pos = Math.max(0, wrapped.timestamp + wrapped.duration);
        onProgress(Math.min(0.99, pos / totalDuration));
        lastReportTime = now;
      }
    }

    const rawPcm = out.toFloat32Array();
    if (rawPcm.length === 0) {
      return null;
    }

    const { pcm, peak } = normalizeAudioGain(rawPcm);
    if (peak === 0) {
      return null;
    }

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
 * Native browser Web Audio decoder + OfflineAudioContext 16 kHz resampler.
 * Ideal for microphone recordings (MediaRecorder WebM/MP4), MP3/M4A/OGG voice notes,
 * and as a universal fallback.
 */
async function extractWithWebAudio(
  file: File,
  onProgress?: (fraction: number) => void,
  signal?: AbortSignal,
): Promise<ExtractedAudio> {
  if (signal?.aborted) {
    throw new DOMException('Audio extraction cancelled', 'AbortError');
  }

  onProgress?.(0.15);
  const arrayBuffer = await file.arrayBuffer();
  if (signal?.aborted) {
    throw new DOMException('Audio extraction cancelled', 'AbortError');
  }

  onProgress?.(0.45);
  const AudioContextCtor =
    window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const audioCtx = new AudioContextCtor();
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
  const rawPcm = rendered.getChannelData(0).slice();
  const { pcm } = normalizeAudioGain(rawPcm);
  return {
    pcm,
    durationSec: pcm.length / SAMPLE_RATE,
    sampleRate: SAMPLE_RATE,
    method: 'webaudio',
  };
}

/**
 * Extract normalized 16 kHz mono float32 PCM locally from any video/audio File or mic recording.
 */
export async function extractAudio16kMono(
  file: File,
  options?: {
    onProgress?: (fraction: number) => void;
    signal?: AbortSignal;
  },
): Promise<ExtractedAudio> {
  const { onProgress, signal } = options ?? {};
  const lowerName = file.name.toLowerCase();

  // 1. Streaming WAV reader (any size, O(1) memory, works in Node & Browser)
  if (lowerName.endsWith('.wav') || file.type === 'audio/wav' || file.type === 'audio/x-wav') {
    const wavResult = await tryExtractWavStreaming(file, onProgress, signal);
    if (wavResult && wavResult.pcm.length > 0) return wavResult;
  }

  // 2. For compact files (<= 35 MB, e.g. MediaRecorder mic blobs, voice notes, short clips)
  // that aren't MKV/AVI/TS, native Web Audio C++ decoding is fastest and handles durationless WebM blobs reliably.
  const isMicOrCompact =
    file.size <= 35 * 1024 * 1024 && !/\.(mkv|avi|ts|flv)$/i.test(lowerName);

  if (isMicOrCompact && typeof window !== 'undefined' && 'AudioContext' in window) {
    try {
      const decoded = await extractWithWebAudio(file, onProgress, signal);
      if (decoded.pcm.length > 0) return decoded;
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') throw err;
      // Fall through to Mediabunny if Web Audio couldn't decode container
    }
  }

  // 3. Streaming Mediabunny demuxer + WebCodecs AudioBufferSink (for large MP4/MKV/MOV/WebM/MP3/FLAC)
  try {
    const streamed = await tryExtractWithMediabunny(file, onProgress, signal);
    if (streamed && streamed.pcm.length > 0) return streamed;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    if (err instanceof Error && err.message === 'NO_AUDIO_TRACK') {
      throw new Error('No audio track found in the selected file.');
    }
  }

  // 4. Final fallback to Web Audio API
  return extractWithWebAudio(file, onProgress, signal);
}
