/**
 * The procedures of a copilot: `copilot.say`, `copilot.talk`, `copilot.connect`, `copilot.wake`, `copilot.stop`, `copilot.clear`,
 * `copilot.act`, `copilot.prestart`, `copilot.run`, `copilot.runs`, and `copilot.handoff` when the host takes drafts.
 *
 * - A host puts them into its registry, so they work in process, over HTTP, WebSocket, the command line and MCP.
 * - Only `copilot.act` and `copilot.handoff` change a record of the host. The host names the effects of the two, so its rules of access hold.
 */
import { createProcedure, zodAdapter, type AnyProcedure, type ProcedureContext } from "@procedures/client";
import { z } from "zod";
import type { CopilotActInput, CopilotActResult } from "./actions.js";
import { SEEN_MAX, type CopilotSeen } from "./context.js";
import { COPILOT_TEXT_MAX, type Copilot, type CopilotConnectResult, type CopilotEvent, type CopilotHandoffInput, type CopilotHandoffResult, type CopilotWakeResult } from "./copilot.js";
import { COPILOT_DRAFT_MAX, COPILOT_TITLE_MAX } from "./drafts.js";
import { COPILOT_FILE_LIMITS } from "./files.js";
import type { CopilotHostEvent, CopilotSayInput } from "./host.js";
import { copilotPrestartProcedure, type CopilotPrestartOptions } from "./prestart.js";
import { copilotRunProcedures } from "./run-procedures.js";
import { COPILOT_EFFECT } from "./scope.js";
import type { TalkAnswer } from "./talk.js";

/** The names of the effects of a host, for the declaration of each procedure. */
export interface CopilotEffects {
  /** What the copilot reads. The default is `COPILOT_EFFECT`. */
  readonly reads?: readonly string[] | undefined;
  /** What a Keep can change. */
  readonly actWrites?: readonly string[] | undefined;
  /** What a sent draft changes. */
  readonly handoffWrites?: readonly string[] | undefined;
}

/** The options of the procedures. */
export interface CopilotProcedureOptions {
  /** More fields of `copilot.say`. The tools and the blocks of the host read them from `question.input`. */
  readonly fields?: Readonly<Record<string, z.ZodType>> | undefined;
  /** The schema of the field `context`. The default takes a path, short texts and a record of each kind. */
  readonly context?: z.ZodType<CopilotSeen> | undefined;
  /** The schema of the id of a project. The default takes at most 200 characters. */
  readonly project?: z.ZodType<string> | undefined;
  readonly effects?: CopilotEffects | undefined;
  /** The options of `copilot.prestart`. */
  readonly prestart?: CopilotPrestartOptions | undefined;
}

const TURN = z.string().regex(/^[\w-]{8,64}$/);
const PROJECT = z.string().min(1).max(200).describe("The id of the project");
/** The most characters of the path of a page, of the name of a device and of the kind of a record, and the most records of a page. */
const CONTEXT_MAX = { page: 2_000, device: 200, kind: 40, records: 20 } as const;

/** This function gives the default schema of the context of a question. */
const contextOf = (project: z.ZodType<string>): z.ZodType<CopilotSeen> =>
  z
    .object({
      page: z.string().max(CONTEXT_MAX.page).regex(/^\/(?![/\\])/).describe("The path of the page of the person"),
      title: z.string().max(SEEN_MAX.title).optional(),
      device: z.string().max(CONTEXT_MAX.device).optional(),
      project: project.optional().describe("The id of the open project. A project that you do not read counts as no project"),
      record: z.object({ kind: z.string().min(1).max(CONTEXT_MAX.kind), id: z.string().min(1).max(SEEN_MAX.id) }).strict().optional().describe("The open record of the page"),
      selection: z.string().max(SEEN_MAX.selection).optional().describe("The text that the person selected"),
      records: z.array(z.unknown()).max(CONTEXT_MAX.records).optional().describe("The last errors and failed calls of the page"),
    })
    .strict();

const anything = <T>(): ReturnType<typeof zodAdapter<T>> => zodAdapter<T>(z.custom<T>(() => true));

/** This function gives the procedures over a copilot. `copilot.handoff` is there only when the host takes drafts. */
export function copilotProcedures<S, E extends CopilotHostEvent>(copilot: Copilot<S, E>, options: CopilotProcedureOptions = {}): AnyProcedure[] {
  const { fields = {}, project = PROJECT, context = contextOf(project), effects = {}, prestart } = options;
  const reads = [...(effects.reads ?? [COPILOT_EFFECT])];
  const ofProject = project.optional().describe("The id of a project, for the session of the project. Without it, the call is for your own session");

  const SayInput = z
    .object({
      ...fields,
      project: project.optional().describe("The id of the open project. A page with no project leaves it out"),
      session: z.literal("project").optional().describe("project: ask the session of the project, which its readers share. Without it, the question goes to your own session"),
      text: z.string().trim().min(1).max(COPILOT_TEXT_MAX).describe("The question"),
      run: z.boolean().optional().describe("True when the page shows the run beside the panel. The copilot then gets the run of the session"),
      turn: TURN.optional().describe("The id of the turn, from the page. With it, the answer goes on after the page leaves"),
      context: context.optional().describe("What the person sees, as data"),
      files: z
        .array(z.string().regex(/^[0-9a-f]{64}$/))
        .max(COPILOT_FILE_LIMITS.count * 2)
        .optional()
        .describe(`The SHA-256 of each file of the question: text, code, images and PDF. Upload each file to the host first. At most ${String(COPILOT_FILE_LIMITS.count)} files`),
    })
    .strict();
  const TalkInput = z.object({ project: ofProject, after: z.string().max(80).optional().describe("The version that the page has. With no change after it, the answer has no turns") }).strict();
  const ConnectInput = z.object({ project: ofProject }).strict();
  const WakeInput = z.object({ project }).strict();
  const StopInput = z.object({ project: ofProject, turn: TURN.optional().describe("The id of the turn. Without it, each running answer stops") }).strict();
  const HandoffInput = z
    .object({
      project,
      title: z.string().trim().min(1).max(COPILOT_TITLE_MAX).describe("The title of the request"),
      text: z.string().trim().min(1).max(COPILOT_DRAFT_MAX).describe("The request"),
      sendId: TURN.optional().describe("The id of the send, from the page. The host writes one copy for each id"),
    })
    .strict();
  const ActInput = z
    .object({
      id: z.uuid().describe("The id of the card"),
      keep: z.boolean().describe("True runs the change of the card as you. False drops it"),
    })
    .strict();

  const small = { args: [] as string[], output: "json" as const, effects: { reads, writes: [] as string[], destructive: false } };
  const say = createProcedure()
    .path(["copilot", "say"])
    .input(zodAdapter<CopilotSayInput>(SayInput as unknown as z.ZodType<CopilotSayInput>))
    .output(anything<CopilotEvent<E>>())
    .meta({
      ...small, args: ["text"], stream: { unbounded: false },
      description: "Ask your copilot, on a project or on a page with no project. All your tabs share one session. The answer is a stream: its start, the parts of its text, the drafts of a request, the cards of the proposed changes and its end. The copilot reads only what you read, and only copilot.act makes a proposed change",
    })
    .handler(((input: CopilotSayInput, ctx: ProcedureContext) => {
      try {
        return copilot.say(ctx.principal, input, ctx.capability);
      } catch (error) {
        throw copilot.errorOf(error);
      }
    }) as never)
    .build() as AnyProcedure;
  const talk = createProcedure()
    .path(["copilot", "talk"])
    .input(zodAdapter<z.infer<typeof TalkInput>>(TalkInput))
    .output(anything<TalkAnswer>())
    .meta({ ...small, description: "Your conversation with the copilot: each question with its page, and each answer. All your pages and tabs show the same one" })
    .handler(async (input: z.infer<typeof TalkInput>, ctx: ProcedureContext) => copilot.talk(ctx.principal, input.after, input.project, ctx.capability))
    .build() as AnyProcedure;
  const connect = createProcedure()
    .path(["copilot", "connect"])
    .input(zodAdapter<z.infer<typeof ConnectInput>>(ConnectInput))
    .output(anything<CopilotConnectResult>())
    .meta({ ...small, description: "Connect to your one session with the copilot, or to the one session of a project. It gives the state, the use of the last day and the conversation, on each device. It makes the session when there is none, and it uses no tokens" })
    .handler(async (input: z.infer<typeof ConnectInput>, ctx: ProcedureContext) => copilot.connect(ctx.principal, input.project, ctx.capability))
    .build() as AnyProcedure;
  const wake = createProcedure()
    .path(["copilot", "wake"])
    .input(zodAdapter<z.infer<typeof WakeInput>>(WakeInput))
    .output(anything<CopilotWakeResult>())
    .meta({ ...small, args: ["project"], description: "Wake the session of a project when the project changed since you last looked. The session then tells what changed. With no change, it starts nothing and uses no tokens" })
    .handler(async (input: z.infer<typeof WakeInput>, ctx: ProcedureContext) => copilot.wake(ctx.principal, input.project, ctx.capability))
    .build() as AnyProcedure;
  const stop = createProcedure()
    .path(["copilot", "stop"])
    .input(zodAdapter<z.infer<typeof StopInput>>(StopInput))
    .output(anything<{ readonly stopped: number }>())
    .meta({ ...small, description: "Stop the running answer of the copilot" })
    .handler(async (input: z.infer<typeof StopInput>, ctx: ProcedureContext) => copilot.stopAnswer(ctx.principal, input.turn, input.project))
    .build() as AnyProcedure;
  const clear = createProcedure()
    .path(["copilot", "clear"])
    .input(zodAdapter<object>(z.object({}).strict()))
    .output(anything<TalkAnswer>())
    .meta({ ...small, description: "Clear your conversation with the copilot. Its next answer knows nothing of the words before" })
    .handler(async (_input: object, ctx: ProcedureContext) => copilot.clear(ctx.principal))
    .build() as AnyProcedure;
  const act = createProcedure()
    .path(["copilot", "act"])
    .input(zodAdapter<CopilotActInput>(ActInput))
    .output(anything<CopilotActResult>())
    // The effect is the one that the host gives. The procedure of the card has its own rule of access too.
    .meta({ description: "Keep or drop a change that the copilot proposed to you. Keep runs the procedure of the card with your rights. Drop changes nothing", args: ["id"], output: "json", effects: { reads, writes: [...(effects.actWrites ?? [COPILOT_EFFECT])], destructive: false } })
    .handler(async (input: CopilotActInput, ctx: ProcedureContext) => copilot.act(ctx.principal, input, ctx.capability))
    .build() as AnyProcedure;
  const handoff = createProcedure()
    .path(["copilot", "handoff"])
    .input(zodAdapter<CopilotHandoffInput>(HandoffInput))
    .output(anything<CopilotHandoffResult>())
    .meta({ description: "Send a draft of the copilot. It goes into the project as your message", args: ["project"], output: "json", effects: { reads, writes: [...(effects.handoffWrites ?? [COPILOT_EFFECT])], destructive: false } })
    .handler(async (input: CopilotHandoffInput, ctx: ProcedureContext) => copilot.handoff(input, ctx))
    .build() as AnyProcedure;
  return [say, talk, connect, wake, stop, clear, ...(copilot.takesDrafts ? [handoff] : []), act, copilotPrestartProcedure(copilot, { reads, ...prestart }), ...copilotRunProcedures(copilot.runs, copilot.people)];
}
