/**
 * The copilot of a host: an AI session of each person that reads the records of the host with the rights of the person, answers, and proposes changes.
 *
 * - `copilot.say` streams the answer of the warm session of the person. The broker of broker.ts holds one session for each person,
 *   shared by all the tabs.
 * - The engine is a parameter (`CopilotEngine`). A host gives the engine of claude.ts, and a test gives a scripted one.
 * - The host is a parameter too (`CopilotOptions`): its people, its projects, its tools, its instructions and its files. This module names no record of a host.
 * - The words of one person go to no other person, because a session belongs to one person. The caller can ask for an exception, the
 *   session of a project (`session: "project"`). It has one talk for the people who read the project, and the host gives it only the
 *   tools of the project. A reader gets an answer only when the reader reads what the model knew for it.
 * - The store of the sessions (session-store.ts) has the record, the history and the runs of each session. So a restart loses no message:
 *   `copilot.connect` and `copilot.talk` answer the messages of the caller that lost their host.
 * - `wake` runs the session of a project only when the project changed for its reader. A session with no message and no change uses no tokens.
 * - A stream runs after the interceptor of the host returns, so it runs outside the view of the call.
 *   `say` takes the view before the stream starts, and each read of the stream and of a tool runs in that view (`InView`).
 * - Before each question, the broker asks `permits`. A record that the session saw and the person no longer reads stops the session.
 * - Each question and its answer go into the conversation of the person (talk.ts). `copilot.talk` gives it to each page.
 * - A question with a `turn` id goes on after its page leaves, so the next page shows the full answer. `copilot.stop` ends it, and
 *   `copilot.clear` drops the conversation. A question with no id stops when its reader leaves.
 * - The field `context` of a question has what the person sees, as data. Its project opens only when the person reads that project.
 * - The model writes nothing. It puts a request into a draft block, and the page shows it with a button. Only the press of the button
 *   calls `copilot.handoff`, and the host writes the draft into its own records.
 * - A change is a proposal (actions.ts): a tool gives a card. Only the press of Keep calls `copilot.act`, which runs the procedure of
 *   the card with the rights of the person. Drop runs nothing.
 */
import { randomUUID } from "node:crypto";
import { context, SpanStatusCode, trace, type Context, type Span } from "@opentelemetry/api";
import type { Capability, Principal, ProcedureContext } from "@procedures/client";
import { sha256Hex } from "@mark1russell7/rigor-generators";
import { errorMessage } from "@mark1russell7/text";
import { CopilotActions, type ActionDraft, type ChangeDraft, type CopilotAction, type CopilotActInput, type CopilotActResult } from "./actions.js";
import { CopilotSessions, stopError, type CopilotEngine, type CopilotMemory, type CopilotPlace, type CopilotSession, type EngineEvent, type EngineFile } from "./broker.js";
import type { CopilotSeen } from "./context.js";
import { DraftSplitter, type CopilotDraft } from "./drafts.js";
import { CopilotRefusal, CopilotStopped } from "./errors.js";
import { checkCopilotUploads, fileBlocks, keptOf, NO_FILES, readCopilotFiles, readKeptFiles, refusalOf, resendOf, type CopilotFile, type CopilotFileRefusal, type CopilotFileSource, type CopilotUpload } from "./files.js";
import { NO_VIEW, type CopilotHostEvent, type CopilotPeople, type CopilotQuestion, type CopilotSayInput, type CopilotScopes, type CopilotToolSession, type InView } from "./host.js";
import { aiSessionKeeper, historyTool } from "./keeper.js";
import { isRuleError } from "./procedure-tools.js";
import { CopilotRuns, runDigest, type CopilotRun, type Redactor } from "./run.js";
import { COPILOT_RUN_ATTRIBUTES as R, copilotRunInstruments } from "./run-telemetry.js";
import { copilotTracer } from "./scope.js";
import { addUsage, aiSessionKey, aiSessionOwner, NO_USAGE, type AiSessionCause, type AiSessionOwner, type AiUsage } from "./session.js";
import { AiSessionStore, HOST_LEASE_MS, type AiSession, type AiSessionUsage, type AiTurnEnd, type Evidence, type OpenAiTurn } from "./session-store.js";
import { AI_SESSION_ATTRIBUTES as S, aiSessionInstruments, countAiRun } from "./session-telemetry.js";
import { CopilotStages, COPILOT_STAGE_NAMES, type CopilotStageTimes } from "./stages.js";
import { drain, leaving } from "./stream.js";
import { CopilotTalks, type Leave, type TalkAnswer, type TalkEntry } from "./talk.js";
import { COPILOT_ATTRIBUTES as A, COPILOT_KEPT_EVENT, COPILOT_SESSION_EVENT, copilotInstruments, copilotRecords, type CopilotCall, type CopilotOutcome, type CopilotScopeKind, type CopilotStart } from "./telemetry.js";
import { dataText, type CopilotTool } from "./tool.js";
import { chatEnded, type TurnStep } from "./turn.js";

/** The longest time of one answer. A session that passes it stops. */
export const COPILOT_TURN_MS = 120_000;

/** The most characters of one question. */
export const COPILOT_TEXT_MAX = 8_000;

/** The words of the turn that a change of the project starts. */
export const CHANGE_QUESTION = "The project changed.";

/** The limits of the wake on a change with no call. `ms` is the time after the last question, and `everyMs` is the time between two runs of one project. */
export const PROJECT_WATCH: Readonly<Record<"ms" | "everyMs" | "projects", number>> = { ms: 3_600_000, everyMs: 600_000, projects: 50 };

/** One item of the stream of `copilot.say`. `E` has the events of the host. */
export type CopilotEvent<E extends CopilotHostEvent = never> =
  | { readonly type: "start"; readonly start: CopilotStart }
  | Exclude<EngineEvent, { readonly type: "usage" }>
  | ({ readonly type: "draft" } & CopilotDraft)
  /** The person stopped the answer, on this page or on another one. */
  | { readonly type: "stopped" }
  | ({ readonly type: "action" } & CopilotAction)
  | { readonly type: "end"; readonly start: CopilotStart; readonly firstTextMs: number | null; readonly ms: number; readonly stages: CopilotStageTimes }
  | E;

/** The result of `copilot.connect`: the one session of the caller or of a project, and its talk. */
export interface CopilotConnectResult {
  readonly session: Pick<AiSession, "state" | "createdAt" | "activeAt"> & { readonly id: string; readonly owner: "person" | "project" };
  /** True when the call made the record of the session. */
  readonly made: boolean;
  /** The runs, the tokens and the cost of the last 24 hours. */
  readonly usage: AiSessionUsage;
  readonly talk: TalkAnswer;
}

/** The result of `copilot.wake`. `first`: the reader had no state of the project, so there is nothing to compare. `same`: nothing changed. */
export interface CopilotWakeResult {
  readonly outcome: "ran" | "same" | "first";
  /** The turn of the run in the talk of the project. */
  readonly turn?: string | undefined;
}

/** The input of `copilot.handoff`. */
export interface CopilotHandoffInput extends CopilotDraft {
  readonly project: string;
  /** The id of the send, from the page. The host writes one copy for each id. */
  readonly sendId?: string | undefined;
}

/** The result of `copilot.handoff`: the record that has the request. A host can add fields of its own. */
export interface CopilotHandoffResult {
  readonly url: string;
  /** True when the request started a new record. */
  readonly started: boolean;
  readonly result: string;
}

/** The input of `copilot.prestart`: the open project, or another place of the host. */
export interface CopilotPrestartInput {
  readonly project?: string | undefined;
  readonly [field: string]: unknown;
}

/** One round of another agent of the host in the session of a person. */
export interface CopilotRound {
  readonly prompt: string;
  readonly files?: readonly EngineFile[] | undefined;
  readonly timeoutMs: number;
  readonly signal?: AbortSignal | undefined;
}

/** The answer of a round. `usage` is absent when the engine told none. */
export interface CopilotRoundResult {
  readonly text: string;
  readonly usage: AiUsage | undefined;
}

/** What a host gives the copilot. `S` is the scope of a project, and `E` has the events that the tools of the host put into the stream. */
export interface CopilotOptions<S = unknown, E extends CopilotHostEvent = never> {
  readonly engine: CopilotEngine;
  readonly people: CopilotPeople;
  /** This function gives the instructions of a session: the one of a person, or the one of a project, which more than one person reads. */
  readonly system: (owner: AiSessionOwner) => string;
  /** The projects of the host. A host with none refuses each question that names a project. */
  readonly scopes?: CopilotScopes<S> | undefined;
  /**
   * The tools of a session. `historyTool` comes from the copilot. A project has one session for all its readers, so give it only tools
   * whose records are in the scope of the project.
   */
  readonly tools?: ((session: CopilotToolSession<S, E>) => readonly CopilotTool[]) | undefined;
  /** This function gives more blocks for the message of a question, for example the open record. Use `dataText` for the text of a person. */
  readonly blocks?: ((question: CopilotQuestion<S, E>, memory: CopilotMemory) => Promise<readonly string[]>) | undefined;
  /** This function tells if a person still reads what the tools of the host gave to a memory, for example `ProcedureTools.permits`. */
  readonly permits?: ((memory: Evidence, reader: { readonly principal: Principal | undefined; readonly active: Context }) => Promise<boolean>) | undefined;
  /** This function gives the ids of `missing` that a person reads outside a project. The view is the one of the person. */
  readonly readable?: ((principal: Principal | undefined, missing: ReadonlySet<string>, inView: InView) => Iterable<string>) | undefined;
  /** This function runs the procedure of a card as the person of the Keep, for example `ProcedureTools.runAs`. A host with none runs only the changes of a `ChangeDraft`. */
  readonly run?: ((path: string, input: Readonly<Record<string, unknown>>, caller: { readonly principal: Principal | undefined; readonly capability: Capability | undefined }) => Promise<unknown>) | undefined;
  /** The port of `copilot.handoff`: it writes a draft into the records of the host. */
  readonly handoff?: ((input: CopilotHandoffInput, ctx: ProcedureContext) => Promise<CopilotHandoffResult>) | undefined;
  /** The uploads of each person, and their bytes. The default has no file. */
  readonly files?: CopilotFileSource | undefined;
  /** This function throws the refusal of a question before its stream starts, for a rule of the host on its own fields. */
  readonly check?: ((input: CopilotSayInput) => void) | undefined;
  /** This function throws the refusal of a place, before `copilot.prestart` starts a session. The default reads the project as the person. */
  readonly prestartCheck?: ((principal: Principal | undefined, place: CopilotPrestartInput, active: Context) => void | Promise<void>) | undefined;
  /** This function gives the kind of the place of a question, for the metrics. Use a small set of names. The default is `project` or `none`. */
  readonly kindOf?: ((input: CopilotSayInput, place: CopilotPlace | undefined) => CopilotScopeKind) | undefined;
  /** This function tells if an error of the host is a refusal, not a fault. */
  readonly refused?: ((error: unknown) => boolean) | undefined;
  /** This function tells if an error ends an answer with no fault, for example a full host. */
  readonly expected?: ((error: unknown) => boolean) | undefined;
  /** This function gives an error of the host in the form that crosses the transports. */
  readonly errorOf?: ((error: unknown) => unknown) | undefined;
  /** This function puts an event into a turn of the talk. A host with events of its own wraps `turnStep`. */
  readonly step?: TurnStep | undefined;
  /** This function takes the secrets out of the texts of a run. */
  readonly redact?: Redactor | undefined;
  /** The store of the sessions. The default is a store in the memory of this process, for a test. */
  readonly store?: AiSessionStore | undefined;
  readonly max?: number | undefined;
  readonly idleMs?: number | undefined;
  readonly turnMs?: number | undefined;
  /** The time that the scope of a question stays. With 0, each read is new. */
  readonly scopeMs?: number | undefined;
  /** The wall time in milliseconds, for the idle time. */
  readonly now?: (() => number) | undefined;
}

/** The reader of one question: the person, the open project, and the scope of it in the view of the call. */
interface Reader<S, E extends CopilotHostEvent> {
  readonly principal: Principal | undefined;
  /** The key of the person (`Copilot.keyOf`). */
  readonly author: string;
  readonly cause: AiSessionCause;
  readonly place: CopilotPlace | undefined;
  /** This function reads the scope, or gives the one that it read less than `COPILOT_SCOPE_MS` ago. Undefined: no project is open. */
  readonly scope: () => S | undefined;
  /** The question for the tools and the blocks of the host. A read of the talk has none. */
  readonly question?: CopilotQuestion<S, E> | undefined;
  /** The cards of the proposals and the events of the host that wait for the stream. */
  readonly shown: (E | ({ readonly type: "action" } & CopilotAction))[];
  /** The OpenTelemetry context of the question. */
  readonly active: Context;
  /** The step of the question in the run of the session. It is there after the question took the session. */
  step?: { readonly run: CopilotRun; readonly n: number } | undefined;
  /** The uploads of the question, after the check of their records. The answer reads their bytes before a session starts. */
  readonly uploads: readonly CopilotUpload[];
}

/** The time that the scope of a question stays. The read of each tracker takes approximately 0.1 s, and the start of one answer needs the scope three times. */
export const COPILOT_SCOPE_MS = 2_000;

/** The attribute of the open project, or none. */
const projectOf = (place: CopilotPlace | undefined): Record<string, string> => (place === undefined ? {} : { [A.project]: place.project });

/** The copilot over the sessions of the broker, and the procedures over it. */
export class Copilot<S = unknown, E extends CopilotHostEvent = never> {
  private readonly options: CopilotOptions<S, E>;
  private readonly sessions: CopilotSessions<Reader<S, E>>;
  /** The run of the current session of each person. run-procedures.ts reads it. */
  readonly runs: CopilotRuns;
  /** The open run that each session got last, so the copilot gets the block `<run>` only when the run changed. */
  private readonly runSent = new WeakMap<object, string>();
  private readonly talks: CopilotTalks;
  private readonly store: AiSessionStore;
  /** True after the start of the stop of the host. A message with no answer then waits for the next host. */
  private closing = false;
  /** The projects whose session had a question in this process, with the last person who asked. A change wakes only these. */
  private readonly watched = new Map<string, { readonly principal: Principal | undefined; readonly project: string; readonly at: number; ranAt: number }>();
  /** True after a change of a record, until the next check of the watched projects. */
  private dirty = false;
  private readonly actions: CopilotActions;

  constructor(options: CopilotOptions<S, E>) {
    this.options = options;
    this.store = options.store ?? new AiSessionStore({ now: options.now });
    this.talks = new CopilotTalks(options.now, this.store, options.step);
    this.actions = new CopilotActions(options.now);
    this.runs = new CopilotRuns(undefined, options.redact);
    const history = { store: this.store, permits: (evidence: Evidence, reader: Reader<S, E>) => this.remembers(evidence, reader) };
    this.sessions = new CopilotSessions<Reader<S, E>>({
      keeper: aiSessionKeeper<Reader<S, E>>({ ...history, waitMs: (options.turnMs ?? COPILOT_TURN_MS) + HOST_LEASE_MS, causeOf: (reader) => reader.cause, readerOf: (reader) => reader.author }),
      engine: options.engine, system: (key) => options.system(aiSessionOwner(key)), max: options.max, idleMs: options.idleMs, now: options.now,
      permits: (memory, reader) => this.permits(memory, reader),
      tools: (session) => {
        const { key, memory } = session;
        const reader = (): Reader<S, E> => {
          if (session.question === undefined) throw new Error("no question is open");
          return session.question;
        };
        const question = (): CopilotQuestion<S, E> => {
          const open = reader().question;
          if (open === undefined) throw new Error("no question is open");
          return open;
        };
        const ofHost = options.tools?.({ owner: aiSessionOwner(key), memory, question }) ?? [];
        return [...ofHost, historyTool(history, key, memory, reader)].map((tool) => this.tracedTool(tool, () => session.question?.step));
      },
    });
  }

  /** The people of the host. */
  get people(): CopilotPeople {
    return this.options.people;
  }

  /** True when the host takes drafts, so `copilot.handoff` works. */
  get takesDrafts(): boolean {
    return this.options.handoff !== undefined;
  }

  /** This function tells if an error is a refusal of a rule, not a fault. */
  refused(error: unknown): boolean {
    return error instanceof CopilotRefusal || this.options.refused?.(error) === true;
  }

  /** This function gives an error in the form that crosses the transports. */
  errorOf(error: unknown): unknown {
    return this.options.errorOf?.(error) ?? error;
  }

  /**
   * This function gives the key of the conversation and the session of the caller. It refuses a caller with no name, for
   * example a guest with no login. All such callers have the same key, so they share one conversation.
   */
  keyOf(principal: Principal | undefined): string {
    const { isNamed = (who): boolean => who !== undefined, noName = NO_NAME, keyOf } = this.options.people;
    if (!isNamed(principal)) throw new CopilotRefusal(noName, "FORBIDDEN");
    return keyOf(principal);
  }

  /** The number of the sessions that run at this time. */
  get size(): number {
    return this.sessions.size;
  }

  /**
   * This function answers a question (`copilot.say`). It refuses a hidden `project` before the stream starts. A hidden project of the
   * `context` opens no project, because the address of a page is only a hint.
   * The stream runs outside the view of the call, so the function takes the view here.
   */
  say(principal: Principal | undefined, asked: CopilotSayInput, capability?: Capability): AsyncIterable<CopilotEvent<E>> {
    return this.ask(principal, asked, capability, "message");
  }

  /** This function answers a question, or the message `again` that lost its host. In the session of a project, it drops what only the person sees. */
  private ask(principal: Principal | undefined, asked: CopilotSayInput, capability: Capability | undefined, cause: AiSessionCause, again?: { readonly key: string; readonly open: OpenAiTurn }): AsyncIterable<CopilotEvent<E>> {
    const { people, scopes, files = NO_FILES } = this.options;
    const choice = people.choiceOf?.(principal);
    const inView = people.currentView?.() ?? this.viewOf(principal);
    const shared = asked.session === "project";
    const input: CopilotSayInput = shared ? { project: asked.project, session: "project", text: asked.text, turn: asked.turn, files: asked.files } : asked;
    const { project = input.context?.project, turn } = input;
    if (shared && input.project === undefined) {
      this.count("copilot.say", "refused");
      throw new CopilotRefusal("the session of a project needs the id of the project");
    }
    try {
      this.options.check?.(input);
    } catch (error) {
      if (this.refused(error)) this.count("copilot.say", "refused");
      throw error;
    }
    let place: CopilotPlace | undefined = project === undefined ? undefined : { project, choice };
    const read = (id: string): S => inView(() => (shared ? this.sharedScope(principal, id) : this.scopesOf().read(principal, id)));
    let kept: { readonly at: number; readonly scope: S } | undefined;
    const scope = (): S | undefined => {
      if (place === undefined) return undefined;
      if (kept === undefined || performance.now() - kept.at >= (this.options.scopeMs ?? COPILOT_SCOPE_MS)) kept = { scope: read(place.project), at: performance.now() };
      return kept.scope;
    };
    // The first read of the project is the stage `scope` of the first words, so the time of the question starts before it.
    const since = performance.now();
    const leave: Leave = { left: false, stop: undefined };
    let key: string;
    let author: string;
    let entry: TalkEntry | undefined;
    let checked: ReturnType<typeof checkCopilotUploads>;
    try {
      author = this.keyOf(principal);
      if (again !== undefined) entry = this.talks.adopt(again.key, author, again.open, leave);
      try {
        scope();
      } catch (error) {
        if (input.project !== undefined || !this.refused(error)) throw error;
        place = undefined;
      }
      // A file that fails a rule refuses the question, before a session starts: an answer that ignores a file would mislead the person.
      checked = checkCopilotUploads(input.files, principal, files);
      if (checked.refused.length > 0) throw this.refuseFiles(place, checked.refused);
      // A project that stands for two projects after a merge has one session: the one of the project of the scope.
      key = shared ? aiSessionKey({ kind: "project", id: scopes!.idOf(scope()!) }) : author;
      entry ??= this.talks.begin(key, {
        question: input.text, leave, id: turn, author, cause, kept: turn !== undefined, input: { say: input, choice }, files: checked.uploads.map((file) => file.name),
        place: input.context === undefined ? (place === undefined ? undefined : { page: scopes!.pathOf(place.project), project: place.project }) : placeOf(input.context, place),
      });
    } catch (error) {
      if (this.refused(error)) this.count("copilot.say", "refused");
      if (again !== undefined && entry !== undefined) this.talks.end(again.key, entry, "failed");
      throw error;
    }
    if (shared && cause === "message") this.watch(key, principal, project!, scope()!);
    const begun = entry;
    const parent = context.active();
    const span = copilotTracer().startSpan("copilot.say", { attributes: { [A.call]: "copilot.say", [S.owner]: aiSessionOwner(key).kind, [S.cause]: cause, [A.files]: checked.uploads.length, ...projectOf(place) }, startTime: performance.timeOrigin + since }, parent);
    const active = trace.setSpan(parent, span);
    const stages = new CopilotStages(active);
    stages.start("scope", since);
    stages.end("scope");
    const shown: Reader<S, E>["shown"] = [];
    const question: CopilotQuestion<S, E> = {
      principal, capability, active, input, place, scope, inView,
      propose: (draft) => this.proposeCard(principal, shown, active, draft),
      emit: (event) => void shown.push(event),
    };
    const stream = this.answer(key, { principal, author, cause, place, scope, question, shown, active, uploads: checked.uploads }, input, span, since, stages, begun);
    const gone = (): void => {
      if (chatEnded(begun.turn)) return;
      if (turn !== undefined) span.addEvent(COPILOT_KEPT_EVENT);
      else this.talks.set(key, begun, { state: "stopped" });
    };
    return leaving(stream, leave, turn !== undefined, gone);
  }

  /**
   * This function gives the conversation of the person, or the one of a project (`copilot.talk`). A turn whose records the person no longer
   * reads is not in it. A message of the person that lost its host gets its answer too.
   */
  talk(principal: Principal | undefined, after?: string, project?: string, capability?: Capability): Promise<TalkAnswer> {
    return this.traced("copilot.talk", {}, () => this.talkOf(this.talkReader(principal, project), after, capability));
  }

  /**
   * This function connects the caller to the one session of the person, or of a project (`copilot.connect`). It makes the record when there
   * is none. It starts no process and uses no tokens. Only a message that lost its host starts the session.
   */
  connect(principal: Principal | undefined, project?: string, capability?: Capability): Promise<CopilotConnectResult> {
    return this.traced("copilot.connect", {}, async () => {
      const who = this.talkReader(principal, project);
      const { made, session } = this.store.open(aiSessionOwner(who.key));
      const talk = await this.talkOf(who, undefined, capability);
      const { state, createdAt, activeAt } = this.store.find(who.key) ?? session;
      return { session: { id: who.key, owner: session.owner.kind, state, createdAt, activeAt }, made, usage: this.store.usage(who.key, (this.options.now ?? Date.now)() - 86_400_000), talk };
    });
  }

  /**
   * This function runs the session of a project when the project changed for the caller after the last state that the caller had
   * (`copilot.wake`). With no change, it starts nothing and uses no tokens. A state that another reader had already starts no second run.
   */
  wake(principal: Principal | undefined, project: string, capability?: Capability): Promise<CopilotWakeResult> {
    return this.traced("copilot.wake", { [A.project]: project }, async () => {
      const { key, reader } = this.talkReader(principal, project);
      const digest = this.stateOf(reader.scope()!);
      const before = this.store.mark(key, reader.author);
      const known = before === digest || this.store.marked(key, digest);
      const outcome = before === undefined ? "first" : known || this.closing ? "same" : "ran";
      aiSessionInstruments().wakes.add(1, { [S.outcome]: outcome });
      // At the stop of the host, the old state stays, so the next host sees the change.
      if (before !== digest && !this.closing) this.store.setMark(key, reader.author, digest);
      if (outcome !== "ran") return { outcome };
      const turn = randomUUID();
      const stream = this.ask(principal, { session: "project", project, text: CHANGE_QUESTION, turn }, capability, "change");
      void drain(stream[Symbol.asyncIterator](), () => undefined);
      return { outcome, turn };
    });
  }

  /** This function tells that a record of the host changed. The next sweep then checks the projects that a person used in the last hour. */
  changed(): void {
    this.dirty = true;
  }

  /** This function keeps the project of a question for the wake on a change, and the state that the person knows. */
  private watch(key: string, principal: Principal | undefined, project: string, scope: S): void {
    const ranAt = this.watched.get(key)?.ranAt ?? -Infinity;
    this.watched.delete(key);
    this.watched.set(key, { principal, project, at: (this.options.now ?? Date.now)(), ranAt });
    if (this.watched.size > PROJECT_WATCH.projects) this.watched.delete(this.watched.keys().next().value!);
    this.store.setMark(key, this.keyOf(principal), this.stateOf(scope));
  }

  /** This function wakes the session of each watched project that changed. It reads the project as the last person who asked. */
  private async wakeChanged(): Promise<void> {
    if (!this.dirty || this.closing) return;
    this.dirty = false;
    const now = (this.options.now ?? Date.now)();
    for (const [key, one] of this.watched) {
      if (now - one.at >= PROJECT_WATCH.ms) this.watched.delete(key);
      else if (now - one.ranAt < PROJECT_WATCH.everyMs) this.dirty = true;
      else {
        try {
          const { outcome } = await this.viewOf(one.principal)(() => this.wake(one.principal, one.project));
          if (outcome === "ran") one.ranAt = now;
        } catch (error) {
          // The person no longer reads the project, so nothing wakes it for this person. `traced` has the record of another error.
          if (this.refused(error)) this.watched.delete(key);
        }
      }
    }
  }

  /** This function gives the key of the session of a caller or of a project, and the reader of its talk. It refuses a hidden project. */
  private talkReader(principal: Principal | undefined, project: string | undefined): { readonly key: string; readonly reader: Reader<S, E> } {
    const author = this.keyOf(principal);
    const rest = { principal, author, cause: "message" as const, shown: [], active: context.active(), uploads: [] };
    if (project === undefined) return { key: author, reader: { ...rest, place: undefined, scope: () => undefined } };
    const scope = this.sharedScope(principal, project);
    return { key: aiSessionKey({ kind: "project", id: this.scopesOf().idOf(scope) }), reader: { ...rest, place: { project, choice: this.options.people.choiceOf?.(principal) }, scope: () => scope } };
  }

  private talkOf({ key, reader }: { readonly key: string; readonly reader: Reader<S, E> }, after: string | undefined, capability: Capability | undefined): Promise<TalkAnswer> {
    this.recover(key, reader, capability);
    return this.talks.read(key, after, (evidence) => this.remembers(evidence, reader), this.options.scopeMs ?? COPILOT_SCOPE_MS, reader.author);
  }

  /** This function answers the messages of a person that lost their host, with the rights of the person at this time. The question keeps the choice of its page. */
  private recover(key: string, { principal, author }: Reader<S, E>, capability: Capability | undefined): void {
    if (this.closing) return;
    for (const open of this.store.claim(key, author)) {
      const { say, choice } = open.input as { readonly say: CopilotSayInput; readonly choice?: string };
      const who = this.withChoice(principal, choice);
      aiSessionInstruments().recovered.add(1, { [S.owner]: aiSessionOwner(key).kind });
      try {
        const stream = this.viewOf(who)(() => this.ask(who, say, capability, open.cause, { key, open }));
        void drain(stream[Symbol.asyncIterator](), () => undefined);
      } catch (error) {
        // The turn has the state failed. The person reads it in the talk, so the call of the talk goes on.
        copilotRecords.warn("copilot: a message of before a restart got no answer", { [A.call]: "copilot.talk", "error.type": error instanceof Error ? error.name : "Error" });
      }
    }
  }

  /** This function stops the running answers of the person, or only the one of a turn (`copilot.stop`). In the talk of a project, it stops only the answers to the caller. */
  stopAnswer(principal: Principal | undefined, turn?: string, project?: string): Promise<{ readonly stopped: number }> {
    return this.traced("copilot.stop", {}, async () => {
      const { key, reader } = this.talkReader(principal, project);
      return { stopped: this.talks.stop(key, turn, reader.author) };
    });
  }

  /**
   * This function drops the conversation of the person, and ends the process of the session (`copilot.clear`). The record of the session and
   * the cost of its runs stay. The change is in the store of the sessions only: it writes no other record.
   */
  clear(principal: Principal | undefined): Promise<TalkAnswer> {
    return this.traced("copilot.clear", {}, async () => {
      const key = this.keyOf(principal);
      this.talks.stop(key);
      this.talks.clear(key);
      await this.sessions.clear(key);
      return this.talks.read(key, undefined, async () => true, 0);
    });
  }

  /**
   * This function sends one round of another agent of the host to the session of a person (`copilot.round`). The round waits for a question
   * of the person that runs. It goes into the session of the engine, but not into the conversation and not into the memory of the person.
   * The abort of `signal` ends the session, so the engine spends no more tokens. The next question then resumes from the memory.
   */
  round(principal: Principal | undefined, ask: CopilotRound): Promise<CopilotRoundResult> {
    return this.traced("copilot.round", {}, () => this.askRound(principal, ask), () => ask.signal?.aborted === true);
  }

  private async askRound(principal: Principal | undefined, { prompt, files = [], timeoutMs, signal }: CopilotRound): Promise<CopilotRoundResult> {
    const { key, reader } = this.talkReader(principal, undefined);
    const [since, at] = [performance.now(), this.iso()];
    const { session } = await this.sessions.take(key, reader);
    if (signal?.aborted === true) {
      // The person stopped the run while its round waited for the session, so the engine does not get it.
      this.sessions.free(session);
      signal.throwIfAborted();
    }
    const limit = setTimeout(() => void this.sessions.end(session, "stuck"), timeoutMs);
    let left = false;
    const stop = (): void => {
      left = true;
      void this.sessions.end(session, "left");
    };
    signal?.addEventListener("abort", stop, { once: true });
    let text = "";
    let used: AiUsage | undefined;
    let outcome: CopilotOutcome = "error";
    try {
      for await (const event of session.engine!.ask(prompt, files)) {
        if (event.type === "text") text += event.text;
        if (event.type === "usage") used = addUsage(used ?? NO_USAGE, event);
      }
      outcome = "ok";
    } catch (error) {
      if (left) outcome = "left";
      throw left ? error : stopError(session.cause, error);
    } finally {
      clearTimeout(limit);
      signal?.removeEventListener("abort", stop);
      this.recordRun(key, reader, undefined, { at, ms: performance.now() - since, outcome }, used ?? NO_USAGE);
      this.sessions.free(session, outcome !== "ok");
    }
    return { text, usage: used };
  }

  /**
   * This function ends each session with no question for the idle time, and it tells the other hosts that this host is alive. Then it wakes the
   * session of each project that changed. The worker of the service calls it (`copilotLoop`).
   */
  async sweep(): Promise<void> {
    this.store.sweep();
    this.talks.sweep();
    await this.sessions.sweep();
    await this.wakeChanged();
  }

  /**
   * This function starts the session of a person before the first question (`copilot.prestart`, prestart.ts). It gives true for a new session.
   * It refuses a hidden project with the words of no project, as `copilot.say` does, and then it starts no session.
   * A host with another kind of place checks it with `prestartCheck`.
   * So a caller that reads no such record starts no process and takes no lease. A caller with no name gets the refusal of `keyOf`, as in `copilot.say`.
   */
  async prestart(principal: Principal | undefined, place: CopilotPrestartInput): Promise<boolean> {
    const key = this.keyOf(principal);
    const { prestartCheck } = this.options;
    if (prestartCheck !== undefined) await prestartCheck(principal, place, context.active());
    else if (place.project !== undefined) this.scopesOf().read(principal, place.project);
    return this.sessions.prestart(key);
  }

  /** This function stops each session, for the stop of the host. A message with no answer waits in the store for the next host. */
  async stop(): Promise<void> {
    this.closing = true;
    try {
      await this.sessions.stop();
    } finally {
      this.store.close();
    }
  }

  /**
   * This function tells if a reader still reads the evidence of an earlier answer. A reader of all the records reads each record that the
   * session saw, also one that left the project since then. For the other readers, `permits` checks each record.
   */
  private async remembers(evidence: Evidence, reader: Reader<S, E>): Promise<boolean> {
    return this.options.people.readsAll?.(reader.principal) === true ? this.hostPermits(evidence, reader) : this.permits(evidence, reader);
  }

  /** This function writes one run into the store and into the metrics: its cause, its outcome, its tokens and its cost. */
  private recordRun(key: string, { active, cause }: Reader<S, E>, turn: string | undefined, run: { readonly at: string; readonly ms: number; readonly outcome: CopilotOutcome; readonly error?: string | undefined }, usage: AiUsage): void {
    context.with(active, () => countAiRun(aiSessionOwner(key).kind, cause, run.outcome, run.ms, usage));
    const trace = traceOf(active);
    try {
      this.store.record({ key, turn, cause, trace, ...run, ...usage });
    } catch (error) {
      context.with(active, () => copilotRecords.error("copilot: the store did not take the record of a run", error));
    }
  }

  /**
   * This function puts the end of an answer into the store before the session is free, so the next question finds it. At the stop of the
   * host, a message with no full answer stays open for the next host.
   */
  private save(key: string, { active, place }: Reader<S, E>, entry: TalkEntry, state: TalkEntry["turn"]["state"], kept: boolean, session?: CopilotSession<Reader<S, E>>, words?: AiTurnEnd["words"]): void {
    try {
      if (this.closing && kept && !entry.leave.left && state !== "done") {
        this.store.leave(key, entry.turn.id);
        return;
      }
      const epoch = this.talks.end(key, entry, state, words);
      // The process knows the words of its own answer. Another number tells of the words of another host, so the next question reads the history again.
      if (session !== undefined && epoch !== undefined && session.epoch !== undefined && epoch === session.epoch + 1) session.epoch = epoch;
    } catch (error) {
      context.with(active, () => copilotRecords.error("copilot: the store did not take an answer", error, projectOf(place)));
    }
  }

  /**
   * This function tells if a person still reads each record that a memory has. A record of another project of the person counts in the
   * scope of that project, with the choice of the page at that time.
   */
  private async permits(memory: Evidence, reader: Reader<S, E>): Promise<boolean> {
    const { scopes, readable } = this.options;
    const missing = new Set(memory.seen);
    const cover = (scope: S | undefined): void => {
      if (scope !== undefined && scopes !== undefined) for (const id of scopes.readable(scope)) missing.delete(id);
    };
    cover(reader.scope());
    if (readable !== undefined && missing.size > 0) for (const id of [...readable(reader.principal, missing, this.viewOf(reader.principal))]) missing.delete(id);
    for (const { project, choice } of memory.places.values()) {
      if (missing.size === 0) break;
      const who = this.withChoice(reader.principal, choice);
      try {
        cover(this.viewOf(who)(() => this.scopesOf().read(who, project)));
      } catch (error) {
        // The person no longer reads the project, so its records stay in the missing ones.
        if (!this.refused(error)) throw error;
      }
    }
    return missing.size === 0 && this.hostPermits(memory, reader);
  }

  private async hostPermits(memory: Evidence, { principal, active }: Reader<S, E>): Promise<boolean> {
    return (await this.options.permits?.(memory, { principal, active })) ?? true;
  }

  private withChoice(principal: Principal | undefined, choice: string | undefined): Principal | undefined {
    const { withChoice } = this.options.people;
    return withChoice === undefined ? principal : withChoice(principal, choice);
  }

  /** This function gives the function that runs a read in the view of a person, also outside the call. */
  private viewOf(principal: Principal | undefined): InView {
    const { viewOf, outside = NO_VIEW } = this.options.people;
    return viewOf?.(principal) ?? outside;
  }

  /** This function gives the projects of the host. A host with none refuses each project. */
  private scopesOf(): CopilotScopes<S> {
    const { scopes } = this.options;
    if (scopes === undefined) throw new CopilotRefusal("this host has no projects", "UNPROCESSABLE_ENTITY");
    return scopes;
  }

  /** This function reads the part of a project that can go into its session, which more than one person reads. */
  private sharedScope(principal: Principal | undefined, project: string): S {
    const scopes = this.scopesOf();
    const scope = scopes.read(principal, project);
    return scopes.shared?.(scope) ?? scope;
  }

  /** This function gives the state of a project as a hash: what the model gets of the project in the view of a reader. */
  private stateOf(scope: S): string {
    return sha256Hex(this.scopesOf().digest(scope, new Set()));
  }

  /** This function keeps a proposal of a person, and puts its card into the stream of the question. */
  private proposeCard(principal: Principal | undefined, shown: Reader<S, E>["shown"], active: Context, draft: ActionDraft | ChangeDraft): void {
    const card = this.actions.propose(this.options.people.keyOf(principal), draft);
    shown.push({ type: "action", ...card });
    context.with(active, () => copilotInstruments().actions.add(1, { [A.procedure]: card.procedure, [A.outcome]: "proposed" }));
  }

  /** The wall time as an ISO text, for the times of the run. */
  private iso(): string {
    return new Date((this.options.now ?? Date.now)()).toISOString();
  }

  /** This function gives a tool that puts each call, its input and its result or error into the step of the question. */
  private tracedTool(tool: CopilotTool, step: () => Reader<S, E>["step"]): CopilotTool {
    return {
      ...tool,
      run: async (input) => {
        const live = step();
        const id = live?.run.tool(live.n, tool.name, input, this.iso());
        const end = (outcome: { readonly result: string } | { readonly error: string }): void => {
          if (live === undefined || id === undefined) return;
          live.run.toolEnd(id, outcome, this.iso());
          copilotRunInstruments().nodes.add(1, { [R.kind]: "tool", [R.state]: "error" in outcome ? "failed" : "done" });
        };
        try {
          const out = await tool.run(input);
          end({ result: out });
          return out;
        } catch (error) {
          end({ error: errorMessage(error) });
          throw error;
        }
      },
    };
  }

  /** This function records the refusal of the files of a question, and gives the error of the call. The record has no name and no word of a file. */
  private refuseFiles(place: CopilotPlace | undefined, refused: readonly CopilotFileRefusal[]): unknown {
    this.count("copilot.say", "refused");
    this.noteRefusedFiles(place, refused);
    return this.errorOf(refusalOf(refused));
  }

  /** This function writes the log record of a refusal of files: the count and the causes, with no name and no word of a file. */
  private noteRefusedFiles(place: CopilotPlace | undefined, refused: readonly CopilotFileRefusal[]): void {
    copilotRecords.warn("copilot: the files of a question were refused", { ...projectOf(place), [A.refused]: refused.length, [A.refusal]: [...new Set(refused.map((one) => one.reason))].join(",") });
  }

  /**
   * This function keeps or drops a proposal (`copilot.act`). A Keep runs the procedure as the person of this call, in the span `copilot.action`.
   * The refusal of a rule goes to the person with its words. The error record has only its kind, because the words can have a title.
   * The call of the procedure has the capability of the press (`capability`).
   * Thus a narrowed token cannot do more with a card than with a direct call.
   */
  async act(principal: Principal | undefined, { id, keep }: CopilotActInput, capability?: Capability): Promise<CopilotActResult> {
    const person = this.options.people.keyOf(principal);
    const procedure = this.actions.procedureOf(person, id) ?? "other";
    const since = performance.now();
    return copilotTracer().startActiveSpan("copilot.action", { attributes: { [A.call]: "copilot.act", [A.procedure]: procedure } }, async (span) => {
      let outcome: CopilotOutcome = "error";
      try {
        const result = keep ? await this.actions.keep(person, id, (path, input) => this.runCard(path, input, { principal, capability }), { principal, capability }) : this.actions.drop(person, id);
        outcome = keep ? "ok" : "dropped";
        copilotRecords.info(`copilot: an action ended (${outcome})`, { [A.call]: "copilot.act", [A.procedure]: procedure, [A.outcome]: outcome });
        return result;
      } catch (error) {
        outcome = isRuleError(error, this.options.refused) ? "refused" : "error";
        const kind = error instanceof Error ? error.name : "Error";
        const cause = outcome === "error" ? error : Object.assign(new Error("a rule refused the call"), { name: kind });
        span.recordException(kind);
        if (outcome === "error") span.setStatus({ code: SpanStatusCode.ERROR, message: "the call failed" });
        copilotRecords.error(`copilot: an action failed (${outcome})`, cause, { [A.call]: "copilot.act", [A.procedure]: procedure, [A.outcome]: outcome });
        throw this.errorOf(error);
      } finally {
        span.setAttribute(A.outcome, outcome);
        this.count("copilot.act", outcome);
        copilotInstruments().callDuration.record((performance.now() - since) / 1000, { [A.call]: "copilot.act", [A.outcome]: outcome });
        copilotInstruments().actions.add(1, { [A.procedure]: procedure, [A.outcome]: outcome });
        span.end();
      }
    });
  }

  /** This function runs the procedure of a card with the port of the host. */
  private runCard(path: string, input: Readonly<Record<string, unknown>>, caller: { readonly principal: Principal | undefined; readonly capability: Capability | undefined }): Promise<unknown> {
    const { run } = this.options;
    if (run === undefined) throw new CopilotRefusal(`the host has no procedure ${path}`, "UNPROCESSABLE_ENTITY");
    return run(path, input, caller);
  }

  private count(call: CopilotCall, outcome: CopilotOutcome): void {
    copilotInstruments().calls.add(1, { [A.call]: call, [A.outcome]: outcome });
  }

  /** This function runs a call that is not a question: one span, one count, one time, and a log record for an error. `left` tells if the caller stopped the call. */
  private traced<T>(call: Exclude<CopilotCall, "copilot.say">, attributes: Readonly<Record<string, string>>, run: () => Promise<T>, left: () => boolean = () => false): Promise<T> {
    const since = performance.now();
    return copilotTracer().startActiveSpan(call, { attributes: { [A.call]: call, ...attributes } }, async (span) => {
      let outcome: CopilotOutcome = "ok";
      try {
        return await run();
      } catch (error) {
        outcome = left() ? "left" : this.refused(error) ? "refused" : "error";
        span.recordException(error instanceof Error ? error : String(error));
        if (outcome === "error") {
          span.setStatus({ code: SpanStatusCode.ERROR, message: errorMessage(error) });
          copilotRecords.error(`copilot: the call ${call} failed`, error, { [A.call]: call, ...attributes });
        }
        throw this.errorOf(error);
      } finally {
        span.setAttribute(A.outcome, outcome);
        this.count(call, outcome);
        copilotInstruments().callDuration.record((performance.now() - since) / 1000, { [A.call]: call, [A.outcome]: outcome });
        span.end();
      }
    });
  }

  /**
   * This function gives the stream of one answer, and puts each event into the turn of the conversation. The session is free again after
   * the answer ends. When the person stops the answer, the engine stops and the next question resumes from the memory.
   */
  private async *answer(key: string, reader: Reader<S, E>, input: CopilotSayInput, span: Span, since: number, stages: CopilotStages, entry: TalkEntry): AsyncGenerator<CopilotEvent<E>, void, undefined> {
    const { active, place } = reader;
    const { leave } = entry;
    const { files: source = NO_FILES } = this.options;
    const about: { readonly [A.scope]: CopilotScopeKind } = { [A.scope]: this.options.kindOf?.(input, place) ?? (place === undefined ? "none" : "project") };
    const told = (event: CopilotEvent<E>): CopilotEvent<E> => {
      this.talks.step(key, entry, event);
      return event;
    };
    let outcome: CopilotOutcome = "left";
    let start: CopilotStart | undefined;
    let session: string | undefined;
    let firstTextMs: number | null = null;
    let tools = 0;
    let drafts = 0;
    let cards = 0;
    let used = NO_USAGE;
    // True after the answer took a session. Then `finish` puts the end of the turn into the store.
    let owned = false;
    let problem: string | undefined;
    const at = this.iso();
    const kept = input.turn !== undefined;
    try {
      // The bytes come first: a file with a kind that the copilot does not read refuses the question before a session starts.
      const checked = await readCopilotFiles(reader.uploads, source);
      if (checked.refused.length > 0) {
        context.with(active, () => this.noteRefusedFiles(place, checked.refused));
        throw refusalOf(checked.refused);
      }
      const taken = await context.with(active, () => stages.run("session", () => this.sessions.take(key, reader)));
      const one = taken.session;
      start = taken.start;
      session = one.id;
      span.addEvent(COPILOT_SESSION_EVENT, { [A.session]: session });
      entry.memory = one.memory;
      this.talks.set(key, entry, { start });
      // A new session can come from a refusal of the old memory, so the next read of the conversation checks the rights again.
      if (start !== "warm") this.talks.recheck(key);
      if (leave.left) {
        // The person stopped the question while it waited, so the engine does not get it.
        this.sessions.free(one);
        yield told({ type: "stopped" });
        return;
      }
      const by = { [A.start]: start };
      context.with(active, () => copilotInstruments().starts.add(1, by));
      const limit = setTimeout(() => void this.sessions.end(one, "stuck"), this.options.turnMs ?? COPILOT_TURN_MS);
      // The step of the question in the run of the session. The Run view shows it at once.
      const run = this.runs.start(key, one.id, this.iso(), (this.options.now ?? Date.now)());
      const turn = { run, n: run.ask(input.text, span.spanContext().traceId, this.iso()) };
      reader.step = turn;
      let said = "";
      let failure: unknown;
      // True when the reader left before the end of the answer. The step of the run then ends as stopped, not as failed.
      let stopped = false;
      leave.stop = () => void this.sessions.end(one, "left");
      const files = keptOf(checked.files);
      owned = true;
      const finish = (): void => {
        leave.stop = undefined;
        clearTimeout(limit);
        const state = stopped || leave.left ? "stopped" : failure === undefined ? "done" : "failed";
        const question = `${input.session === "project" ? `${this.options.people.nameOf(reader.principal)}: ` : ""}${input.text}${files.length === 0 ? "" : `\n[files: ${files.map((file) => file.name).join(", ")}]`}`;
        this.save(key, reader, entry, state, kept, one, said === "" && files.length === 0 ? undefined : { question, answer: said, files });
        turn.run.end(turn.n, state, this.iso(), state === "failed" ? errorMessage(failure) : undefined);
        context.with(active, () => copilotRunInstruments().nodes.add(1, { [R.kind]: "step", [R.state]: state }));
        this.sessions.free(one, state === "failed");
      };
      let events: AsyncIterator<EngineEvent>;
      try {
        // The files of the question go into the memory when the answer starts, so a later question can name them.
        stages.start("context");
        const earlier = one.resume ? await readKeptFiles(source, resendOf(one.memory.files)) : [];
        // The host can wait for its blocks, for example for a search, so they come before the other parts.
        const blocks = (await context.with(active, async () => this.options.blocks?.(reader.question!, one.memory))) ?? [];
        const message = this.prompt(one, reader, input, earlier, checked.files, blocks);
        stages.end("context", { [COPILOT_STAGE_NAMES.messageChars]: message.text.length });
        stages.start("model");
        events = context.with(active, () => one.engine!.ask(message.text, message.files)[Symbol.asyncIterator]());
      } catch (error) {
        failure = error;
        finish();
        throw error;
      }
      const note = (event: EngineEvent): void => {
        if (event.type === "usage") used = addUsage(used, event);
        if (event.type !== "text") return;
        said += event.text;
        turn.run.answer(turn.n, event.text);
      };
      let over = false;
      try {
        yield told({ type: "start", start });
        const split = new DraftSplitter();
        for (;;) {
          const step = await events.next().catch((error: unknown) => {
            over = true;
            failure = stopError(one.cause, error);
            throw failure;
          });
          over = step.done === true;
          if (step.done !== true) note(step.value);
          const parts: readonly CopilotEvent<E>[] = step.done === true ? split.flush() : step.value.type === "text" ? split.push(step.value.text) : step.value.type === "usage" ? [] : [step.value];
          // A tool puts its card or its event of the host here before the engine gives its next event. The person sees each of them, so it ends the wait.
          const shown = reader.shown.splice(0);
          for (const part of [...shown, ...parts]) {
            if (part.type === "text" || shown.includes(part as (typeof shown)[number])) {
              firstTextMs ??= performance.now() - since;
              stages.end("model");
            }
            if (part.type === "tool") tools++;
            if (part.type === "draft") drafts++;
            if (part.type === "action") cards++;
            yield told(part);
          }
          if (over) break;
        }
      } finally {
        // The reader left (the press of Stop, or a closed tab): the answer ends here, with the words that came. The engine stops, so the
        // next question of the person starts at once on a session that resumes from the memory, and it does not wait for the old answer.
        if (over) finish();
        else {
          stopped = true;
          void this.sessions.end(one, "left").then(() => drain(events, note)).finally(finish);
        }
      }
      outcome = "ok";
      yield told({ type: "end", start, firstTextMs: firstTextMs === null ? null : Math.round(firstTextMs), ms: Math.round(performance.now() - since), stages: stages.times });
    } catch (error) {
      // The person stopped the answer, so the session ended with an error. It is not a fault. A page that still reads the stream gets the stop.
      if (leave.left) {
        yield told({ type: "stopped" });
        return;
      }
      // The stop of the host ends an answer too. It is no fault of the answer, so it gives no error record.
      outcome = this.refused(error) || error instanceof CopilotStopped || this.options.expected?.(error) === true ? "refused" : "error";
      problem = errorMessage(error);
      span.recordException(error instanceof Error ? error : String(error));
      if (outcome === "error") {
        span.setStatus({ code: SpanStatusCode.ERROR, message: problem });
        context.with(active, () => copilotRecords.error("copilot: an answer failed", error, projectOf(place)));
      }
      throw this.errorOf(error);
    } finally {
      const state = outcome === "left" ? "stopped" : "failed";
      if (!owned) this.save(key, reader, entry, state, kept);
      else if (!chatEnded(entry.turn)) this.talks.set(key, entry, { state });
      const ms = performance.now() - since;
      span.setAttributes({ [S.inputTokens]: used.inputTokens + used.cacheReadTokens + used.cacheWriteTokens, [S.outputTokens]: used.outputTokens, [S.costUsd]: used.costUsd });
      if (owned) this.recordRun(key, reader, entry.turn.id, { at, ms, outcome, error: problem }, used);
      const by = start === undefined ? {} : { [A.start]: start };
      const facts = { ...by, ...about, [A.outcome]: outcome, [A.answerMs]: Math.round(ms), [A.tools]: tools, [A.drafts]: drafts, [A.cards]: cards, ...(firstTextMs === null ? {} : { [A.firstTextMs]: Math.round(firstTextMs) }) };
      span.setAttributes(facts);
      stages.record(start);
      // The records are in the active span, so an exemplar has the trace of the question, and through it the id of the session.
      context.with(active, () => {
        this.count("copilot.say", outcome);
        copilotInstruments().answer.record(ms / 1000, { ...by, ...about, [A.outcome]: outcome });
        if (firstTextMs !== null) copilotInstruments().firstText.record(firstTextMs / 1000, { ...by, ...about });
        copilotRecords.info(`copilot: an answer ended (${outcome})`, { ...projectOf(place), ...facts, ...(session === undefined ? {} : { [A.session]: session }) });
      });
      span.end();
    }
  }

  /** This function writes the message of one question: the earlier turns, the hits, the run, the blocks of the host, the page, the files and the question. The project state goes in when it changed. */
  private prompt(session: CopilotSession<Reader<S, E>>, reader: Reader<S, E>, { text, context: seen, run = false }: CopilotSayInput, earlier: readonly CopilotFile[], files: readonly CopilotFile[], blocks: readonly string[]): { readonly text: string; readonly files: EngineFile[] } {
    const { place, scope, step } = reader;
    const { memory } = session;
    const parts: string[] = [];
    if (aiSessionOwner(session.key).kind === "project") parts.push(reader.cause === "change" ? "<change>The project changed. No person asked.</change>" : `<person>${dataText(this.options.people.nameOf(reader.principal))}</person>`);
    if (session.resume) parts.push(`<earlier>${dataText(memory.turns)}</earlier>`);
    session.resume = false;
    const open = scope();
    if (place !== undefined) memory.places.set(JSON.stringify(place), place);
    const digest = open === undefined ? "" : this.scopesOf().digest(open, memory.seen);
    if (digest !== session.digest) parts.push(digest === "" ? "No project is open on this page." : `<project>${digest}</project>`);
    session.digest = digest;
    const hits = open === undefined ? [] : (this.options.scopes?.hits?.(open, text, memory) ?? []);
    if (hits.length > 0) parts.push(`<hits>${dataText(hits)}</hits>`);
    // The open run: the steps before this question, when the page shows the run and the run changed since the last question.
    const openRun = run && step !== undefined ? runDigest(step.run.document(), `step-${step.n}`) : "";
    if (openRun !== "" && openRun !== this.runSent.get(session)) parts.push(`<run>${openRun}</run>`);
    if (openRun === "") this.runSent.delete(session);
    else this.runSent.set(session, openRun);
    parts.push(...blocks);
    if (seen !== undefined) parts.push(`<page>${dataText(seen)}</page>`);
    // A new session has none of the files of the earlier turns, so the newest ones come again, before the files of this question.
    const before = fileBlocks(earlier, "earlier");
    const now = fileBlocks(files, "now");
    if (before.text !== "") parts.push(before.text);
    if (now.text !== "") parts.push(now.text);
    return { text: [...parts, text].join("\n\n"), files: [...before.engine, ...now.engine] };
  }

  /**
   * This function gives a draft to the port of the host (`copilot.handoff`), which writes it into its records as a message of the person.
   * It reads the project first, so a draft for a hidden project gets the words of no project.
   */
  async handoff(input: CopilotHandoffInput, ctx: ProcedureContext): Promise<CopilotHandoffResult> {
    return this.traced("copilot.handoff", { [A.project]: input.project }, async () => {
      const { handoff } = this.options;
      if (handoff === undefined) throw new CopilotRefusal("this host takes no drafts", "UNPROCESSABLE_ENTITY");
      const project = this.scopesOf().idOf(this.scopesOf().read(ctx.principal, input.project));
      const result = await handoff({ ...input, project }, ctx);
      copilotRecords.info("copilot: a draft went to the host", { [A.call]: "copilot.handoff", [A.project]: project });
      return result;
    });
  }
}

/** This function gives the id of the trace of a context, or "" with no span. */
const traceOf = (active: Context): string => trace.getSpan(active)?.spanContext().traceId ?? "";

/** The refusal of a caller with no name: all such callers have one key, so one of them can read the conversation of another one. */
const NO_NAME = "the copilot keeps a conversation only for a caller with a name. Sign in first.";

/** This function gives the place of a question for the conversation. It names the project only when the person reads it. */
function placeOf({ page, title, record, selection }: CopilotSeen, place: CopilotPlace | undefined): NonNullable<TalkEntry["turn"]["place"]> {
  return { page, ...(title === undefined ? {} : { title }), ...(place === undefined ? {} : { project: place.project }), ...(record === undefined ? {} : { record }), ...(selection === undefined ? {} : { selection }) };
}
