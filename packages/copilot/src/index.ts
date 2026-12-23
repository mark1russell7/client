/**
 * A copilot for an app. Each person has one AI session that reads the records of the host with the rights of the person.
 * It streams its answers, and it proposes changes that the person keeps or drops.
 *
 * - `Copilot` is the engine, and `copilotProcedures` gives its procedures. `CopilotOptions` has all that a host gives.
 * - `ProcedureTools` lets the model read the procedures of the host. `readTool` and `proposalTool` make the tools of the host.
 * - The entry `./claude` runs the sessions with the Claude Code command line. The entry `./testing` has a scripted engine.
 */
export * from "./actions.js";
export * from "./broker.js";
export * from "./context.js";
export * from "./copilot.js";
export * from "./drafts.js";
export * from "./errors.js";
export { KIND_WORDS, kindOfType } from "./file-limits.js";
export * from "./files.js";
export * from "./host.js";
export { HISTORY_LIMITS } from "./keeper.js";
export * from "./memory.js";
export * from "./prestart.js";
export * from "./procedure-tools.js";
export * from "./procedures.js";
export * from "./run.js";
export * from "./run-procedures.js";
export { COPILOT_RUN_ATTRIBUTES, COPILOT_RUN_METRICS } from "./run-telemetry.js";
export { COPILOT_EFFECT, COPILOT_SCOPE } from "./scope.js";
export * from "./session.js";
export * from "./session-store.js";
export { AI_SESSION_ATTRIBUTES, AI_SESSION_METRICS } from "./session-telemetry.js";
export { COPILOT_STAGE_NAMES, COPILOT_STAGES, type CopilotStage, type CopilotStageTimes } from "./stages.js";
export type { Leave, TalkAnswer, TalkEntry, TalkPlace, TalkTurn } from "./talk.js";
export { COPILOT_ATTRIBUTES, COPILOT_KEPT_EVENT, COPILOT_METRICS, COPILOT_SESSION_EVENT, type CopilotCall, type CopilotOutcome, type CopilotScopeKind, type CopilotStart, type CopilotStop } from "./telemetry.js";
export * from "./tool.js";
export * from "./turn.js";
