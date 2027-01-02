/**
 * The search for the voice engine and its voice files on the host. The engine is `piper`, or `sherpa-onnx-offline-tts` for
 * the voices Kokoro and Kitten (`sherpa.ts`). Each engine is out of process, because the license of `piper` is the GPL. The
 * search does not download a program or a voice.
 */

import { existsSync } from "node:fs";
import { posix, win32 } from "node:path";
import { findProgram, HOMEBREW_FOLDERS, ProgramMissingError, requireProgram, type FindProgramOptions, type ProgramEnv, type ProgramSpec } from "@procedures/shell/cli";
import { hasSherpaFiles, SHERPA_MODEL_FILES, SHERPA_TTS, type SherpaModel } from "./sherpa.js";

/** The voice engines. `piper` is the default. */
export type VoiceEngineName = "piper" | SherpaModel;

/**
 * The program `piper` of Piper. `pip install piper-tts` installs it. A different program of Linux, for the settings of a
 * mouse, has the same name. Set `PIPER_EXE` on such a host.
 */
export const PIPER: ProgramSpec = {
  name: "piper",
  env: ["PIPER_EXE"],
  folderEnv: ["PIPER_DIR"],
  installed: (platform) => (platform === "darwin" ? HOMEBREW_FOLDERS.map((folder) => posix.join(folder, "piper")) : []),
  install: "Piper (pip install piper-tts)",
};

/** The environment variable that gives the folder of the voice files. */
export const VOICE_FOLDER_ENV = "PIPER_VOICE_DIR";

/** The environment variable that gives the folder of the voices of Kokoro and Kitten. Each voice is a folder in it. */
export const SHERPA_VOICE_FOLDER_ENV = "SHERPA_VOICE_DIR";

/** The program, the folder variable and the words of one engine. */
interface EngineFacts {
  readonly program: ProgramSpec;
  readonly folderEnv: string;
  /** The names of the voice file of a voice, from the folder of the voices. */
  readonly files: (voice: string) => readonly string[];
  /** This function tells if the other files of a voice are there. */
  readonly whole: (file: string, exists: (path: string) => boolean) => boolean;
  /** The files of a voice, for an error. */
  readonly needs: string;
}

const PIPER_FACTS: EngineFacts = {
  program: PIPER,
  folderEnv: VOICE_FOLDER_ENV,
  files: (voice) => [`${voice}.onnx`],
  whole: (file, exists) => exists(`${file}.json`),
  needs: "A voice is two files: <name>.onnx and <name>.onnx.json.",
};

const SHERPA_FACTS: EngineFacts = {
  program: SHERPA_TTS,
  folderEnv: SHERPA_VOICE_FOLDER_ENV,
  files: (voice) => SHERPA_MODEL_FILES.map((file) => `${voice}/${file}`),
  whole: hasSherpaFiles,
  needs: "A voice is a folder with model.onnx, voices.bin, tokens.txt, and espeak-ng-data or lexicon.txt.",
};

/** This function gives the facts of an engine. */
const factsOf = (engine: VoiceEngineName | undefined): EngineFacts => (engine === undefined || engine === "piper" ? PIPER_FACTS : SHERPA_FACTS);

/** The options of `findVoiceEngine`. They are the settings of the host for the voice. */
export interface FindVoiceEngineOptions extends FindProgramOptions {
  /** The engine of the host. `kokoro` and `kitten` use the program `sherpa-onnx-offline-tts`. @default "piper" */
  readonly engine?: VoiceEngineName | undefined;
  /** The path of the program. Without it, the path comes from the search of `findProgram`. */
  readonly executable?: string | undefined;
  /** The folders of the voice files of the host. */
  readonly voiceFolders?: readonly string[] | undefined;
}

/** A voice: a name for the search, or the absolute path of its file. */
export type VoiceChoice = { readonly name: string } | { readonly file: string };

/** The files that an answer aloud needs. */
export interface VoiceEngineFiles {
  /** The path of the program. */
  readonly program: string;
  /** The path of the voice, for example `en_US-joe-medium.onnx`. The other files of the voice are next to it. */
  readonly voice: string;
}

/** The error of a voice that is not on the host. A span records the message, so the name of the voice is only in `voice`. */
export class VoiceMissingError extends Error {
  /** The code of the error, for a check without `instanceof`. */
  readonly code = "SPEECH_VOICE_MISSING" as const;
  /** The name or the path of the voice. */
  readonly voice: string;
  /** The paths that the search examined, in order. */
  readonly searched: readonly string[];
  override readonly name: string = "VoiceMissingError";

  constructor(voice: string, searched: readonly string[], engine: VoiceEngineName = "piper") {
    const { needs, folderEnv } = factsOf(engine);
    super(`The voice is not on this host. The search examined ${searched.length} paths. ${needs} Put them in the folder of ${folderEnv}.`);
    this.voice = voice;
    this.searched = searched;
  }
}

/** This function gives the paths that the search examines for a voice, in order: the folder of the environment variable, then the `voiceFolders` of the host. */
export function voiceCandidates(voice: VoiceChoice, options: FindVoiceEngineOptions = {}): string[] {
  if ("file" in voice) return [voice.file];
  const env: ProgramEnv = options.env ?? process.env;
  const path = (options.platform ?? process.platform) === "win32" ? win32 : posix;
  const facts = factsOf(options.engine);
  const fromEnv = env[facts.folderEnv];
  const folders = [...(fromEnv !== undefined && fromEnv !== "" ? [fromEnv] : []), ...(options.voiceFolders ?? [])];
  return folders.flatMap((folder) => facts.files(voice.name).map((file) => path.join(folder, file)));
}

/**
 * This function finds the voice engine and a voice on the host. It starts no program. It throws a `ProgramMissingError` or
 * a `VoiceMissingError` when a file is not there.
 */
export function requireVoiceEngine(voice: VoiceChoice, options: FindVoiceEngineOptions = {}): VoiceEngineFiles {
  const exists = options.exists ?? existsSync;
  const facts = factsOf(options.engine);
  const program = requireProgram(facts.program, options);
  // The search gives the path of an option or a variable with no examination of the file
  if (!exists(program)) throw new ProgramMissingError(facts.program, [program]);
  const candidates = voiceCandidates(voice, options);
  const file = candidates.find((candidate) => exists(candidate) && facts.whole(candidate, exists));
  if (file === undefined) throw new VoiceMissingError("name" in voice ? voice.name : voice.file, candidates, options.engine);
  return { program, voice: file };
}

/**
 * This function finds the voice engine and a voice, as `requireVoiceEngine` does. It gives `undefined` when a file is not
 * there. A host can thus tell that it has no voice of its own before a person asks for an answer aloud.
 */
export function findVoiceEngine(voice: string, options: FindVoiceEngineOptions = {}): VoiceEngineFiles | undefined {
  if (findProgram(factsOf(options.engine).program, options) === undefined) return undefined;
  try {
    return requireVoiceEngine({ name: voice }, options);
  } catch (error) {
    if (error instanceof ProgramMissingError || error instanceof VoiceMissingError) return undefined;
    throw error;
  }
}
