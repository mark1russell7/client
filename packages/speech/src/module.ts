/**
 * The procedures of @procedures/speech as data. An import of this file registers nothing. The
 * module of `@procedures/shell` is necessary for this module: each procedure starts its program
 * through `shell.run` or `shell.stream`.
 *
 * Scaffold a procedure with: mark procedure new <name> --path packages/speech
 */

import {
  createProcedure,
  defineModule,
  definePackage,
  type AnyProcedure,
  type Effects,
  type FsRootRules,
  type PackageDefinition,
  type ProcedureContext,
  type ProcedureModule,
} from "@procedures/client";
import shellModule from "@procedures/shell/module";
import { createLiveSpeech } from "./live.js";
import { speechLiveProcedures } from "./procedures/speech/live.js";
import { speechSayProcedure } from "./procedures/speech/say.js";
import { speechTranscribe } from "./procedures/speech/transcribe.js";
import { createSpeechRunner, type SpeechHostOptions } from "./run.js";
import { SpeechTranscribeInputSchema, SpeechTranscribeOutputSchema, type SpeechTranscribeInput, type SpeechTranscribeOutput } from "./types.js";

/** The rule of the procedures under a root of the files: the audio file and the model file are in the root. */
const FILES_IN_A_ROOT: FsRootRules = { paths: ["file", "modelFile"] };

/**
 * The effects of `speech.transcribe`. The engine reads the audio file and the model file, and
 * writes its JSON output to a new temporary folder. The procedure removes the folder.
 * `shell.run` reads and writes "process".
 */
const TRANSCRIBE_EFFECTS: Effects = { reads: ["fs", "process"], writes: ["fs", "process"] };

/**
 * This function gives the procedures of this package with the settings of the host. The settings
 * are the path of the engine, the folders of the models and the folder of the temporary folders.
 */
export function createSpeechProcedures(options: SpeechHostOptions = {}): AnyProcedure[] {
  const runner = createSpeechRunner(options);
  const transcribe: AnyProcedure = createProcedure()
    .path(["speech", "transcribe"])
    .input(SpeechTranscribeInputSchema)
    .output(SpeechTranscribeOutputSchema)
    .meta({
      description: "Give the transcript of an audio file with a local engine (whisper.cpp): each segment with its speaker, start, end, text and confidence",
      args: ["file"],
      shorts: { model: "m", language: "l", speaker: "s", timeout: "t" },
      output: "json",
      calls: ["shell.run"],
      effects: TRANSCRIBE_EFFECTS,
      fsRoot: FILES_IN_A_ROOT,
    })
    .handler(async (input: SpeechTranscribeInput, ctx: ProcedureContext): Promise<SpeechTranscribeOutput> => speechTranscribe(input, ctx, runner))
    .build();
  return [transcribe, speechSayProcedure(options.say), ...speechLiveProcedures(createLiveSpeech(runner, options))];
}

/** The procedures with the default settings: the search finds the engine and the model at each call. */
export const speechProcedures: AnyProcedure[] = createSpeechProcedures();

const speechPackage: PackageDefinition = definePackage("@procedures/speech", speechProcedures, [shellModule]);

export const speechModule: ProcedureModule = speechPackage.module;

export default speechModule;

/**
 * This function gives the module with the settings of the host. Without options, it gives
 * `speechModule`.
 *
 * ```ts
 * createRegistry(createSpeechModule({ modelFolders: ["/opt/whisper/models"] }));
 * ```
 */
export function createSpeechModule(options: SpeechHostOptions = {}): ProcedureModule {
  if (Object.values(options).every((value) => value === undefined)) return speechModule;
  return defineModule("@procedures/speech", createSpeechProcedures(options), [shellModule]);
}

/**
 * This function registers the procedures of @procedures/speech in a registry. The default is the
 * global registry.
 */
export const registerSpeechProcedures: PackageDefinition["register"] = speechPackage.register;
