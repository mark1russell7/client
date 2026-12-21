/** The pure parsers of the output of `ffprobe` and of `ffmpeg -version`, with no process. */

import { fieldOf, isRecord, textOf } from "@mark1russell7/optional/read";

/** The container of a file */
export interface MediaFormat {
  /** The names of the format, for example `gif` or `mov,mp4,m4a,3gp,3g2,mj2` */
  formatName: string;
  durationSeconds?: number;
  sizeBytes?: number;
  bitRate?: number;
}

/** One stream of a file */
export interface MediaStream {
  index: number;
  /** `video`, `audio`, `subtitle`, `data` or `attachment` */
  type: string;
  codec?: string;
  width?: number;
  height?: number;
  /** The frames for each second, from the rate of the stream */
  frameRate?: number;
  /** The count of frames that the container states */
  frames?: number;
  /** The count of frames that a probe with `countFrames` read */
  readFrames?: number;
  durationSeconds?: number;
  sampleRate?: number;
  channels?: number;
}

/** The result of a probe */
export interface MediaInfo {
  format: MediaFormat;
  streams: MediaStream[];
}

/** The output of `ffprobe` is not the JSON of a probe. */
export class FfmpegOutputError extends Error {
  /** The code of the error, for a check without `instanceof` */
  readonly code = "FFMPEG_OUTPUT" as const;
  override readonly name: string = "FfmpegOutputError";
}

/** This function gives the number of a field. `ffprobe` writes many numbers as text, and `N/A` for none. */
function numberField(value: unknown, field: string): number | undefined {
  const raw = fieldOf(value, field);
  if (typeof raw !== "number" && (typeof raw !== "string" || raw.trim() === "")) return undefined;
  const number = Number(raw);
  return Number.isFinite(number) ? number : undefined;
}

/** This function gives the rate of a fraction, for example `30000/1001`. `0/0` is no rate. */
export function rateOf(text: string | undefined): number | undefined {
  const [, top, bottom] = /^(\d+)\/(\d+)$/.exec(text ?? "") ?? [];
  if (top === undefined || Number(top) === 0 || Number(bottom) === 0) return undefined;
  return Number(top) / Number(bottom);
}

/** This function makes an object with only the fields that have a value. */
function present<T extends object>(fields: { [K in keyof T]: T[K] | undefined }): T {
  return Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined)) as T;
}

function streamOf(value: unknown, at: number): MediaStream {
  const index = numberField(value, "index");
  const type = textOf(value, "codec_type");
  if (index === undefined || type === undefined) throw new FfmpegOutputError(`Stream ${at} of ffprobe has no index or no type`);
  return present<MediaStream>({
    index,
    type,
    codec: textOf(value, "codec_name"),
    width: numberField(value, "width"),
    height: numberField(value, "height"),
    frameRate: rateOf(textOf(value, "r_frame_rate")),
    frames: numberField(value, "nb_frames"),
    readFrames: numberField(value, "nb_read_frames"),
    durationSeconds: numberField(value, "duration"),
    sampleRate: numberField(value, "sample_rate"),
    channels: numberField(value, "channels"),
  });
}

/** This function reads the JSON of `ffprobe -show_format -show_streams`. It throws a `FfmpegOutputError` for another output. */
export function parseProbe(stdout: string): MediaInfo {
  let value: unknown;
  try {
    value = JSON.parse(stdout);
  } catch {
    throw new FfmpegOutputError("ffprobe gave no JSON");
  }
  const format = fieldOf(value, "format");
  const streams = fieldOf(value, "streams");
  const formatName = textOf(format, "format_name");
  if (!isRecord(format) || !Array.isArray(streams) || formatName === undefined) throw new FfmpegOutputError("The JSON of ffprobe has no format or no streams");
  return {
    format: present<MediaFormat>({ formatName, durationSeconds: numberField(format, "duration"), sizeBytes: numberField(format, "size"), bitRate: numberField(format, "bit_rate") }),
    streams: streams.map(streamOf),
  };
}

/** This function reads the version of the first line of `ffmpeg -version`, or `undefined`. */
export function parseVersionLine(stdout: string): string | undefined {
  return /^ff(?:mpeg|probe) version (\S+)/.exec(stdout)?.[1];
}
