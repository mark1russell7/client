/**
 * The actions of the copilot: the proposals of a change, and the Keep and the Drop of the person.
 *
 * - A tool of `proposalTool` writes nothing. It gives a proposal: the procedure, its input and a card. The card goes into the stream of the answer.
 * - The host writes the card from its own records and from the input of the call. No card has a sentence of the model about the call.
 * - This process keeps the input, and the page gets only the card. So Keep runs the call that the card shows, and no other one.
 * - Keep runs the procedure as the person of the press, through the port of the host. Each access rule holds.
 * - A proposal belongs to one person. The id of another person, an old id and an unknown id give the same words.
 * - A second Keep gives the first result. A Keep that failed leaves the proposal open, so each procedure here must be safe to run again.
 * - A change with no procedure has the function `apply` in its draft (`ChangeDraft`). Its host holds the write rule there.
 * - The proposals are in the memory of the process, so a restart of the host clears them.
 */
import { randomUUID } from "node:crypto";
import type { Capability, Principal } from "@procedures/client";
import type { z } from "zod";
import { CopilotRefusal } from "./errors.js";
import { dataText, type CopilotTool } from "./tool.js";

/** The limits: the proposals that the host holds for one person, and the time of one proposal in milliseconds. */
export const COPILOT_ACTION_LIMITS: { readonly open: number; readonly ms: number } = { open: 20, ms: 24 * 3_600_000 };

/** The most characters of the text of a proposed request. The card shows all of it. */
export const ACTION_TEXT_MAX = 8_000;

/** The card of a proposal: what the call does, where, and its changes in plain words. */
export interface CopilotAction {
  readonly id: string;
  /** The path of the procedure, or the name of a change with no procedure. The host has a small set of names, because a metric has them. */
  readonly procedure: string;
  readonly what: string;
  readonly where: string;
  readonly changes: readonly string[];
}

/** The input of `copilot.act`. */
export interface CopilotActInput {
  /** The id of the card. */
  readonly id: string;
  /** True runs the call. False drops the proposal. */
  readonly keep: boolean;
}

/** The result of `copilot.act`. */
export interface CopilotActResult {
  readonly kept: boolean;
  readonly procedure: string;
  /** What the call did, for the card. */
  readonly result: string;
  /** The page of the record that the call made or changed. The project has none, because its page shows the card. */
  readonly url?: string;
}

/** A proposal before it has an id: its card, its call, and the words and the page of its result. */
export interface ActionDraft extends Omit<CopilotAction, "id"> {
  /** The input of the procedure. `id` is the id of the proposal. A procedure that makes a record can use it as its idempotence key. */
  readonly input: (id: string) => Readonly<Record<string, unknown>>;
  readonly done: (value: unknown) => Pick<CopilotActResult, "result" | "url">;
}

/** The person of a press, and the capability of the call. A change with no procedure must hold the two. */
export interface ActionPress {
  readonly principal: Principal | undefined;
  readonly capability?: Capability | undefined;
}

/** A proposal with no procedure: its card, and the change that a Keep makes. */
export interface ChangeDraft extends Omit<CopilotAction, "id"> {
  /** This function makes the change as the person of the press, and gives the words of the result. */
  readonly apply: (press: ActionPress) => Promise<string>;
}

interface Proposal {
  readonly draft: ActionDraft | ChangeDraft;
  readonly at: number;
  /** The Keep that runs or passed. A failure clears it. */
  kept?: Promise<CopilotActResult> | undefined;
  dropped: boolean;
}

/** The open proposals of all the people. */
export class CopilotActions {
  private readonly byPerson = new Map<string, Map<string, Proposal>>();
  private readonly now: () => number;

  constructor(now: () => number = Date.now) {
    this.now = now;
  }

  /** This function keeps a proposal for a person, and gives its card. The oldest proposal of the person leaves when there are too many. */
  propose(person: string, draft: ActionDraft | ChangeDraft): CopilotAction {
    this.prune();
    const mine = this.byPerson.get(person) ?? new Map<string, Proposal>();
    this.byPerson.set(person, mine);
    const id = randomUUID();
    mine.set(id, { draft, at: this.now(), dropped: false });
    for (const old of mine.keys()) {
      if (mine.size <= COPILOT_ACTION_LIMITS.open) break;
      mine.delete(old);
    }
    const { procedure, what, where, changes } = draft;
    return { id, procedure, what, where, changes };
  }

  /** This function gives the procedure of a proposal of a person, or undefined for no such proposal. */
  procedureOf(person: string, id: string): string | undefined {
    this.prune();
    return this.byPerson.get(person)?.get(id)?.draft.procedure;
  }

  /** This function drops a proposal. It runs no procedure. */
  drop(person: string, id: string): CopilotActResult {
    const proposal = this.one(person, id);
    if (proposal.kept !== undefined) throw new CopilotRefusal("you kept this proposal before, so a drop does not undo it");
    proposal.dropped = true;
    return { kept: false, procedure: proposal.draft.procedure, result: "Dropped. Nothing changed." };
  }

  /** This function runs the call of a proposal with `run`, or its change as the person of `press`. Two calls at one time share one run. */
  keep(person: string, id: string, run: (procedure: string, input: Readonly<Record<string, unknown>>) => Promise<unknown>, press: ActionPress): Promise<CopilotActResult> {
    const proposal = this.one(person, id);
    if (proposal.dropped) throw new CopilotRefusal("you dropped this proposal before. Ask the copilot again");
    const { draft } = proposal;
    const start = async (): Promise<CopilotActResult> => {
      if ("apply" in draft) return { kept: true, procedure: draft.procedure, result: await draft.apply(press) };
      return { kept: true, procedure: draft.procedure, ...draft.done(await run(draft.procedure, draft.input(id))) };
    };
    if (proposal.kept !== undefined) return proposal.kept;
    const running = start();
    proposal.kept = running;
    // The failure clears the Keep after the line before, also when `run` throws at once. So a failed Keep always leaves the proposal open.
    running.catch(() => (proposal.kept = undefined));
    return running;
  }

  private one(person: string, id: string): Proposal {
    this.prune();
    const proposal = this.byPerson.get(person)?.get(id);
    if (proposal === undefined) throw new CopilotRefusal("this proposal is not open now. Ask the copilot again", "UNPROCESSABLE_ENTITY");
    return proposal;
  }

  private prune(): void {
    const oldest = this.now() - COPILOT_ACTION_LIMITS.ms;
    for (const [person, mine] of this.byPerson) {
      for (const [id, proposal] of mine) if (proposal.at <= oldest) mine.delete(id);
      if (mine.size === 0) this.byPerson.delete(person);
    }
  }
}

/** A problem that the model gets in the place of a card or of an answer. Its message goes to the model. */
export class CopilotProblem extends Error {
  override readonly name = "CopilotProblem";
}

/** The answer that the model gets for a proposal. */
export const PROPOSED: { readonly proposed: true; readonly note: string } = { proposed: true, note: "Nothing changed. The person sees a card, and only the person keeps or drops it. Do not say that it is done." };

/** The question of a proposal: it keeps the proposal for its person, and puts the card into the stream of the answer. */
export interface ProposalQuestion {
  readonly propose: (draft: ActionDraft | ChangeDraft) => void;
}

/** The parts of a tool that proposes a change. */
export interface ProposalToolOptions<T, Q extends ProposalQuestion> {
  readonly name: string;
  /** What the tool proposes. `proposalTool` adds that the person decides. */
  readonly description: string;
  readonly input: z.ZodType<T>;
  /** This function gives the current question, or throws between two questions. */
  readonly question: () => Q;
  /**
   * This function makes the card and its call. It checks each id against what the person reads, and it throws a `CopilotProblem` for a wrong one.
   * The check of the rights is at the press of Keep, in the procedure.
   */
  readonly draftOf: (value: T, question: Q) => ActionDraft | ChangeDraft | Promise<ActionDraft | ChangeDraft>;
}

/** This function makes a tool that proposes a change. The person gets a card, and the tool changes nothing. */
export function proposalTool<T, Q extends ProposalQuestion>({ name, description, input, question, draftOf }: ProposalToolOptions<T, Q>): CopilotTool {
  return {
    name, description: `${description}. The person gets a card and decides. This tool changes nothing`, input,
    run: async (value) => {
      const now = question();
      const parsed = input.safeParse(value);
      if (!parsed.success) return dataText({ problem: parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join(" ") });
      try {
        now.propose(await draftOf(parsed.data, now));
        return dataText(PROPOSED);
      } catch (error) {
        if (error instanceof CopilotProblem) return dataText({ problem: error.message });
        throw error;
      }
    },
  };
}
