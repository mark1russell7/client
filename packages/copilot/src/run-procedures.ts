/**
 * The procedures of the run of a copilot session: `copilot.run` and `copilot.runs`.
 *
 * - `copilot.run` gives the run of the current session of the caller. The host gives the key of the caller (`CopilotPeople`), so a person gets
 *   only the own run. The input has no person: no input names the run of another person.
 * - `copilot.runs` gives the list of the runs of all the people, and one run by its key. Only an owner of the host calls it (`isOwner`).
 *   A host with no such check has no owner, so it refuses each call.
 * - The Run view beside the panel reads `copilot.run` each second while it is open. A read with the `seq` of the last read gets no
 *   document when nothing changed, so a read is small.
 * - Each call is a span with its outcome, a count, a time and, for a refusal, a log record.
 */
import { SpanStatusCode } from "@opentelemetry/api";
import { createProcedure, zodAdapter, type AnyProcedure, type Principal, type ProcedureContext } from "@procedures/client";
import { errorMessage } from "@mark1russell7/text";
import { z } from "zod";
import { CopilotRefusal } from "./errors.js";
import type { CopilotPeople } from "./host.js";
import { COPILOT_RUN_ATTRIBUTES as A, copilotRunInstruments, copilotRunRecords, type CopilotRunCall, type CopilotRunOutcome } from "./run-telemetry.js";
import type { CopilotRunDocument, CopilotRunEntry, CopilotRuns } from "./run.js";
import { copilotTracer } from "./scope.js";

/** The input of `copilot.run`: the `seq` of the last read of the reader. */
export interface CopilotRunInput {
  readonly after?: number | undefined;
}

/** The answer of `copilot.run`. With `changed` false, the run did not change since `after`, and `run` is null. */
export interface CopilotRunResult {
  readonly seq: number;
  readonly changed: boolean;
  readonly run: CopilotRunDocument | null;
}

/** The input of `copilot.runs`: the key of a person, for the run of that person. */
export interface CopilotRunsInput {
  readonly person?: string | undefined;
}

/** The answer of `copilot.runs`: the list, and the run of the person of the input. */
export interface CopilotRunsResult {
  readonly runs: readonly CopilotRunEntry[];
  readonly run: CopilotRunDocument | null;
}

/** The words of a refusal of `copilot.runs`. */
export const RUNS_REFUSAL = "only the owner reads the copilot runs of other people";

/** What the two reads need of the people of the host. */
export type RunReaders = Pick<CopilotPeople, "keyOf" | "isOwner">;

/** This function runs one call in its span, and records its count, its time and its outcome. */
function traced<T>(call: CopilotRunCall, work: () => T, facts: (value: T) => Record<string, string | number | boolean> = () => ({})): T {
  const since = performance.now();
  return copilotTracer().startActiveSpan(call, { attributes: { [A.call]: call } }, (span) => {
    let outcome: CopilotRunOutcome = "error";
    try {
      const value = work();
      outcome = "ok";
      span.setAttributes(facts(value));
      return value;
    } catch (error) {
      outcome = error instanceof CopilotRefusal ? "refused" : "error";
      span.recordException(error instanceof Error ? error : String(error));
      if (outcome === "refused") copilotRunRecords.warn(`copilot: a read of a run was refused (${call})`, { [A.call]: call, [A.outcome]: outcome });
      else {
        span.setStatus({ code: SpanStatusCode.ERROR, message: errorMessage(error) });
        copilotRunRecords.error(`copilot: a read of a run failed (${call})`, error, { [A.call]: call });
      }
      throw error;
    } finally {
      span.setAttribute(A.outcome, outcome);
      // The records are in the active span of the call, so an exemplar has the trace of the call.
      copilotRunInstruments().calls.add(1, { [A.call]: call, [A.outcome]: outcome });
      copilotRunInstruments().duration.record((performance.now() - since) / 1000, { [A.call]: call });
      span.end();
    }
  });
}

/** This function gives the run of the caller (`copilot.run`). */
export function readOwnRun(runs: CopilotRuns, people: RunReaders, principal: Principal | undefined, input: CopilotRunInput): CopilotRunResult {
  return traced("copilot.run", () => {
    const run = runs.get(people.keyOf(principal));
    if (run === undefined) return { seq: 0, changed: input.after !== 0, run: null };
    if (input.after === run.seq) return { seq: run.seq, changed: false, run: null };
    return { seq: run.seq, changed: true, run: run.document() };
  }, (out) => ({ [A.changed]: out.changed, [A.nodes]: out.run?.nodes.length ?? 0 }));
}

/** This function gives the list of the runs, and the run of one person (`copilot.runs`). It refuses each caller that is not the owner. */
export function readAllRuns(runs: CopilotRuns, people: RunReaders, principal: Principal | undefined, input: CopilotRunsInput): CopilotRunsResult {
  return traced("copilot.runs", () => {
    if (people.isOwner?.(principal) !== true) throw new CopilotRefusal(RUNS_REFUSAL, "FORBIDDEN");
    const run = input.person === undefined ? undefined : runs.get(input.person);
    return { runs: runs.list(), run: run?.document() ?? null };
  }, (out) => ({ [A.nodes]: out.run?.nodes.length ?? 0 }));
}

const RunInput = z.object({ after: z.number().int().min(0).optional().describe("The seq of your last read. The answer has no document when nothing changed") }).strict();
const RunsInput = z.object({ person: z.string().min(1).max(400).optional().describe("The key of a person from the list, for the run of that person") }).strict();
const anything = <T>(): ReturnType<typeof zodAdapter<T>> => zodAdapter<T>(z.custom<T>(() => true));

/** This function gives the procedures `copilot.run` and `copilot.runs`. */
export function copilotRunProcedures(runs: CopilotRuns, people: RunReaders): AnyProcedure[] {
  const run = createProcedure()
    .path(["copilot", "run"])
    .input(zodAdapter<CopilotRunInput>(RunInput))
    .output(anything<CopilotRunResult>())
    .meta({
      description: "Read the run of your copilot session: each question as a step, with its tool calls, their results and the answer, as nodes and edges. Only you and the owner read it",
      output: "json", effects: { reads: [], writes: [], destructive: false },
    })
    .handler(async (input: CopilotRunInput, ctx: ProcedureContext) => readOwnRun(runs, people, ctx.principal, input))
    .build() as AnyProcedure;
  const all = createProcedure()
    .path(["copilot", "runs"])
    .input(zodAdapter<CopilotRunsInput>(RunsInput))
    .output(anything<CopilotRunsResult>())
    .meta({
      description: "For the owner: the list of the copilot runs of all the people, and the run of one person by its key",
      args: ["person"], output: "json", effects: { reads: [], writes: [], destructive: false },
    })
    .handler(async (input: CopilotRunsInput, ctx: ProcedureContext) => readAllRuns(runs, people, ctx.principal, input))
    .build() as AnyProcedure;
  return [run, all];
}
