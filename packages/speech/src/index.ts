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
export * from "./say-types.js";
export { createSpeechVoice, DEFAULT_SAY_TIMEOUT_MS, type SayRun, type SpeechVoice, type VoiceHostOptions } from "./say.js";
export { SAY_DELAY, SAY_ENGINE } from "./say-telemetry.js";
export { findVoiceEngine, VoiceMissingError, VOICE_FOLDER_ENV, SHERPA_VOICE_FOLDER_ENV, type FindVoiceEngineOptions, type VoiceEngineFiles, type VoiceEngineName } from "./voices.js";
export * from "./live-types.js";
export { createLiveSpeech, type LiveSpeech, type LiveSpeechOptions } from "./live.js";
export { LIVE_DELAY, LIVE_FAILED, LIVE_OUTCOME } from "./live-telemetry.js";
export { speechTranscribe, DEFAULT_MODEL } from "./procedures/speech/transcribe.js";
