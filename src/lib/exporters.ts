import type { ExportFormat, TranscriptSegment, TranscriptionResult } from './types';

export function formatHms(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatSubTime(seconds: number, sep: ',' | '.'): string {
  const totalMs = Math.max(0, Math.round(seconds * 1000));
  const hours = Math.floor(totalMs / 3_600_000);
  const remH = totalMs % 3_600_000;
  const minutes = Math.floor(remH / 60_000);
  const remM = remH % 60_000;
  const secs = Math.floor(remM / 1000);
  const ms = remM % 1000;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}${sep}${String(ms).padStart(3, '0')}`;
}

export function formatSrtTime(seconds: number): string {
  return formatSubTime(seconds, ',');
}

export function formatVttTime(seconds: number): string {
  return formatSubTime(seconds, '.');
}

export function toTxt(segments: TranscriptSegment[], paragraphGapSec = 3.0): string {
  if (segments.length === 0) return '';
  const paragraphs: string[][] = [[segments[0].text]];
  let prevEnd = segments[0].end;

  for (let i = 1; i < segments.length; i++) {
    const seg = segments[i];
    if (seg.start - prevEnd >= paragraphGapSec) {
      paragraphs.push([seg.text]);
    } else {
      paragraphs[paragraphs.length - 1].push(seg.text);
    }
    prevEnd = seg.end;
  }

  return paragraphs.map((p) => p.join(' ')).join('\n\n') + '\n';
}

export function toTxtTs(segments: TranscriptSegment[]): string {
  if (segments.length === 0) return '';
  return (
    segments
      .map((seg) => `[${formatHms(seg.start)} - ${formatHms(seg.end)}] ${seg.text}`)
      .join('\n') + '\n'
  );
}

export function toMd(result: TranscriptionResult): string {
  const header = [
    `# Transcript: ${result.fileName}`,
    '',
    `- **Duration:** ${formatHms(result.durationSec)}`,
    `- **Model:** \`${result.modelName}\``,
    `- **Runtime:** \`${result.backend.toUpperCase()}\``,
    `- **Processing time:** ${result.elapsedSec.toFixed(1)} s`,
    '',
    '## Text',
    '',
  ];

  const body = result.segments.map(
    (seg) => `- **[${formatHms(seg.start)} - ${formatHms(seg.end)}]** ${seg.text}`,
  );
  return [...header, ...body].join('\n') + '\n';
}

export function toSrt(segments: TranscriptSegment[]): string {
  if (segments.length === 0) return '';
  return (
    segments
      .map(
        (seg, idx) =>
          `${idx + 1}\n${formatSrtTime(seg.start)} --> ${formatSrtTime(seg.end)}\n${seg.text}`,
      )
      .join('\n\n') + '\n'
  );
}

export function toVtt(segments: TranscriptSegment[]): string {
  if (segments.length === 0) return 'WEBVTT\n';
  const blocks = segments.map(
    (seg) => `${formatVttTime(seg.start)} --> ${formatVttTime(seg.end)}\n${seg.text}`,
  );
  return `WEBVTT\n\n${blocks.join('\n\n')}\n`;
}

export function toJson(result: TranscriptionResult): string {
  const payload = {
    filename: result.fileName,
    duration_sec: Number(result.durationSec.toFixed(3)),
    model_id: result.modelId,
    model_name: result.modelName,
    backend: result.backend,
    elapsed_sec: Number(result.elapsedSec.toFixed(3)),
    cancelled: result.cancelled,
    full_text: toTxt(result.segments).trim(),
    segments: result.segments.map((seg) => ({
      index: seg.index,
      start: Number(seg.start.toFixed(3)),
      end: Number(seg.end.toFixed(3)),
      text: seg.text,
    })),
  };
  return JSON.stringify(payload, null, 2) + '\n';
}

const FORMAT_META: Record<
  ExportFormat,
  { ext: string; mime: string; render: (r: TranscriptionResult) => string }
> = {
  txt: {
    ext: '.txt',
    mime: 'text/plain;charset=utf-8',
    render: (r) => toTxt(r.segments),
  },
  'txt-ts': {
    ext: '.timestamps.txt',
    mime: 'text/plain;charset=utf-8',
    render: (r) => toTxtTs(r.segments),
  },
  md: {
    ext: '.md',
    mime: 'text/markdown;charset=utf-8',
    render: toMd,
  },
  srt: {
    ext: '.srt',
    mime: 'application/x-subrip;charset=utf-8',
    render: (r) => toSrt(r.segments),
  },
  vtt: {
    ext: '.vtt',
    mime: 'text/vtt;charset=utf-8',
    render: (r) => toVtt(r.segments),
  },
  json: {
    ext: '.json',
    mime: 'application/json;charset=utf-8',
    render: toJson,
  },
};

export function renderExport(result: TranscriptionResult, format: ExportFormat): {
  content: string;
  filename: string;
  mime: string;
} {
  const meta = FORMAT_META[format];
  const stem = result.fileName.replace(/\.[^.]+$/, '') || 'transcript';
  const suffix = result.cancelled ? '.partial' : '';
  return {
    content: meta.render(result),
    filename: `${stem}${suffix}${meta.ext}`,
    mime: meta.mime,
  };
}

export function downloadExport(result: TranscriptionResult, format: ExportFormat): void {
  const { content, filename, mime } = renderExport(result, format);
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
