/**
 * The argument lists of `ffmpeg` and `ffprobe`, as pure functions with no process.
 *
 * A file of the caller is a local path. It cannot start with `-`, so it cannot become an option.
 * It cannot have a URL scheme, for example `http:`, `pipe:` or `concat:`, so a run does not use
 * the network or a second protocol.
 */

import * as z from "zod";

/** A URL scheme of two characters or more, so the drive letter of Windows is not one */
const SCHEME = /^[A-Za-z][A-Za-z0-9+.-]+:/;

/** A local file: a path or an image pattern, for example `frames/f%04d.png` */
export const FileSchema: z.ZodString = z
  .string()
  .min(1)
  .max(4_096)
  .refine((value) => !value.startsWith("-") && !SCHEME.test(value) && !value.includes("\0"), "a file is a local path with no first - and no URL scheme");

/** A short name of a format or a codec, for example `gif`, `libx264` or `copy` */
export const NameSchema: z.ZodString = z.string().max(64).regex(/^[A-Za-z0-9_][A-Za-z0-9_,.-]*$/, "a format or codec name has no space and no first -");

/** One input of a conversion */
export interface ConvertInput {
  /** The file, or the image pattern */
  file: string;
  /** The format, when the name of the file does not give it (`-f`) */
  format?: string | undefined;
  /** The frames for each second of an image sequence (`-framerate`) */
  framerate?: number | undefined;
  /** The start in the input, in seconds (`-ss`) */
  startSeconds?: number | undefined;
  /** The part of the input to read, in seconds (`-t`) */
  durationSeconds?: number | undefined;
}

/** One conversion */
export interface Conversion {
  inputs: readonly ConvertInput[];
  output: string;
  /** True to replace an output file that exists (`-y`). Else ffmpeg keeps it and fails. */
  overwrite: boolean;
  /** The graph of one video filter chain (`-vf`) */
  videoFilter?: string | undefined;
  /** A filter graph with more inputs or outputs (`-filter_complex`) */
  filterComplex?: string | undefined;
  /** The streams of the output (`-map`) */
  maps?: readonly string[] | undefined;
  videoCodec?: string | undefined;
  audioCodec?: string | undefined;
  /** The count of video frames of the output (`-frames:v`) */
  frames?: number | undefined;
  /** The repeats of a GIF or WebP: 0 is without end (`-loop`) */
  loop?: number | undefined;
}

/** This function gives an option and its value, or nothing for no value. */
function option(flag: string, value: string | number | undefined): string[] {
  return value === undefined ? [] : [flag, String(value)];
}

/** This function gives the argument list of a conversion. Each value is one argument after its option. */
export function convertArgs(conversion: Conversion): string[] {
  return [
    "-hide_banner",
    "-nostdin",
    "-loglevel",
    "error",
    conversion.overwrite ? "-y" : "-n",
    ...conversion.inputs.flatMap((input) => [
      ...option("-f", input.format),
      ...option("-framerate", input.framerate),
      ...option("-ss", input.startSeconds),
      ...option("-t", input.durationSeconds),
      "-i",
      input.file,
    ]),
    ...option("-vf", conversion.videoFilter),
    ...option("-filter_complex", conversion.filterComplex),
    ...(conversion.maps ?? []).flatMap((map) => ["-map", map]),
    ...option("-c:v", conversion.videoCodec),
    ...option("-c:a", conversion.audioCodec),
    ...option("-frames:v", conversion.frames),
    ...option("-loop", conversion.loop),
    conversion.output,
  ];
}

/** This function gives the argument list of a probe. `countFrames` decodes the file to count its frames. */
export function probeArgs(file: string, countFrames: boolean): string[] {
  return ["-v", "error", ...(countFrames ? ["-count_frames"] : []), "-print_format", "json", "-show_format", "-show_streams", "-i", file];
}
