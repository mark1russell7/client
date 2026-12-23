/**
 * What a host gives the copilot: its people, its projects and the form of a question.
 *
 * - The copilot knows no record of a host. A project is a named scope that more than one person can read, for example a plan or a case.
 *   The host reads it, and gives the text of its state, the ids that the model saw, and the ids that a reader reads.
 * - A stream and a tool run after the interceptors of the host returned. So the host gives the function that runs a read in the
 *   view of a person (`InView`), and the copilot runs each read in it.
 */
import type { Context } from "@opentelemetry/api";
import type { Capability, Principal } from "@procedures/client";
import type { ActionDraft, ChangeDraft } from "./actions.js";
import type { CopilotMemory, CopilotPlace } from "./broker.js";
import type { CopilotSeen } from "./context.js";
import type { AiSessionOwner } from "./session.js";
import type { SeenIds } from "./tool.js";

/** This function runs a read in the view of one person. */
export type InView = <T>(run: () => T) => T;

/** The view of a host whose reads take the principal and need no other context. */
export const NO_VIEW: InView = (run) => run();

/** The people of a host, and their rights. */
export interface CopilotPeople {
  /** This function gives the stable key of a person. Two callers with one key share one session and one conversation. */
  readonly keyOf: (principal: Principal | undefined) => string;
  /** This function gives the name of a person, for the model. */
  readonly nameOf: (principal: Principal | undefined) => string;
  /** This function tells if a caller has a name of its own. The copilot refuses a caller with none, because all such callers have one key. The default is a caller with a principal. */
  readonly isNamed?: ((principal: Principal | undefined) => boolean) | undefined;
  /** The words of the refusal of a caller with no name. */
  readonly noName?: string | undefined;
  /** This function tells if a caller reads the runs of all the people. The default is no caller. */
  readonly isOwner?: ((principal: Principal | undefined) => boolean) | undefined;
  /** This function tells if a person reads each record of the host. Then no record can leave the rights of the person. */
  readonly readsAll?: ((principal: Principal | undefined) => boolean) | undefined;
  /** The choice of the page that narrows the view of a person, for example a workspace. `withChoice` gives the principal with another choice. */
  readonly choiceOf?: ((principal: Principal | undefined) => string | undefined) | undefined;
  readonly withChoice?: ((principal: Principal | undefined, choice: string | undefined) => Principal | undefined) | undefined;
  /** This function gives the view of a person, also outside a call. */
  readonly viewOf?: ((principal: Principal | undefined) => InView) | undefined;
  /** This function gives the view of the call that runs at this time. The copilot takes it before a stream starts. */
  readonly currentView?: (() => InView) | undefined;
  /** This function runs a read of the host itself, outside the view of each person. */
  readonly outside?: InView | undefined;
}

/** The projects of a host. `S` is the scope: what one reader reads of a project at one time. Each function has no wait. */
export interface CopilotScopes<S> {
  /** This function reads a project as a person, in the current view. A project that the person does not read throws the refusal of no project. */
  readonly read: (principal: Principal | undefined, project: string) => S;
  /** This function gives the id of the project of a scope. It can be another id than the one of the call, for example after a merge of two projects. */
  readonly idOf: (scope: S) => string;
  /** This function writes the state of the project for the model as data (`dataText`), and adds the id of each record in it to `seen`. */
  readonly digest: (scope: S, seen: SeenIds) => string;
  /** This function gives the ids that the reader reads in a scope. They have the form of the ids in `seen`. */
  readonly readable: (scope: S) => Iterable<string>;
  /** This function gives the address of the page of a project. */
  readonly pathOf: (project: string) => string;
  /** This function gives the part of a scope that can go into the session of the project, which more than one person reads. The default is all of it. */
  readonly shared?: ((scope: S) => S) | undefined;
  /** This function gives the records of a scope that fit the words of a question, and adds their ids to `memory.seen`. The memory is the same object for each question of a session. */
  readonly hits?: ((scope: S, text: string, memory: CopilotMemory) => readonly unknown[]) | undefined;
}

/** The input of `copilot.say`. A host can add fields of its own, and its tools and its blocks read them. */
export interface CopilotSayInput {
  /** The open project of the page. A page with no project gives none. */
  readonly project?: string | undefined;
  /** `project`: the question goes to the session of the project, which its readers share. The default is the session of the person. */
  readonly session?: "project" | undefined;
  readonly text: string;
  /** True when the page shows the run beside the panel. Then the copilot gets the open run with the question. */
  readonly run?: boolean | undefined;
  /** The id of the turn, from the page. With it, the answer goes on after the page leaves. Without it, the answer stops then. */
  readonly turn?: string | undefined;
  /** What the person sees. A project that the person does not read counts as no project. */
  readonly context?: CopilotSeen | undefined;
  /** The SHA-256 of each file of the question. The page uploads each file to the host first. */
  readonly files?: readonly string[] | undefined;
  readonly [field: string]: unknown;
}

/** An event of the host in the stream of an answer, for example a table. An event `show` goes into the `shows` of the turn. */
export interface CopilotHostEvent {
  readonly type: string;
}

/** The question that runs, for the tools and the blocks of the host. It is the same object from the start to the end of its answer. */
export interface CopilotQuestion<S = unknown, E extends CopilotHostEvent = CopilotHostEvent> {
  readonly principal: Principal | undefined;
  /** The capability of the call of the question. A procedure that a tool runs must have it too. */
  readonly capability: Capability | undefined;
  /** The OpenTelemetry context of the question. A read outside the question goes into its trace. */
  readonly active: Context;
  readonly input: CopilotSayInput;
  /** The open project, or undefined on a page with no project. */
  readonly place: CopilotPlace | undefined;
  /** This function reads the scope of the open project in the view of the question. A read less than `COPILOT_SCOPE_MS` ago gives the same scope. */
  readonly scope: () => S | undefined;
  /** This function runs a read in the view of the question. */
  readonly inView: InView;
  /** This function keeps a proposed change for the person, and puts its card into the stream of the answer. */
  readonly propose: (draft: ActionDraft | ChangeDraft) => void;
  /** This function puts an event of the host into the stream of the answer. */
  readonly emit: (event: E) => void;
}

/** One session, for the tools of the host. */
export interface CopilotToolSession<S, E extends CopilotHostEvent> {
  readonly owner: AiSessionOwner;
  /** What the session knows. A tool adds the ids that it shows to `memory.seen`, or a proof of its call (procedure-tools.ts). */
  readonly memory: CopilotMemory;
  /** This function gives the current question. Between two questions it throws, so a tool reads nothing. */
  readonly question: () => CopilotQuestion<S, E>;
}
