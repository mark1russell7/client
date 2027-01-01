/**
 * The search for the voice engine and its voice files on the host. The engine is `piper`. It is out of process, because
 * its license is the GPL. The search does not download a program or a voice.
 */

import { existsSync } from "node:fs";
import { posix, win32 } from "node:path";
import { findProgram, HOMEBREW_FOLDERS, ProgramMissingError, requireProgram, type FindProgramOptions, type ProgramEnv, type ProgramSpec } from "@procedures/shell/cli";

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

/** The options of `findVoiceEngine`. They are the settings of the host for the voice. */
export interface FindVoiceEngineOptions extends FindProgramOptions {
  /** The path of `piper`. Without it, the path comes from the search of `findProgram`. */
  readonly executable?: string | undefined;
  /** The folders of the voice files of the host. */
  readonly voiceFolders?: readonly string[] | undefined;
}

/** A voice: a name for the search, or the absolute path of its file. */
export type VoiceChoice = { readonly name: string } | { readonly file: string };

/** The files that an answer aloud needs. */
export interface VoiceEngineFiles {
  /** The path of `piper`. */
  readonly program: string;
  /** The path of the voice, for example `en_US-lessac-medium.onnx`. Its configuration is next to it, in `<file>.json`. */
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

  constructor(voice: string, searched: readonly string[]) {
    super(
      `The voice is not on this host. The search examined ${searched.length} paths. A voice is two files: <name>.onnx and <name>.onnx.json. ` +
        `Put them in the folder of ${VOICE_FOLDER_ENV}.`,
    );
    this.voice = voice;
    this.searched = searched;
  }
}

/** This function gives the paths that the search examines for a voice, in order: the folder of `PIPER_VOICE_DIR`, then the `voiceFolders` of the host. */
export function voiceCandidates(voice: VoiceChoice, options: FindVoiceEngineOptions = {}): string[] {
  if ("file" in voice) return [voice.file];
  const env: ProgramEnv = options.env ?? process.env;
  const path = (options.platform ?? process.platform) === "win32" ? win32 : posix;
  const fromEnv = env[VOICE_FOLDER_ENV];
  const folders = [...(fromEnv !== undefined && fromEnv !== "" ? [fromEnv] : []), ...(options.voiceFolders ?? [])];
  return folders.map((folder) => path.join(folder, `${voice.name}.onnx`));
}

/**
 * This function finds the voice engine and a voice on the host. It starts no program. It throws a `ProgramMissingError` or
 * a `VoiceMissingError` when a file is not there.
 */
export function requireVoiceEngine(voice: VoiceChoice, options: FindVoiceEngineOptions = {}): VoiceEngineFiles {
  const exists = options.exists ?? existsSync;
  const program = requireProgram(PIPER, options);
  // The search gives the path of an option or a variable with no examination of the file
  if (!exists(program)) throw new ProgramMissingError(PIPER, [program]);
  const candidates = voiceCandidates(voice, options);
  const file = candidates.find((candidate) => exists(candidate) && exists(`${candidate}.json`));
  if (file === undefined) throw new VoiceMissingError("name" in voice ? voice.name : voice.file, candidates);
  return { program, voice: file };
}

/**
 * This function finds the voice engine and a voice, as `requireVoiceEngine` does. It gives `undefined` when a file is not
 * there. A host can thus tell that it has no voice of its own before a person asks for an answer aloud.
 */
export function findVoiceEngine(voice: string, options: FindVoiceEngineOptions = {}): VoiceEngineFiles | undefined {
  if (findProgram(PIPER, options) === undefined) return undefined;
  try {
    return requireVoiceEngine({ name: voice }, options);
  } catch (error) {
    if (error instanceof ProgramMissingError || error instanceof VoiceMissingError) return undefined;
    throw error;
  }
}
