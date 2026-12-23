/**
 * The pre-start of the copilot: `copilot.prestart` starts the session of the caller before the first question.
 *
 * - The start of the process is a large part of the time to the first words of a new session. A session that starts while the person types does not wait for it.
 * - The page sends it one time, at the first key in the box, with the id of its project. It starts nothing when
 *   the person has a session, or when no place is free, and it ends no session of another person. It writes no record.
 * - It reads the project in the view of the caller, as `copilot.say` does. A hidden project gets the words of no project, and no session
 *   starts. So a caller that reads no project starts no process and takes no memory.
 * - A host can take another place than a project, with a schema and a check of its own (`prestartCheck` of copilot.ts).
 * - Each call is a span `copilot.prestart`, and a count of `procedures.copilot.calls` by call and outcome. A refusal has the outcome
 *   `refused`. A failed start is an error record in the trace of the call. The caller gets `{ started: false }`, because the question
 *   starts the session again.
 */
import { SpanStatusCode } from "@opentelemetry/api";
import { createProcedure, zodAdapter, type AnyProcedure, type ProcedureContext } from "@procedures/client";
import { errorMessage } from "@mark1russell7/text";
import { z } from "zod";
import type { Copilot, CopilotPrestartInput } from "./copilot.js";
import { COPILOT_EFFECT, copilotTracer } from "./scope.js";
import { COPILOT_ATTRIBUTES as A, copilotInstruments, copilotRecords } from "./telemetry.js";

/** The name of the call, and the attribute of the span that tells if the call started a session. */
export const COPILOT_PRESTART = { call: "copilot.prestart", started: "procedures.copilot.started" } as const;

/** The result of `copilot.prestart`. */
export interface CopilotPrestartResult {
  /** True when the call started a new session. False when a session runs, when no place is free, or when the start failed. */
  readonly started: boolean;
}

/** This function starts the session of a caller before the first question, with its span, its count and its error record. */
export function prestartCopilot(copilot: Pick<Copilot, "prestart" | "refused" | "errorOf">, input: CopilotPrestartInput, ctx: Pick<ProcedureContext, "principal">): Promise<CopilotPrestartResult> {
  return copilotTracer().startActiveSpan(COPILOT_PRESTART.call, { attributes: { [A.call]: COPILOT_PRESTART.call } }, async (span) => {
    let outcome: "ok" | "refused" | "error" = "error";
    let started = false;
    try {
      started = await copilot.prestart(ctx.principal, input);
      outcome = "ok";
    } catch (error) {
      // A hidden project is a refusal of the call, not a fault of the host. The caller gets the words of no project.
      if (copilot.refused(error)) {
        outcome = "refused";
        throw copilot.errorOf(error);
      }
      span.recordException(error instanceof Error ? error : String(error));
      span.setStatus({ code: SpanStatusCode.ERROR, message: errorMessage(error) });
      copilotRecords.error("copilot: a prestart failed", error);
    } finally {
      span.setAttributes({ [A.outcome]: outcome, [COPILOT_PRESTART.started]: started });
      copilotInstruments().calls.add(1, { [A.call]: COPILOT_PRESTART.call, [A.outcome]: outcome });
      span.end();
    }
    return { started };
  });
}

/** The schema of the input of a host with projects only. */
const PRESTART_INPUT: z.ZodType<CopilotPrestartInput> = z.object({ project: z.string().min(1).max(200).describe("The id of the open project") }).strict();

/** The options of the procedure `copilot.prestart`. */
export interface CopilotPrestartOptions {
  /** The schema of the place. The default takes the id of a project. */
  readonly input?: z.ZodType<CopilotPrestartInput> | undefined;
  /** The effects that the call reads. */
  readonly reads?: readonly string[] | undefined;
}

/** This function gives the procedure `copilot.prestart`. */
export function copilotPrestartProcedure(copilot: Pick<Copilot, "prestart" | "refused" | "errorOf">, { input = PRESTART_INPUT, reads = [COPILOT_EFFECT] }: CopilotPrestartOptions = {}): AnyProcedure {
  return createProcedure()
    .path(["copilot", "prestart"])
    .input(zodAdapter<CopilotPrestartInput>(input))
    .output(zodAdapter<CopilotPrestartResult>(z.object({ started: z.boolean() })))
    .meta({
      description: "Start your copilot session before your first question, so the first answer comes sooner. It starts nothing when your session runs, when the copilot is full, or when you cannot read the open place. It writes nothing",
      args: ["project"], output: "json", effects: { reads: [...reads], writes: [], destructive: false },
    })
    .handler(async (input: CopilotPrestartInput, ctx: ProcedureContext) => prestartCopilot(copilot, input, ctx))
    .build() as AnyProcedure;
}
