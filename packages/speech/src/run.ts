/**
 * The run of `whisper-cli`. The program starts as argv through a nested `shell.run` call
 * (`defineCliTool` of `@procedures/shell`). No shell starts. The engine of the host applies its
 * rules to that call, and a cancel stops the program.
 */

import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import type { ProcedureContext } from "@procedures/client";
import {
  CliToolError,
  defineCliTool,
  ProgramMissingError,
  programNotFound,
  requireProgram,
  type CliTool,
  type FindProgramOptions,
} from "@procedures/shell/cli";
import { whisperArgs } from "./engine.js";
import { parseWhisperJson } from "./parse.js";
import { requireModel, WHISPER_CLI } from "./programs.js";
import type { Transcript } from "./transcript.js";

/** The default time limit of one run, in milliseconds. A long recording needs more. */
export const DEFAULT_TIMEOUT_MS = 600_000;

/** The settings of the host for the procedures of this package. The procedure input cannot change them. */
export interface SpeechHostOptions extends FindProgramOptions {
  /** The path of `whisper-cli`. Without it, the path comes from the search of `findProgram`. */
  readonly executable?: string | undefined;
  /** The folders of the model files of the host. */
  readonly modelFolders?: readonly string[] | undefined;
  /** The folder of the temporary folders (default: the temporary folder of the system). */
  readonly tempFolder?: string | undefined;
}

/** One transcription for the runner. */
export interface TranscribeRun {
  /** The absolute path of the audio file. */
  readonly file: string;
  /** The model: a name for the search (`model`) or an absolute path (`modelFile`). */
  readonly model: { readonly name: string } | { readonly file: string };
  readonly speaker?: string | undefined;
  readonly language?: string | undefined;
  readonly threads?: number | undefined;
  readonly prompt?: string | undefined;
  readonly timeout: number;
}

/** The result of one transcription. */
export interface TranscribeResult extends Transcript {
  /** The file name of the model, for example `ggml-base.en.bin`. */
  readonly model: string;
}

/** The engine of one host, ready to start. */
export interface SpeechRunner {
  /** This function transcribes one audio file. */
  transcribe(run: TranscribeRun, ctx: Pick<ProcedureContext, "client">): Promise<TranscribeResult>;
}

/** This function gives the runner of the engine with the settings of the host. */
export function createSpeechRunner(options: SpeechHostOptions = {}): SpeechRunner {
  const find: FindProgramOptions = { env: options.env, platform: options.platform, exists: options.exists };
  const program = (): string => requireProgram(WHISPER_CLI, { ...find, executable: options.executable });
  const tool: CliTool = defineCliTool({ name: WHISPER_CLI.name, resolve: program });
  return {
    async transcribe(run, ctx) {
      const model =
        "file" in run.model ? run.model.file : requireModel(run.model.name, { ...find, modelFolders: options.modelFolders, program: program() });
      const folder = await mkdtemp(join(options.tempFolder ?? tmpdir(), "speech-"));
      try {
        const output = join(folder, "transcript");
        const args = whisperArgs({ model, file: run.file, output, language: run.language, threads: run.threads, prompt: run.prompt });
        const result = await tool.call(args, { timeout: run.timeout }, ctx);
        if (programNotFound(result)) throw new ProgramMissingError(WHISPER_CLI, [tool.shellInput(args, { timeout: run.timeout }).command], result.stderr.trim());
        if (result.exitCode !== 0) {
          const text = result.stderr.trim() || result.stdout.trim();
          throw new CliToolError(`${WHISPER_CLI.name} failed (exit code ${result.exitCode}): ${text}`.trim(), result.exitCode, result.stderr);
        }
        // The engine can cut a word in the middle of a character. The utf8 read gives U+FFFD for such bytes.
        const json = await readFile(`${output}.json`, "utf8");
        return { ...parseWhisperJson(json, { speaker: run.speaker }), model: basename(model) };
      } finally {
        await rm(folder, { recursive: true, force: true });
      }
    },
  };
}
