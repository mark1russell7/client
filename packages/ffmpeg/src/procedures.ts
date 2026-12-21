/**
 * The procedures of `@procedures/ffmpeg`.
 *
 * | Procedure | Program |
 * | --- | --- |
 * | `ffmpeg.convert` | `ffmpeg`, with the argument list of `argv.ts` |
 * | `ffmpeg.probe` | `ffprobe -print_format json -show_format -show_streams` |
 * | `ffmpeg.version` | `ffmpeg -version` |
 *
 * Each run is a nested `shell.run` call with argv, the runner of `defineCliTool()`. So each run
 * has a span of kind CLIENT, for example `ffmpeg convert` or `ffprobe probe`, and a point of the
 * histogram `procedure.cli.duration`. A failure has a log record in the trace. No span, point or
 * record has a file, a filter or the output.
 */

import { createProcedure, type AnyProcedure, type ProcedureContext } from "@procedures/client";
import { CliToolError, defineCliTool, findProgram, programNotFound, requireProgram, type CliTool, type CliToolOutput, type FindProgramOptions } from "@procedures/shell/cli";
import * as z from "zod";
import { convertArgs, FileSchema, NameSchema, probeArgs } from "./argv.js";
import { parseProbe, parseVersionLine, type MediaInfo } from "./parse.js";
import { FFMPEG, FFPROBE } from "./programs.js";

/** The settings of the host. The procedure input cannot change them. */
export interface FfmpegProceduresOptions extends FindProgramOptions {
  /** The program `ffmpeg`. Without it, the search of `programs.ts` finds it at each call. */
  readonly ffmpeg?: string | undefined;
  /** The program `ffprobe`. Without it, the search of `programs.ts` finds it at each call. */
  readonly ffprobe?: string | undefined;
}

const timeout = z.number().int().positive().default(600_000).describe("The time limit, in milliseconds (default: 600000)");
const executable = z.never({ error: "ffmpeg takes its programs from the host: give ffmpeg and ffprobe to createFfmpegModule()" }).optional();
const seconds = z.number().min(0).max(1_000_000);
const filter = z.string().min(1).max(10_000);

const ConvertInputSchema = z.object({
  inputs: z
    .array(
      z.object({
        file: FileSchema.describe("The file, or the image pattern"),
        format: NameSchema.optional().describe("The format, when the name of the file does not give it"),
        framerate: z.number().positive().max(10_000).optional().describe("The frames for each second of an image sequence"),
        startSeconds: seconds.optional().describe("The start in the input, in seconds"),
        durationSeconds: seconds.optional().describe("The part of the input to read, in seconds"),
      })
    )
    .min(1)
    .max(64),
  output: FileSchema.describe("The output file"),
  overwrite: z.boolean().default(false).describe("True to replace an output file that exists (default: false)"),
  videoFilter: filter.optional().describe("One video filter chain (-vf)"),
  filterComplex: filter.optional().describe("A filter graph with more inputs or outputs (-filter_complex)"),
  maps: z.array(z.string().max(128).regex(/^[^-\s]\S*$/, "a map has no space and no first -")).max(64).optional().describe("The streams of the output (-map)"),
  videoCodec: NameSchema.optional().describe("The video codec, for example libx264"),
  audioCodec: NameSchema.optional().describe("The audio codec, for example aac"),
  frames: z.number().int().positive().optional().describe("The count of video frames of the output"),
  loop: z.number().int().min(-1).max(65_535).optional().describe("The repeats of a GIF or WebP: 0 is without end"),
  timeout,
  executable,
});

const ProbeInputSchema = z.object({
  file: FileSchema.describe("The file"),
  countFrames: z.boolean().default(false).describe("True to decode the file and count its frames (readFrames)"),
  timeout,
  executable,
});

const VersionInputSchema = z.object({ timeout, executable });

/** The output of `ffmpeg.convert` */
export interface ConvertOutput {
  output: string;
  /** The warnings and errors of a run that did not fail */
  messages: string;
}
const ConvertOutputSchema = z.object({ output: z.string(), messages: z.string() });

const optionalNumber = z.number().optional();
const ProbeOutputSchema = z.object({
  format: z.object({ formatName: z.string(), durationSeconds: optionalNumber, sizeBytes: optionalNumber, bitRate: optionalNumber }),
  streams: z.array(
    z.object({
      index: z.number(),
      type: z.string(),
      codec: z.string().optional(),
      width: optionalNumber,
      height: optionalNumber,
      frameRate: optionalNumber,
      frames: optionalNumber,
      readFrames: optionalNumber,
      durationSeconds: optionalNumber,
      sampleRate: optionalNumber,
      channels: optionalNumber,
    })
  ),
});

/** The output of `ffmpeg.version` */
export interface VersionOutput {
  /** False when the host does not have `ffmpeg` */
  found: boolean;
  version?: string;
}
const VersionOutputSchema = z.object({ found: z.boolean(), version: z.string().optional() });

/** This function throws for a run that failed. The message has the standard error of the program. */
function ended(name: string, result: CliToolOutput): CliToolOutput {
  if (result.exitCode === 0) return result;
  throw new CliToolError(`${name} failed (exit ${result.exitCode}): ${result.stderr.trim().slice(-2_000)}`, result.exitCode, result.stderr);
}

const FS_ROOT = { refuse: "ffmpeg reads the files that its filters and playlists name, and a root of the files cannot confine it" };
const COMMON_META = { output: "json", calls: ["shell.run"], fsRoot: FS_ROOT } as const;

/** This function gives the procedures of this package with the settings of the host. */
export function createFfmpegProcedures(options: FfmpegProceduresOptions = {}): AnyProcedure[] {
  const toolOf = (name: "ffmpeg" | "ffprobe", operation: "convert" | "probe" | "version"): CliTool =>
    defineCliTool({
      name,
      resolve: () => requireProgram(name === "ffmpeg" ? FFMPEG : FFPROBE, { ...options, executable: options[name] }),
      operation: () => operation,
    });
  const convertTool = toolOf("ffmpeg", "convert");
  const probeTool = toolOf("ffprobe", "probe");
  const versionTool = toolOf("ffmpeg", "version");

  const convert = createProcedure()
    .path(["ffmpeg", "convert"])
    .input(ConvertInputSchema)
    .output(ConvertOutputSchema)
    .meta({
      ...COMMON_META,
      args: [],
      description: "Convert media files with ffmpeg: typed inputs, filters, codecs and one output file",
      effects: { reads: ["fs"], writes: ["fs", "process"] },
    })
    .handler(async (input: z.infer<typeof ConvertInputSchema>, ctx: ProcedureContext): Promise<ConvertOutput> => {
      const result = ended("ffmpeg", await convertTool.call(convertArgs(input), { timeout: input.timeout }, ctx));
      return { output: input.output, messages: result.stderr.trim() };
    })
    .build();

  const probe = createProcedure()
    .path(["ffmpeg", "probe"])
    .input(ProbeInputSchema)
    .output(ProbeOutputSchema)
    .meta({
      ...COMMON_META,
      args: ["file"],
      description: "Give the container and the streams of a media file as data, from ffprobe",
      effects: { reads: ["fs"], writes: [], idempotent: true },
    })
    .handler(async (input: z.infer<typeof ProbeInputSchema>, ctx: ProcedureContext): Promise<MediaInfo> => {
      const result = ended("ffprobe", await probeTool.call(probeArgs(input.file, input.countFrames), { timeout: input.timeout }, ctx));
      return parseProbe(result.stdout);
    })
    .build();

  const version = createProcedure()
    .path(["ffmpeg", "version"])
    .input(VersionInputSchema)
    .output(VersionOutputSchema)
    .meta({
      ...COMMON_META,
      args: [],
      description: "Give the version of ffmpeg, or found false when the host does not have it",
      effects: { reads: ["process"], writes: [], idempotent: true },
    })
    .handler(async (input: z.infer<typeof VersionInputSchema>, ctx: ProcedureContext): Promise<VersionOutput> => {
      // A host with no program is an answer, not a failure: no run, and no error span
      if (findProgram(FFMPEG, { ...options, executable: options.ffmpeg }) === undefined) return { found: false };
      const result = await versionTool.call(["-version"], { timeout: input.timeout }, ctx);
      if (programNotFound(result)) return { found: false };
      const found = parseVersionLine(ended("ffmpeg", result).stdout);
      return found === undefined ? { found: true } : { found: true, version: found };
    })
    .build();

  return [convert, probe, version];
}

/** The procedures of this package with the default programs */
export const ffmpegProcedures: AnyProcedure[] = createFfmpegProcedures();
