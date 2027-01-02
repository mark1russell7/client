/**
 * The check before the run, as an interceptor of a host (roadmap R22).
 *
 * A host calls a data-driven procedure (`client.chain`, `client.map`, a procedure that
 * `procedure.define` made) with a program in its input. Without the check, the interpreter finds
 * a problem only when it arrives there: step 1 can write a file before step 3 meets a refusal.
 * The interceptor checks the whole program before the first step. When the check finds an error,
 * the host refuses the call, and no step starts.
 *
 * The check is conservative. It refuses a call that a branch can make, also a branch that does
 * not run. A `client.tryCatch` around a refused call does not help: the program does not start.
 *
 * A call of `procedure.define` gets the check of its body. The host refuses a body with an
 * error, and gives the effects of the body to `procedure.define`, which keeps them as
 * `inferredEffects`. Then the tool of a defined procedure has the right hints.
 *
 * @example
 * ```typescript
 * const server = new ProcedureServer({
 *   registry,
 *   expose,
 *   interceptors: [programCheckInterceptor({ registry, expose })],
 * });
 * ```
 */

import {
  INFERRED_EFFECTS_METADATA_KEY,
  InvocationError,
  effectsValue,
  isDataDriven,
  pathToKey,
  takesRawInput,
  type AnyProcedure,
  type Interceptor,
  type Invocation,
  type InvocationErrorCode,
  type ProcedurePath,
} from "@procedures/client/browser";
import { registryFactsReader, type RegistryLike } from "./facts.js";
import { checkProgram, type CheckResult } from "./program.js";
import type { Diagnostic } from "./diagnostics.js";

/** A registry that can tell when its procedures change. */
export interface ObservableRegistry extends RegistryLike {
  /** @deprecated The interceptor compares the procedures of the registry before each check, and adds no listener. */
  on?(event: "register" | "unregister", listener: (procedure: AnyProcedure) => void): void;
}

/** The options of `programCheckInterceptor()`. */
export interface ProgramCheckInterceptorOptions {
  /** The registry of the host. */
  readonly registry: ObservableRegistry;
  /** The expose rule of the host. The default exposes each procedure. */
  readonly expose?: ((path: ProcedurePath) => boolean) | undefined;
  /** The diagnostics that refuse a program. The default refuses each error. */
  readonly refuses?: ((diagnostic: Diagnostic) => boolean) | undefined;
  /** The limit of nested calls of the host (`maxDepth` of an invocation). The default is 64, as in the client. */
  readonly maxDepth?: number | undefined;
  /** This function gets each result of the check (for logs and tests). */
  readonly onCheck?: ((invocation: Invocation, result: CheckResult) => void) | undefined;
}

/** @deprecated Use `ProgramCheckInterceptorOptions`. A later MINOR version removes this name. */
export type ProgramCheckOptions = ProgramCheckInterceptorOptions;

/** The error code of the interpreter for the same problem, so a client sees one code. */
function codeOf(diagnostic: Diagnostic): InvocationErrorCode {
  switch (diagnostic.code) {
    case "not-exposed":
      return "NOT_EXPOSED";
    case "unknown-procedure":
      return "NOT_FOUND";
    case "no-handler":
      return "NO_HANDLER";
    case "capability-refused":
    case "effects-unknown":
      return "FORBIDDEN";
    default:
      return "VALIDATION_ERROR";
  }
}

/** The pointer of the input of a checked literal, which the caller did not write. */
const LITERAL_INPUT = "/input/$literal";

/** The result with the pointers of the program that the caller sent: without the literal around the input. */
function withoutLiteral(result: CheckResult): CheckResult {
  const diagnostics = result.diagnostics.map((diagnostic) =>
    diagnostic.pointer === LITERAL_INPUT || diagnostic.pointer.startsWith(`${LITERAL_INPUT}/`)
      ? { ...diagnostic, pointer: `/input${diagnostic.pointer.slice(LITERAL_INPUT.length)}` }
      : diagnostic,
  );
  return { ...result, diagnostics };
}

/**
 * The place of a problem for the caller. The check examines `{ $proc, input }`, and the caller
 * sent only the input, so a pointer into the input loses its `/input` part.
 */
function placeOf(pointer: string): string {
  if (pointer === "" || pointer === "/$proc") return "the call";
  if (pointer === "/input") return "the input";
  if (pointer.startsWith("/input/")) return `${pointer.slice("/input".length)} of the input`;
  return pointer;
}

/** The text of a refusal: the first problem with its place, and the number of the others. */
function messageOf(refused: readonly Diagnostic[]): string {
  const first = refused[0]!;
  const where = placeOf(first.pointer);
  const more = refused.length > 1 ? ` The check found ${refused.length - 1} more problem${refused.length > 2 ? "s" : ""}.` : "";
  return `The check before the run refused the program, and no step started. ${first.code} at ${where}: ${first.message}${more}`;
}

/**
 * This function gives an interceptor that checks the program of each call of the host to a
 * data-driven procedure, before the procedure starts. A nested call is a part of a program that
 * the check examined already, so the interceptor does not check it again.
 */
export function programCheckInterceptor(options: ProgramCheckInterceptorOptions): Interceptor {
  const refuses = options.refuses ?? ((diagnostic: Diagnostic) => diagnostic.severity === "error");
  const { expose, maxDepth } = options;
  const factsOf = registryFactsReader(options.registry, { expose });

  return async (invocation, next) => {
    if (pathToKey(invocation.path) === "procedure.define") {
      const aggregation = (invocation.input as { aggregation?: unknown } | null | undefined)?.aggregation;
      if (aggregation === undefined) return next();
      const body = checkProgram(aggregation, { facts: factsOf(), mode: "body", maxDepth });
      options.onCheck?.(invocation, body);
      // A nested definition is a part of a program that the check examined already
      const refused = invocation.depth === 0 ? body.diagnostics.filter(refuses) : [];
      if (refused.length > 0) {
        const placed = refused.map((diagnostic) => ({ ...diagnostic, pointer: `/input/aggregation${diagnostic.pointer}` }));
        throw new InvocationError(codeOf(placed[0]!), messageOf(placed), invocation.path, placed[0]!.reason);
      }
      const effects = effectsValue(body.effects);
      return effects ? next({ metadata: { ...invocation.metadata, [INFERRED_EFFECTS_METADATA_KEY]: effects } }) : next();
    }
    if (invocation.depth !== 0 || !isDataDriven(invocation.procedure)) return next();
    // The input of a procedure that takes no raw input is data: a `$ref` in it is not a part of a program
    const data = invocation.input !== undefined && !takesRawInput(invocation.procedure);
    const checked = checkProgram(
      { $proc: invocation.path, input: data ? { $literal: invocation.input } : invocation.input },
      { facts: factsOf(), capability: invocation.capability, maxDepth },
    );
    const result = data ? withoutLiteral(checked) : checked;
    options.onCheck?.(invocation, result);
    const refused = result.diagnostics.filter(refuses);
    if (refused.length > 0) {
      const first = refused[0]!;
      throw new InvocationError(codeOf(first), messageOf(refused), invocation.path, first.reason);
    }
    return next();
  };
}
