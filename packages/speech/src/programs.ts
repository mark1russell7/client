/**
 * The search for the speech engine and its model files on the host. The engine is `whisper-cli`
 * of whisper.cpp. The search of the program is `findProgram` of `@procedures/shell/cli`. The
 * search does not download a program or a model.
 */

import { existsSync } from "node:fs";
import { posix, win32 } from "node:path";
import { HOMEBREW_FOLDERS, programFilesFolders, type FindProgramOptions, type ProgramEnv, type ProgramSpec } from "@procedures/shell/cli";

/**
 * The program `whisper-cli` of whisper.cpp. Homebrew installs it as `whisper-cli`. The release
 * for Windows is a ZIP file with no installer, so the search also reads `WHISPER_CPP_DIR`.
 */
export const WHISPER_CLI: ProgramSpec = {
  name: "whisper-cli",
  env: ["WHISPER_CLI_EXE"],
  folderEnv: ["WHISPER_CPP_DIR"],
  installed: (platform, env) => {
    if (platform === "win32") {
      const local = env["LOCALAPPDATA"];
      return [
        ...programFilesFolders(env).map((folder) => win32.join(folder, "whisper.cpp", "whisper-cli.exe")),
        ...(local !== undefined ? [win32.join(local, "Programs", "whisper.cpp", "whisper-cli.exe")] : []),
      ];
    }
    return platform === "darwin" ? HOMEBREW_FOLDERS.map((folder) => posix.join(folder, "whisper-cli")) : [];
  },
  install: "whisper.cpp (brew install whisper-cpp, or a release of github.com/ggml-org/whisper.cpp)",
};

/** The environment variable that gives the folder of the model files. */
export const MODEL_FOLDER_ENV = "WHISPER_MODEL_DIR";

/** A model name: letters, digits, `.`, `_` and `-`, for example `base.en` or `large-v3-turbo-q5_0`. */
export const MODEL_NAME_PATTERN: RegExp = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

/** The options of the model search. */
export interface FindModelOptions extends Pick<FindProgramOptions, "env" | "platform" | "exists"> {
  /** The folders of the model files of the host, before the folders next to the program. */
  readonly modelFolders?: readonly string[] | undefined;
  /** The path of the program. The search also examines `models` next to it and one folder up. */
  readonly program?: string | undefined;
}

/** The error of a model that is not on the host. */
export class SpeechModelMissingError extends Error {
  /** The code of the error, for a check without `instanceof`. */
  readonly code = "SPEECH_MODEL_MISSING" as const;
  /** The name of the model, for example `base.en`. */
  readonly model: string;
  /** The paths that the search examined, in order. */
  readonly searched: readonly string[];
  override readonly name: string = "SpeechModelMissingError";

  constructor(model: string, searched: readonly string[]) {
    super(
      `The model ${model} is not on this host. The search examined ${searched.length} paths. ` +
        `Download it with models/download-ggml-model.sh ${model} of whisper.cpp, and put it in the folder of ${MODEL_FOLDER_ENV}.`,
    );
    this.model = model;
    this.searched = searched;
  }
}

/** This function gives the file name of a model: `ggml-<name>.bin`, or the name itself when it ends with `.bin`. */
export function modelFileName(model: string): string {
  return model.endsWith(".bin") ? model : `ggml-${model}.bin`;
}

/**
 * This function gives the paths that the search examines for a model, in order: the folder of
 * `WHISPER_MODEL_DIR`, the `modelFolders` of the host, then `models` next to the program and
 * one folder up from it.
 */
export function modelCandidates(model: string, options: FindModelOptions = {}): string[] {
  const env: ProgramEnv = options.env ?? process.env;
  const path = (options.platform ?? process.platform) === "win32" ? win32 : posix;
  const fromEnv = env[MODEL_FOLDER_ENV];
  const folders = [...(fromEnv !== undefined && fromEnv.length > 0 ? [fromEnv] : []), ...(options.modelFolders ?? [])];
  if (options.program !== undefined) {
    const programFolder = path.dirname(options.program);
    folders.push(path.join(programFolder, "models"), path.join(programFolder, "..", "models"));
  }
  const file = modelFileName(model);
  return folders.map((folder) => path.join(folder, file));
}

/** This function finds a model file. It throws a `SpeechModelMissingError` when it finds none. */
export function requireModel(model: string, options: FindModelOptions = {}): string {
  const candidates = modelCandidates(model, options);
  const exists = options.exists ?? existsSync;
  const found = candidates.find((candidate) => exists(candidate));
  if (found === undefined) throw new SpeechModelMissingError(model, candidates);
  return found;
}
