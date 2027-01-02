// The root registers nothing: import "<package>/register", or give the module to createRegistry()
export * from "./module.js";
export * from "./types.js";
export { checkProgram, compileProgram } from "./program.js";
export { programCheckInterceptor } from "./interceptor.js";
export { toMermaid, diagramProgram, mermaidText } from "./mermaid.js";
export type { MermaidOptions, DiagramResult } from "./mermaid.js";
export { explainProgram } from "./explain.js";
export type { CallExplanation, CallKind, ProgramExplanation } from "./explain.js";
export { toOpenRpc, OPENRPC_VERSION } from "./openrpc.js";
export type { OpenRpcDocument, OpenRpcMethod, OpenRpcContentDescriptor, OpenRpcOptions } from "./openrpc.js";
export { toTypeScriptSdk, schemaToType } from "./typescript-sdk.js";
export type { TypeScriptSdkOptions } from "./typescript-sdk.js";
export type { ProgramCheckOptions, ObservableRegistry } from "./interceptor.js";
export type { CheckOptions, CheckResult, CompileOptions, CompileResult, MustEffects } from "./program.js";
export { manifestFacts, registryFacts, withDefinitions, coreProcedureOf, entryTakesRawInput } from "./facts.js";
export type { ProcedureFacts, RegistryLike, FactsOptions, Definition } from "./facts.js";
export { normalize, findDefinitions, MAX_REF_DEPTH } from "./normalize.js";
export type { NormalizeOptions, NormalizeResult } from "./normalize.js";
export { resolveScopes, bindScopes } from "./scopes.js";
export { nameDiagnostics } from "./names.js";
export type { NameOptions } from "./names.js";
export { inferEffects, toEffects, NO_EFFECTS, UNKNOWN_EFFECTS } from "./effects.js";
export type { EffectSummary, EffectsAnalysis, MayEffects, MustEffects as MustEffectSets, BodyEffects } from "./effects.js";
export { apiOperationEffects } from "./api-effects.js";
export { checkCalls } from "./checks.js";
export { checkShape, examineShape, shapeOf } from "./schema.js";
export type { Shape, SchemaIssue, SchemaProblem, ShapeOptions, ShapeReport } from "./schema.js";
export { foldProgram } from "./fold.js";
export { compileClosure } from "./codegen-closure.js";
export { emitText } from "./codegen-text.js";
export type { ProgramText, SourceMapLine, TextOptions } from "./codegen-text.js";
export { printIR } from "./print.js";
export { hasErrors, sortDiagnostics } from "./diagnostics.js";
export type { Diagnostic, DiagnosticCode, Severity } from "./diagnostics.js";
export { childPointer, childrenOf, isCallLike, isControl, walk } from "./ir.js";
export type * from "./ir.js";
export type { CompiledProgram, ProgramContext, RuntimeFrame } from "./runtime.js";
export { exportsModule, exportInputSchema, exportOutputSchema } from "./exports/load.js";
export type { ExportsFunctions, ExportsFunctionsSource, ExportsModuleOptions } from "./exports/load.js";
export { fieldsWithoutText, proceduresWithoutText } from "./exports/field-text.js";
export { CODEC_KEYWORD, CONSTRUCT_KEYWORD, EXPORTS_MANIFEST_FORMAT, PROGRAM_KEYWORD, TYPED_ARRAY_KEYWORD } from "./exports/types.js";
export type {
  ExportsManifest,
  ExportProcedure,
  ExportExemption,
  ExportExemptionReason,
  ExportOthers,
  ExportsCodec,
  ExportsConstruct,
  ExportsJsonSchema,
  ExportsProgram,
} from "./exports/types.js";
