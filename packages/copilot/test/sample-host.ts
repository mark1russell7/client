/**
 * The copilot on the made-up workshop of sample-app.ts, with a scripted model. It is a second host of the package: it has only the wiring.
 */
import type { AnyProcedure, Principal } from "@procedures/client";
import { z } from "zod";
import {
  Copilot, CopilotProblem, copilotProcedures, dataText, ProcedureTools, proposalTool, readTool, turnStep,
  type AiSessionStore, type CopilotEngine, type CopilotEvent, type CopilotFileSource, type CopilotHandoffInput, type CopilotHandoffResult, type CopilotHostEvent, type CopilotOptions, type CopilotQuestion, type CopilotScopes,
  type CopilotTool, type CopilotToolSession,
} from "../src/index.js";
import { fakeEngine, words, type FakeAnswer, type FakeSession } from "../src/testing.js";
import { areaOf, callAs, connectedTools, inArea, isOwner, SampleNoRight, SampleRefusal, Workshop, workshopInterceptor, workshopProcedures, type CallMore, type Note, type PlanScope } from "./sample-app.js";

/** The event of the workshop in the stream of an answer: a list of notes to show. */
export interface ShowNotes extends CopilotHostEvent {
  readonly type: "show";
  readonly notes: readonly { readonly id: string; readonly title: string }[];
}

export type SampleEvent = CopilotEvent<ShowNotes>;
type Question = CopilotQuestion<PlanScope, ShowNotes>;

const wordsOf = (text: string): string[] => text.toLowerCase().match(/[a-z]{4,}/g) ?? [];
const brief = ({ id, title }: Note): { id: string; title: string } => ({ id, title });
/** The page of a plan. */
export const planPath = (id: string): string => `/plans/${id}`;

const PROJECT_SYSTEM = "You help the people of one plan.";
const PERSON_SYSTEM = "You help one person of the workshop.";

/** This function gives the plans of the workshop as the projects of the copilot. */
function planScopes(shop: Workshop, each: boolean): CopilotScopes<PlanScope> {
  return {
    read: (_principal, id) => shop.plan(id),
    idOf: (scope) => scope.plan.id,
    digest: ({ plan, notes }, seen) => {
      seen.add(`plan:${plan.id}`);
      for (const note of notes) seen.add(`note:${note.id}`);
      return dataText({ plan: { id: plan.id, name: plan.name, goal: plan.goal }, notes: notes.map(brief) });
    },
    readable: ({ plan, notes }) => [`plan:${plan.id}`, ...notes.map((note) => `note:${note.id}`)],
    pathOf: planPath,
    // The session of a plan has only the notes that each reader of the plan reads.
    ...(each ? {} : { shared: ({ plan, notes }: PlanScope): PlanScope => ({ plan, notes: notes.filter((note) => plan.readers.every((reader) => note.readers.includes(reader))) }) }),
    hits: ({ notes }, text, memory) => {
      const asked = wordsOf(text);
      const found = notes.filter((note) => asked.some((word) => note.text.toLowerCase().includes(word)));
      for (const note of found) memory.seen.add(`note:${note.id}`);
      return found.map(({ id, title, text: body }) => ({ id, title, text: body }));
    },
  };
}

/** This function gives the tools of a session. The session of a plan has only the reads of the plan. */
function sampleTools(shop: Workshop, reads: ProcedureTools, { owner, memory, question }: CopilotToolSession<PlanScope, ShowNotes>): CopilotTool[] {
  const Id = z.object({ id: z.string() }).strict();
  /** The notes that a session can show: the ones of the plan, or each one that the person reads. */
  const notesOf = (now: Question): readonly Note[] => (owner.kind === "project" ? now.scope()!.notes : now.inView(() => shop.readableNotes()));
  const noteOf = (id: string, now: Question): Note => {
    const note = notesOf(now).find((one) => one.id === id);
    if (note === undefined) throw new CopilotProblem(`there is no note ${id}`);
    memory.seen.add(`note:${id}`);
    return note;
  };
  const planTools = [
    readTool("note", "Read one note", Id, question, ({ id }, now) => {
      const note = notesOf(now).find((one) => one.id === id);
      if (note === undefined) return { problem: `there is no note ${id}` };
      memory.seen.add(`note:${id}`);
      return { id, title: note.title, text: note.text };
    }),
    readTool("search", "Search the notes", z.object({ q: z.string() }).strict(), question, ({ q }, now) => {
      const found = notesOf(now).filter((note) => `${note.title} ${note.text}`.toLowerCase().includes(q.toLowerCase()));
      for (const note of found) memory.seen.add(`note:${note.id}`);
      return { hits: found.map(brief) };
    }),
  ];
  if (owner.kind === "project") return planTools;
  return [
    ...planTools,
    ...reads.tools(question, memory),
    readTool("show_notes", "Show the notes to the person", z.object({}).strict(), question, (_input, now) => {
      const notes = notesOf(now).map(brief);
      now.emit({ type: "show", notes });
      return { shown: notes.length };
    }),
    proposalTool({
      name: "rename_plan", description: "Propose a new name of a plan", question,
      input: z.object({ plan: z.string(), name: z.string().trim().min(1).max(80) }).strict(),
      draftOf: ({ plan: id, name }, now) => {
        const plan = now.inView(() => [...shop.plans.values()].find((one) => one.id === id && shop.reads(one)));
        if (plan === undefined) throw new CopilotProblem(`there is no plan ${id}`);
        return {
          procedure: "plans.rename", what: "Rename a plan", where: plan.name, changes: [`Name: ${plan.name} → ${name}`],
          input: () => ({ id, name }), done: () => ({ result: `The plan has the name ${name}.`, url: planPath(id) }),
        };
      },
    }),
    proposalTool({
      name: "add_note", description: "Propose a new note", question,
      input: z.object({ title: z.string().trim().min(1), text: z.string(), plan: z.string().optional(), marks: z.array(z.object({ word: z.string(), at: z.object({ line: z.number().int() }).strict() }).strict()).optional() }).strict(),
      draftOf: ({ title, text, plan }, now) => {
        if (plan !== undefined && now.inView(() => !shop.plans.has(plan) || !shop.reads(shop.plans.get(plan)!))) throw new CopilotProblem(`there is no plan ${plan}`);
        return {
          procedure: "notes.add", what: "Add a note", where: plan ?? "your notes", changes: [`Title: ${title}`, `Text: ${text}`],
          input: (sendId) => ({ title, text, ...(plan === undefined ? {} : { plan }), sendId }),
          done: (value) => ({ result: "The note is there.", url: `/notes/${(value as { id: string }).id}` }),
        };
      },
    }),
    proposalTool({
      name: "tag_note", description: "Propose a tag of a note", question,
      input: z.object({ note: z.string(), tag: z.string().min(1) }).strict(),
      draftOf: ({ note: id, tag }, now) => {
        const note = noteOf(id, now);
        return {
          procedure: "note tag", what: "Tag a note", where: note.title, changes: [`Tag: ${tag}`],
          // A change with no procedure holds the write rule of the host itself.
          apply: async ({ principal, capability }) => {
            const writes = capability?.effects?.writes;
            if (writes !== undefined && !writes.includes("workshop")) throw new SampleRefusal("this call cannot write the workshop", "FORBIDDEN");
            shop.as(principal, () => shop.note(id)).tags = [...note.tags, tag];
            return `The note has the tag ${tag}.`;
          },
        };
      },
    }),
  ];
}

/** The uploads of the workshop as the files of the copilot. */
function sampleFiles(shop: Workshop): CopilotFileSource {
  return {
    find: (principal, sha256) => (principal === undefined ? undefined : shop.uploads.get(principal.id)?.get(sha256)),
    bytes: async (sha256) => shop.bytes.get(sha256),
  };
}

/** The options of the sample host. */
export interface SampleOptions extends Pick<CopilotOptions<PlanScope, ShowNotes>, "blocks" | "idleMs" | "max" | "now" | "prestartCheck" | "redact" | "scopeMs" | "turnMs"> {
  /** The scripted model. The default answers "Hello." */
  readonly answer?: FakeAnswer | undefined;
  readonly engine?: CopilotEngine | undefined;
  readonly shop?: Workshop | undefined;
  readonly store?: AiSessionStore | undefined;
  /** True gives the session of a plan each note that the person of the question reads. Then only the evidence of a turn holds the rights. */
  readonly eachNote?: boolean | undefined;
}

/** The sample host: its records, its copilot and its procedures. */
export interface SampleHost {
  readonly shop: Workshop;
  readonly copilot: Copilot<PlanScope, ShowNotes>;
  readonly reads: ProcedureTools;
  readonly procedures: readonly AnyProcedure[];
  /** The sessions of the scripted model, the oldest first. */
  readonly sessions: readonly FakeSession[];
  /** This function calls a procedure as a person. */
  readonly call: (name: string, input: unknown, who?: Principal, more?: CallMore) => Promise<unknown>;
  /** This function opens the stream of a question. */
  readonly say: (input: Record<string, unknown>, who?: Principal, more?: CallMore) => Promise<AsyncIterable<SampleEvent>>;
}

/** The fields of `copilot.say` that only the workshop has. */
const FIELDS = { board: z.string().max(80).optional() };

/** This function starts the copilot on the workshop. */
export function sampleHost(options: SampleOptions = {}): SampleHost {
  const { shop = new Workshop(), answer = () => words("Hello."), engine: given, blocks, eachNote = false, ...limits } = options;
  const fake = fakeEngine(answer);
  const ofShop = workshopProcedures(shop);
  const find = (path: string): AnyProcedure | undefined => ofShop.find((one) => one.path.join(".") === path);
  const intercept = workshopInterceptor(shop);
  const viewOf: NonNullable<CopilotOptions["people"]["viewOf"]> = (who) => (run) => shop.as(who, run);
  const people: CopilotOptions["people"] = {
    // The area is a choice of the page, so it is not in the key of the person.
    keyOf: (who) => JSON.stringify([who?.via ?? "app", who?.id ?? ""]),
    nameOf: (who) => who?.id ?? "the workshop",
    isOwner, readsAll: (who) => isOwner(who) && areaOf(who) === undefined,
    choiceOf: areaOf,
    withChoice: (who, area) => (who === undefined || areaOf(who) === area ? who : area === undefined ? { id: who.id, via: who.via } : inArea(who, area)),
    viewOf,
    currentView: () => {
      const { person } = shop.view();
      return (run) => shop.as(person, run);
    },
    // The app itself reads each record.
    outside: (run) => shop.as(undefined, run),
  };
  const reads = new ProcedureTools({
    surface: ["notes.list", "notes.read", "plans.read", "costs.read", "clock.break", "notes.add"],
    byView: new Set(["notes.list"]),
    find, people, interceptors: () => [intercept], connected: (who) => connectedTools(shop, who),
    hidden: (error) => error instanceof SampleNoRight, refused: (error) => error instanceof SampleRefusal,
  });
  const copilot = new Copilot<PlanScope, ShowNotes>({
    ...limits, engine: given ?? fake, people, scopes: planScopes(shop, eachNote), files: sampleFiles(shop), step: turnStep,
    system: ({ kind }) => (kind === "project" ? PROJECT_SYSTEM : PERSON_SYSTEM),
    tools: (session) => sampleTools(shop, reads, session),
    permits: (memory, reader) => reads.permits(memory, reader),
    readable: (_principal, missing, inView) =>
      inView(() => [...missing].filter((id) => {
        const [kind, name = ""] = id.split(/:(.*)/s);
        const record = kind === "plan" ? shop.plans.get(name) : shop.notes.get(name);
        return record !== undefined && shop.reads(record);
      })),
    blocks: blocks ?? (async ({ input }) => (typeof input["board"] === "string" ? [`<board>\n${dataText(input["board"])}\n</board>`] : [])),
    run: (path, input, { principal, capability }) => reads.runAs(path, input, principal, capability),
    refused: (error) => error instanceof SampleRefusal,
    handoff: (input, { principal }) => handoff(shop, find("notes.add")!, input, principal),
  });
  const procedures = [...ofShop, ...copilotProcedures(copilot, { fields: FIELDS, effects: { reads: ["workshop"], actWrites: ["workshop"], handoffWrites: ["workshop"] } })];
  const call: SampleHost["call"] = (name, input, who, more) => callAs(shop, procedures, name, input, who, more);
  return { shop, copilot, reads, procedures, sessions: fake.sessions, call, say: async (input, who, more) => (await call("copilot.say", input, who, more)) as AsyncIterable<SampleEvent> };
}

/** This function writes a sent draft as a note of the plan. The id of the send makes a second send safe. */
async function handoff(shop: Workshop, add: AnyProcedure, { project, title, text, sendId }: CopilotHandoffInput, who: Principal | undefined): Promise<CopilotHandoffResult> {
  const { id, started } = (await callAs(shop, [add], "notes.add", { title, text, plan: project, ...(sendId === undefined ? {} : { sendId }) }, who)) as { id: string; started: boolean };
  return { url: `/notes/${id}`, started, result: started ? "The note is there." : "The note was there before." };
}

/** This function reads a stream to its end. */
export async function all<T>(stream: AsyncIterable<T>): Promise<T[]> {
  const items: T[] = [];
  for await (const item of stream) items.push(item);
  return items;
}

/** This function gives the text of an answer from its events. */
export const answerOf = (events: readonly SampleEvent[]): string => events.flatMap((event) => (event.type === "text" ? [event.text] : [])).join("");

/** This function gives the first event of a type. */
export function eventOf<K extends SampleEvent["type"]>(events: readonly SampleEvent[], type: K): Extract<SampleEvent, { readonly type: K }> {
  const found = events.find((event) => event.type === type);
  if (found === undefined) throw new Error(`no event ${type} in ${events.map((event) => event.type).join(", ")}`);
  return found as Extract<SampleEvent, { readonly type: K }>;
}

/**
 * A scripted model that calls the tools that the question names. Each line `<tool> <json>` of the question runs one tool, and the
 * text of the answer is the results, one in each line. A question with no such line gets "Hello."
 */
export const toolAnswer: FakeAnswer = async function* (text, session) {
  // A message with no blocks is the question only.
  const question = text.split("\n\n").at(-1)!;
  let called = false;
  for (const line of question.split("\n")) {
    const [, name = "", json = ""] = /^([a-z_]+) (\{.*\})$/.exec(line) ?? [];
    const tool = session.tools.get(name);
    if (tool === undefined) continue;
    called = true;
    yield { type: "text", text: `${await tool.run(JSON.parse(json))}\n` };
  }
  if (!called) yield { type: "text", text: "Hello." };
};

/** This function gives the JSON results of `toolAnswer`. */
export const results = (events: readonly SampleEvent[]): Record<string, unknown>[] => answerOf(events).split("\n").filter((line) => line.startsWith("{")).map((line) => JSON.parse(line) as Record<string, unknown>);
