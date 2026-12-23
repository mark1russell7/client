// The root registers nothing: import "<package>/register", or give the module to createRegistry()
export * from "./module.js";
export * from "./types.js";
export * from "./parse.js";
export { whisperArgs, LANGUAGE_PATTERN, type WhisperRun } from "./engine.js";
export {
  WHISPER_CLI,
  MODEL_FOLDER_ENV,
  MODEL_NAME_PATTERN,
  SpeechModelMissingError,
  modelFileName,
  modelCandidates,
  findModel,
  requireModel,
  findSpeechEngine,
  type FindModelOptions,
  type FindSpeechEngineOptions,
  type SpeechEngineFiles,
} from "./programs.js";
export { createSpeechRunner, DEFAULT_TIMEOUT_MS, type SpeechHostOptions, type SpeechRunner, type TranscribeRun, type TranscribeResult } from "./run.js";
export { speechTranscribe, DEFAULT_MODEL } from "./procedures/speech/transcribe.js";
