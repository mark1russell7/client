/**
 * The voices Kokoro and Kitten, with the program `sherpa-onnx-offline-tts` of sherpa-onnx. The two models have open licenses
 * (Apache-2.0). The program is out of process, because its versions before 2.0.0 hold espeak-ng, and its license is the GPL.
 *
 * - One run of the program says one sentence and loads the model again. The first sound thus waits for one sentence only.
 * - The program reads its text only from an argument. The text is thus in the list of processes of the host during the run.
 */

import { dirname, join } from "node:path";
import type { ProgramSpec } from "@procedures/shell/cli";

/** The program `sherpa-onnx-offline-tts`. A release of sherpa-onnx has it in its folder `bin`. */
export const SHERPA_TTS: ProgramSpec = {
  name: "sherpa-onnx-offline-tts",
  env: ["SHERPA_TTS_EXE"],
  folderEnv: ["SHERPA_ONNX_DIR"],
  installed: () => [],
  install: "sherpa-onnx (a release of github.com/k2-fsa/sherpa-onnx)",
};

/** The voice models that the program runs for this package. */
export type SherpaModel = "kokoro" | "kitten";

/** The names of the model file in the folder of a voice, in the order of the search. */
export const SHERPA_MODEL_FILES: readonly string[] = ["model.onnx", "model.int8.onnx", "model.fp16.onnx", "model.fp32.onnx"];

/** The data of the pronunciation. Version 1 of the program reads the folder, and version 2 reads a lexicon. */
const ESPEAK_DATA = "espeak-ng-data";
const LEXICONS = ["lexicon.txt", "lexicon-us-en.txt"];

/** This function tells if the other files of a voice are next to its model file. */
export function hasSherpaFiles(model: string, exists: (path: string) => boolean): boolean {
  const near = (name: string): boolean => exists(join(dirname(model), name));
  return near("voices.bin") && near("tokens.txt") && [ESPEAK_DATA, ...LEXICONS].some(near);
}

/** The options of one run of `sherpa-onnx-offline-tts`. */
export interface SherpaRun {
  readonly model: SherpaModel;
  /** The absolute path of the model file. */
  readonly voice: string;
  /** The path of the WAV file. */
  readonly output: string;
  readonly text: string;
  /** The processor threads of the model. */
  readonly threads: number;
  readonly speakerId?: number | undefined;
  readonly speed?: number | undefined;
}

/** This function gives the argv of a run that says one sentence. */
export function sherpaArgs(run: SherpaRun, exists: (path: string) => boolean): string[] {
  const near = (name: string): string => join(dirname(run.voice), name);
  const flag = `--${run.model}`;
  const lexicon = LEXICONS.map(near).find((file) => exists(file));
  return [
    `${flag}-model=${run.voice}`,
    `${flag}-voices=${near("voices.bin")}`,
    `${flag}-tokens=${near("tokens.txt")}`,
    ...(exists(near(ESPEAK_DATA)) ? [`${flag}-data-dir=${near(ESPEAK_DATA)}`] : []),
    ...(lexicon === undefined ? [] : [`${flag}-lexicon=${lexicon}`]),
    ...(run.speed === undefined ? [] : [`${flag}-length-scale=${1 / run.speed}`]),
    ...(run.speakerId === undefined ? [] : [`--sid=${run.speakerId}`]),
    `--num-threads=${run.threads}`,
    `--output-filename=${run.output}`,
    // The program reads each argument with "--" at its start as a flag
    run.text.startsWith("-") ? ` ${run.text}` : run.text,
  ];
}
