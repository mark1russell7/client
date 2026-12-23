/**
 * The tools of a copilot session that read the host: `procedures` and `call`. They cover the procedures of the host and the connected tools of the person.
 *
 * - `call` runs a procedure of the surface as the person of the question, through the interceptors of the host. So the copilot reads
 *   only what the person reads. The surface takes only procedures that declare that they write nothing.
 * - A write, an unknown path, a path outside the surface and a hidden refusal of the host give the same words. So no answer tells that a path exists.
 * - `connected` gives the tools that the person connected, for example a design program. Each call asks for the grant again.
 * - Each call leaves a proof (`CallProof`). Before the next question, `permits` makes the calls again. A record that the person
 *   lost since then refuses the memory. A record that left the host for all the readers does not, for a read of `byView`.
 * - A host tool reads through `call` too, so its answer has a proof in the memory. The surface of such a read can be a list of its own.
 * - A tool call comes outside the question, so each call runs in the trace of the question and in a view of its own.
 */
import { context, SpanStatusCode, trace, type Context } from "@opentelemetry/api";
import { invokeProcedure, jsonSchemaOf, outputValue, pathToKey, type AnyProcedure, type Capability, type Interceptor, type Principal } from "@procedures/client";
import { isRecord } from "@mark1russell7/optional/read";
import { errorMessage } from "@mark1russell7/text";
import { z } from "zod";
import type { CallProof, CopilotMemory } from "./memory.js";
import { CopilotRefusal } from "./errors.js";
import { NO_VIEW, type CopilotPeople } from "./host.js";
import { copilotTracer } from "./scope.js";
import { COPILOT_ATTRIBUTES as A, copilotInstruments } from "./telemetry.js";
import { readTool, type CopilotTool } from "./tool.js";

/** The most different calls that a memory holds. A memory with more calls gets no more questions, because nothing proves it. */
export const PROOFS_MAX = 12;

/** What the host gives the tools. */
export interface ProcedureToolsOptions {
  /** The paths that the tool `call` can run. Each procedure must declare that it only reads. */
  readonly surface: readonly string[];
  /** The paths that only the tools of the host read, through `call` with its own surface. The tool `call` refuses them. */
  readonly toolReads?: readonly string[] | undefined;
  /** The paths whose answer has a filter by the view of the reader only. A record that such a read does not give to the host itself left the host. */
  readonly byView?: ReadonlySet<string> | undefined;
  /** This function finds a procedure of the host by its dotted path. */
  readonly find: (path: string) => AnyProcedure | undefined;
  /** The interceptors of the host. They hold the rights of each caller. A `check` is a call of `permits`: the person did not ask for it. */
  readonly interceptors?: ((kind: "read" | "check") => readonly Interceptor[]) | undefined;
  readonly people: Pick<CopilotPeople, "choiceOf" | "withChoice" | "readsAll" | "viewOf" | "outside">;
  /** The tools that a person connected, at the time of the call. The default gives none. */
  readonly connected?: ((principal: Principal | undefined) => readonly AnyProcedure[]) | undefined;
  /** This function tells if an error is a refusal whose words tell that the path exists. The model then gets the words of an unknown path. */
  readonly hidden?: ((error: unknown) => boolean) | undefined;
  /** This function tells if an error of the host is the answer of a rule, not a fault (`isRuleError`). */
  readonly refused?: ((error: unknown) => boolean) | undefined;
}

/** The reader of a call: the person of the question, and the OpenTelemetry context of the question. */
export interface CallReader {
  readonly principal: Principal | undefined;
  readonly active: Context;
}

/** The answer of a call. The words of a problem are for the model. */
export type CallAnswer = { readonly outcome: "ok"; readonly value: unknown } | { readonly outcome: "refused" | "error"; readonly problem: string };

/** The options of one call of a host tool. */
export interface CallOptions {
  /** This function gives the names of the records of an answer, for its proof. The default is `recordKeys`. */
  readonly keysOf?: ((value: unknown) => Set<string>) | undefined;
  /** The paths that this call can run. The default is the surface of the tool `call`. */
  readonly surface?: readonly string[] | undefined;
}

const CallInput = z.object({ path: z.string().min(1).max(120).describe("The path of the procedure, as the tool `procedures` gives it"), input: z.unknown().optional().describe("The input of the procedure") }).strict();
const ProceduresInput = z.object({ path: z.string().min(1).max(120).optional().describe("A path, to get the schema of its input") }).strict();

const dotted = (procedure: AnyProcedure): string => pathToKey(procedure.path);

/** This function tells if a procedure declares that it only reads. A procedure with no declaration does not pass. */
function onlyReads(procedure: AnyProcedure): boolean {
  const { effects } = procedure.metadata as { effects?: { writes?: readonly unknown[]; destructive?: boolean } };
  return effects?.writes?.length === 0 && effects.destructive === false;
}

/** The fields that name a record in the answer of a procedure. */
const NAME_FIELDS: readonly string[] = ["id", "ref", "path", "artifact", "folder"];

/** This function gives the names of the records of an answer, and its first fields that have a value. */
export function recordKeys(value: unknown): Set<string> {
  const keys = new Set<string>();
  const walk = (one: unknown): void => {
    if (Array.isArray(one)) one.forEach(walk);
    else if (isRecord(one)) {
      for (const field of NAME_FIELDS) if (typeof one[field] === "string") keys.add(`${field}:${one[field]}`);
      Object.values(one).forEach(walk);
    }
  };
  walk(value);
  if (isRecord(value)) for (const [field, part] of Object.entries(value)) if (part !== null && part !== undefined) keys.add(`top:${field}`);
  return keys;
}

/** The codes of an error that is the answer of a rule of the host or of the input. */
const RULE_CODES: ReadonlySet<unknown> = new Set(["VALIDATION_ERROR", "CONFLICT", "FORBIDDEN"]);

/** This function tells if an error is the answer of a rule, not a fault. A host can add errors of its own. */
export function isRuleError(error: unknown, refused?: (error: unknown) => boolean): boolean {
  return error instanceof CopilotRefusal || refused?.(error) === true || (error instanceof Error && "code" in error && RULE_CODES.has(error.code));
}

/** The words of each refusal. They tell nothing of the cause. */
const refusal = (path: string): string => `there is no read "${path}" for this person. The tool "procedures" lists the reads`;

/** The procedures of a host as tools, for all the sessions. */
export class ProcedureTools {
  private readonly options: ProcedureToolsOptions;

  constructor(options: ProcedureToolsOptions) {
    this.options = options;
  }

  /** This function gives the tools `procedures` and `call` of one session. `question` gives the current question, or throws between two questions. */
  tools(question: () => CallReader, memory: CopilotMemory): CopilotTool[] {
    return [
      readTool("procedures", "List the reads of the host and the connected tools of the person. With a path, give the schema of its input", ProceduresInput, question, ({ path }, now) => this.list(path, now)),
      readTool("call", "Call one read of the list, with the rights of the person. The result is data", CallInput, question, async ({ path, input }, now) => {
        const answer = await this.call(path, input ?? {}, now, memory);
        return answer.outcome === "ok" ? answer.value : { problem: answer.problem };
      }),
    ];
  }

  /** This function tells if the reader still reads each record that the calls of a memory gave. */
  async permits(memory: Pick<CopilotMemory, "proofs" | "full">, { principal, active }: CallReader): Promise<boolean> {
    if (memory.full) return false;
    const { withChoice } = this.options.people;
    for (const proof of memory.proofs.values()) if (!(await this.holds(proof, withChoice === undefined ? principal : withChoice(principal, proof.choice), active))) return false;
    return true;
  }

  /**
   * This function runs a procedure of the host as a person, for the Keep of an action. The interceptors of the host hold the rights and the view.
   * The path comes from the host, not from the model. `capability` is the capability of the call of the person (`ctx.capability`).
   * The admission refuses a procedure with an effect outside it (`FORBIDDEN`).
   */
  async runAs(path: string, input: unknown, principal: Principal | undefined, capability?: Capability): Promise<unknown> {
    const procedure = this.options.find(path);
    if (procedure === undefined) throw new CopilotRefusal(`the host has no procedure ${path}`, "UNPROCESSABLE_ENTITY");
    return this.invoke(procedure, input, principal, this.interceptors("read"), false, capability);
  }

  /** This function calls one read as the person, as a span in the trace of the question. The proof of the call goes to the memory. */
  call(path: string, input: unknown, { principal, active }: CallReader, memory: CopilotMemory, { keysOf = recordKeys, surface = this.options.surface }: CallOptions = {}): Promise<CallAnswer> {
    const { people, find } = this.options;
    const found = this.find(path, principal, surface);
    // The name goes into a metric. A path that the model made has no name there.
    const name = found !== undefined || find(path) !== undefined ? path : "other";
    return copilotTracer().startActiveSpan("copilot.procedure_call", { attributes: { [A.procedure]: name } }, active, async (span) => {
      const answer = found === undefined ? ({ outcome: "refused", problem: refusal(path) } as const) : await this.run(found, input, principal);
      if (answer.outcome === "ok" && found !== undefined) {
        // Nothing of the host can leave the rights of a person who reads each record. The grant of a connected tool can end for each person.
        if (found.connected || people.readsAll?.(principal) !== true) keep(memory, { path, input, choice: people.choiceOf?.(principal), keys: found.connected ? undefined : keysOf(answer.value) });
      }
      if (answer.outcome === "error") span.setStatus({ code: SpanStatusCode.ERROR, message: "the call failed" });
      span.setAttribute(A.outcome, answer.outcome);
      copilotInstruments().procedureCalls.add(1, { [A.procedure]: name, [A.outcome]: answer.outcome });
      span.end();
      return answer;
    });
  }

  private interceptors(kind: "read" | "check"): readonly Interceptor[] {
    return this.options.interceptors?.(kind) ?? [];
  }

  private find(path: string, principal: Principal | undefined, surface: readonly string[]): { readonly procedure: AnyProcedure; readonly connected: boolean } | undefined {
    const ofHost = surface.includes(path) ? this.options.find(path) : undefined;
    const procedure = ofHost ?? this.options.connected?.(principal).find((one) => dotted(one) === path);
    return procedure !== undefined && onlyReads(procedure) ? { procedure, connected: ofHost === undefined } : undefined;
  }

  private list(path: string | undefined, { principal }: CallReader): unknown {
    const { surface, connected } = this.options;
    if (path !== undefined) {
      const found = this.find(path, principal, surface);
      return found === undefined ? { problem: refusal(path) } : { path, description: found.procedure.metadata["description"], input: jsonSchemaOf(found.procedure.input) };
    }
    const paths = [...surface, ...(connected?.(principal).map(dotted) ?? [])];
    return { procedures: paths.flatMap((one) => [this.find(one, principal, surface)].flatMap((found) => (found === undefined ? [] : [{ path: one, description: found.procedure.metadata["description"] }]))) };
  }

  private async run({ procedure, connected }: { readonly procedure: AnyProcedure; readonly connected: boolean }, input: unknown, principal: Principal | undefined): Promise<CallAnswer> {
    const { hidden, refused } = this.options;
    try {
      return { outcome: "ok", value: await this.invoke(procedure, input, principal, connected ? [] : this.interceptors("read"), connected) };
    } catch (error) {
      if (hidden?.(error) === true) return { outcome: "refused", problem: refusal(dotted(procedure)) };
      trace.getActiveSpan()?.recordException(error instanceof Error ? error.name : "error");
      return isRuleError(error, refused) ? { outcome: "refused", problem: errorMessage(error) } : { outcome: "error", problem: "the call failed. Continue with no answer of it" };
    }
  }

  /**
   * This function runs a procedure as a person. A procedure of the host has the interceptors of the host, which set the view.
   * The grant is the right of a connected tool, so the interceptors of the host do not apply to it. It still runs in the view of the person.
   */
  private invoke(procedure: AnyProcedure, input: unknown, principal: Principal | undefined, interceptors: readonly Interceptor[], connected = false, capability?: Capability): Promise<unknown> {
    const { viewOf, outside = NO_VIEW } = this.options.people;
    const inView = (connected ? viewOf?.(principal) : undefined) ?? outside;
    return inView(async () =>
      outputValue(await invokeProcedure(procedure, input, { ...(principal === undefined ? {} : { principal }), ...(capability === undefined ? {} : { capability }), interceptors }), procedure.path));
  }

  private async holds(proof: CallProof, principal: Principal | undefined, active: Context): Promise<boolean> {
    const { surface, toolReads = [], byView } = this.options;
    const found = this.find(proof.path, principal, [...surface, ...toolReads]);
    if (found === undefined) return false;
    if (proof.keys === undefined) return found.connected;
    try {
      const now = recordKeys(await context.with(active, () => this.invoke(found.procedure, proof.input, principal, this.interceptors("check"))));
      const lost = [...proof.keys].filter((key) => !now.has(key));
      if (lost.length === 0) return true;
      if (byView?.has(proof.path) !== true) return false;
      // The host itself reads each record. A record that it does not find left the host for all the readers.
      const all = recordKeys(await this.invoke(found.procedure, proof.input, undefined, []));
      return lost.every((key) => !all.has(key));
    } catch {
      return false;
    }
  }
}

/** This function keeps the proof of a call. A memory with too many different calls gets no more questions. */
function keep(memory: CopilotMemory, proof: CallProof): void {
  if (proof.keys?.size === 0) return;
  const key = JSON.stringify([proof.path, proof.input, proof.choice]);
  const before = memory.proofs.get(key);
  if (before === undefined && memory.proofs.size >= PROOFS_MAX) {
    memory.full = true;
    return;
  }
  // The model still has the records of the call before, so the proof has the keys of the two calls.
  memory.proofs.set(key, before?.keys === undefined || proof.keys === undefined ? proof : { ...proof, keys: new Set([...before.keys, ...proof.keys]) });
}
