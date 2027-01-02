/**
 * The passes of the compiler and their helpers, for a tool that reads or changes the IR.
 *
 * `checkProgram()` and `compileProgram()` of the root entry start the passes in their order. A tool
 * that needs one pass, or that walks the IR, imports it from `@procedures/compiler/passes`.
 */

export { manifestFacts, registryFacts, withDefinitions, coreProcedureOf, entryTakesRawInput } from "./facts.js";
export type { ProcedureFacts, RegistryLike, FactsOptions, Definition } from "./facts.js";
export { normalize, findDefinitions, MAX_CALL_DEPTH, MAX_PROGRAM_DEPTH, MAX_REF_DEPTH } from "./normalize.js";
export type { NormalizeOptions, NormalizeResult } from "./normalize.js";
export { resolveScopes, bindScopes } from "./scopes.js";
export { nameDiagnostics } from "./names.js";
export type { NameOptions } from "./names.js";
export { inferEffects, toEffects, NO_EFFECTS, UNKNOWN_EFFECTS } from "./effects.js";
export type { EffectSummary, EffectsAnalysis, MayEffects, MustEffectSets, BodyEffects } from "./effects.js";
export { apiOperationEffects } from "./api-effects.js";
export { checkCalls } from "./checks.js";
export type { CheckPassOptions } from "./checks.js";
export { checkShape, shapeOf } from "./schema.js";
export type { Shape, SchemaIssue } from "./schema.js";
export { foldProgram } from "./fold.js";
export type { FoldResult } from "./fold.js";
export { compileClosure } from "./codegen-closure.js";
export type { ClosureOptions } from "./codegen-closure.js";
export { emitText } from "./codegen-text.js";
export type { ProgramText, SourceMapLine, TextOptions } from "./codegen-text.js";
export { printIR } from "./print.js";
export { hasErrors, sortDiagnostics } from "./diagnostics.js";
export type { Diagnostic, DiagnosticCode, Severity } from "./diagnostics.js";
export { childPointer, childrenOf, isCallLike, isControl, walk } from "./ir.js";
export type * from "./ir.js";
