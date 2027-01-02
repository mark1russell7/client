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
export type {
  ProgramCheckInterceptorOptions,
  /** @deprecated Use `ProgramCheckInterceptorOptions`. A later MINOR version removes this name. */
  ProgramCheckOptions,
  ObservableRegistry,
} from "./interceptor.js";
export type { CheckOptions, CheckResult, CompileOptions, CompileResult, MustEffects } from "./program.js";
export {
  manifestFacts,
  registryFacts,
  /** @deprecated Import it from `@procedures/compiler/passes`. A later MINOR version removes it from this entry. */
  withDefinitions,
  /** @deprecated Import it from `@procedures/compiler/passes`. A later MINOR version removes it from this entry. */
  coreProcedureOf,
  /** @deprecated Import it from `@procedures/compiler/passes`. A later MINOR version removes it from this entry. */
  entryTakesRawInput,
} from "./facts.js";
export type { ProcedureFacts, RegistryLike, FactsOptions, Definition } from "./facts.js";
export {
  normalize,
  /** @deprecated Import it from `@procedures/compiler/passes`. A later MINOR version removes it from this entry. */
  findDefinitions,
  /** @deprecated Import it from `@procedures/compiler/passes`. A later MINOR version removes it from this entry. */
  MAX_REF_DEPTH,
} from "./normalize.js";
export type { NormalizeOptions, NormalizeResult } from "./normalize.js";
export {
  resolveScopes,
  /** @deprecated Import it from `@procedures/compiler/passes`. A later MINOR version removes it from this entry. */
  bindScopes,
} from "./scopes.js";
export {
  /** @deprecated Import it from `@procedures/compiler/passes`. A later MINOR version removes it from this entry. */
  nameDiagnostics,
} from "./names.js";
export type { NameOptions } from "./names.js";
export {
  inferEffects,
  /** @deprecated Import it from `@procedures/compiler/passes`. A later MINOR version removes it from this entry. */
  toEffects,
  /** @deprecated Import it from `@procedures/compiler/passes`. A later MINOR version removes it from this entry. */
  NO_EFFECTS,
  /** @deprecated Import it from `@procedures/compiler/passes`. A later MINOR version removes it from this entry. */
  UNKNOWN_EFFECTS,
} from "./effects.js";
export type { EffectSummary, EffectsAnalysis, MayEffects, MustEffectSets, BodyEffects } from "./effects.js";
export {
  /** @deprecated Import it from `@procedures/compiler/passes`. A later MINOR version removes it from this entry. */
  apiOperationEffects,
} from "./api-effects.js";
export { checkCalls } from "./checks.js";
export type { CheckPassOptions } from "./checks.js";
export {
  checkShape,
  /** @deprecated Import it from `@procedures/compiler/passes`. A later MINOR version removes it from this entry. */
  shapeOf,
} from "./schema.js";
export type { Shape, SchemaIssue } from "./schema.js";
export { foldProgram } from "./fold.js";
export type { FoldResult } from "./fold.js";
export { compileClosure } from "./codegen-closure.js";
export type { ClosureOptions } from "./codegen-closure.js";
export { emitText } from "./codegen-text.js";
export type { ProgramText, SourceMapLine, TextOptions } from "./codegen-text.js";
export { printIR } from "./print.js";
export {
  /** @deprecated Import it from `@procedures/compiler/passes`. A later MINOR version removes it from this entry. */
  hasErrors,
  /** @deprecated Import it from `@procedures/compiler/passes`. A later MINOR version removes it from this entry. */
  sortDiagnostics,
} from "./diagnostics.js";
export type { Diagnostic, DiagnosticCode, Severity } from "./diagnostics.js";
export {
  /** @deprecated Import it from `@procedures/compiler/passes`. A later MINOR version removes it from this entry. */
  childPointer,
  /** @deprecated Import it from `@procedures/compiler/passes`. A later MINOR version removes it from this entry. */
  childrenOf,
  /** @deprecated Import it from `@procedures/compiler/passes`. A later MINOR version removes it from this entry. */
  isCallLike,
  /** @deprecated Import it from `@procedures/compiler/passes`. A later MINOR version removes it from this entry. */
  isControl,
  /** @deprecated Import it from `@procedures/compiler/passes`. A later MINOR version removes it from this entry. */
  walk,
} from "./ir.js";
export type * from "./ir.js";
export type { CompiledProgram, ProgramContext, RuntimeFrame } from "./runtime.js";
export { exportsModule, exportInputSchema, exportOutputSchema } from "./exports/load.js";
export type { ExportsFunctions, ExportsFunctionsSource, ExportsModuleOptions } from "./exports/load.js";
export { fieldsWithoutText, proceduresWithoutText } from "./exports/field-text.js";
export { CODEC_KEYWORD, CONSTRUCT_KEYWORD, EXPORTS_MANIFEST_FORMAT, PROGRAM_KEYWORD, TYPED_ARRAY_KEYWORD } from "./exports/types.js";
export type {
  ExportsManifest,
  ExportProcedure as ExportsProcedure,
  /** @deprecated Use `ExportsProcedure`. A later MINOR version removes this name. */
  ExportProcedure,
  ExportExemption as ExportsExemption,
  /** @deprecated Use `ExportsExemption`. A later MINOR version removes this name. */
  ExportExemption,
  ExportExemptionReason as ExportsExemptionReason,
  /** @deprecated Use `ExportsExemptionReason`. A later MINOR version removes this name. */
  ExportExemptionReason,
  ExportOthers as ExportsOthers,
  /** @deprecated Use `ExportsOthers`. A later MINOR version removes this name. */
  ExportOthers,
  ExportsCodec,
  ExportsConstruct,
  ExportsJsonSchema,
  ExportsProgram,
} from "./exports/types.js";
