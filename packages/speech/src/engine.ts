/**
 * The argv of `whisper-cli` of whisper.cpp. Each value goes as its own argument, never through a
 * shell.
 */

/** A language of whisper: `auto`, or a code of two or three letters, for example `en`. */
export const LANGUAGE_PATTERN: RegExp = /^(auto|[a-z]{2,3})$/;

/** The options of one run of `whisper-cli`. */
export interface WhisperRun {
  /** The absolute path of the model file. */
  readonly model: string;
  /** The absolute path of the audio file. A build without ffmpeg reads only WAV files at 16 kHz. */
  readonly file: string;
  /** The path of the output file without `.json`. */
  readonly output: string;
  /** The language of the speech (default: `auto`, the engine finds it). */
  readonly language?: string | undefined;
  /** The number of threads of the engine (default: the default of the engine). */
  readonly threads?: number | undefined;
  /** A text that gives the engine the words to expect, for example names. */
  readonly prompt?: string | undefined;
}

/**
 * This function gives the argv of a run that writes the full JSON output (`-ojf`) to
 * `<output>.json` and prints no text (`-np`).
 */
export function whisperArgs(run: WhisperRun): string[] {
  return [
    "-m",
    run.model,
    "-f",
    run.file,
    "-l",
    run.language ?? "auto",
    "-oj",
    "-ojf",
    "-of",
    run.output,
    "-np",
    ...(run.threads === undefined ? [] : ["-t", String(run.threads)]),
    ...(run.prompt === undefined ? [] : ["--prompt", run.prompt]),
  ];
}
