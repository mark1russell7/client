/**
 * The records of a small made-up app, and its procedures: a workshop with plans and notes.
 *
 * - Each note and each plan has its readers. A plan shows a reader only the notes that the reader reads. The owner reads all of them.
 * - An area of the page narrows the view of a person, as a choice of a page does.
 * - Each read asks for the view of a call (`AsyncLocalStorage`). A read outside a view throws, so a read of the copilot with no view of a
 *   person fails its test.
 */
import { AsyncLocalStorage } from "node:async_hooks";
import { trace } from "@opentelemetry/api";
import { createProcedure, invokeProcedure, zodAdapter, type AnyProcedure, type Capability, type Interceptor, type Principal, type ProcedureContext } from "@procedures/client";
import { z } from "zod";

/** The people of the workshop. The names are made up. */
export const OWNER: Principal = { id: "owner", via: "sample" };
export const PAT: Principal = { id: "pat", via: "sample" };
export const KIM: Principal = { id: "kim", via: "sample" };

/** This function gives a person with an area of the page. */
export const inArea = (who: Principal, area: string): Principal => ({ ...who, claims: { area } });
export const areaOf = (who: Principal | undefined): string | undefined => who?.claims?.["area"] as string | undefined;
/** The owner, and the app itself, read each record. */
export const isOwner = (who: Principal | undefined): boolean => who === undefined || who.id === OWNER.id;

export interface Note {
  readonly id: string;
  readonly title: string;
  text: string;
  /** The people who read the note, with the owner. */
  readers: readonly string[];
  readonly area: string;
  readonly plan?: string | undefined;
  readonly by: string;
  tags: readonly string[];
}

export interface Plan {
  readonly id: string;
  name: string;
  readonly goal: string;
  readers: readonly string[];
  readonly area: string;
}

/** What one reader reads of a plan at one time. */
export interface PlanScope {
  readonly plan: Plan;
  readonly notes: readonly Note[];
}

/** The answer of a rule of the workshop. */
export class SampleRefusal extends Error {
  override readonly name: string = "SampleRefusal";
  readonly code: string;
  readonly retryable = false;

  constructor(message: string, code = "UNPROCESSABLE_ENTITY") {
    super(message);
    this.code = code;
  }
}

/** The refusal of a call that the person cannot make. Its words name the path, so the copilot must not give them to the model. */
export class SampleNoRight extends SampleRefusal {
  override readonly name = "SampleNoRight";

  constructor(path: string) {
    super(`only the owner calls ${path}`, "FORBIDDEN");
  }
}

/** The view of a call: the person whose records it reads. `undefined` as the person is the app itself. */
interface View {
  readonly person: Principal | undefined;
}

export type NewNote = Partial<Omit<Note, "id">> & { readonly title: string };

/** The records of the workshop. */
export class Workshop {
  readonly notes = new Map<string, Note>();
  readonly plans = new Map<string, Plan>();
  /** The note of each send, so a second send with the same id writes nothing. */
  readonly sends = new Map<string, string>();
  /** The uploads of each person to the copilot. */
  readonly uploads = new Map<string, Map<string, { readonly name: string; readonly size: number; readonly sha256: string }>>();
  readonly bytes = new Map<string, Uint8Array>();
  /** The people whose connected tool has a grant. */
  readonly granted = new Set<string>();
  /** True while the list of the grants gives a fault. */
  grantsFail = false;
  /** The paths that the procedures of the workshop ran, in their order. */
  readonly ran: string[] = [];
  /** The id of the trace of each run, in the same order. */
  readonly traces: (string | undefined)[] = [];
  /** The people who only read the workshop at this time. */
  readonly onlyRead = new Set<string>();
  private readonly views = new AsyncLocalStorage<View>();
  private made = 0;

  /** This function runs a read in the view of a person. */
  as<T>(person: Principal | undefined, run: () => T): T {
    return this.views.run({ person }, run);
  }

  /** This function gives the view of the call that runs at this time, or fails outside each view. */
  view(): View {
    const view = this.views.getStore();
    if (view === undefined) throw new Error("a read outside the view of a person");
    return view;
  }

  addNote(note: NewNote): string {
    const id = `note-${String(++this.made).padStart(4, "0")}`;
    this.notes.set(id, { text: note.title, readers: [], area: "wood", by: OWNER.id, tags: [], ...note, id });
    return id;
  }

  addPlan(plan: Partial<Omit<Plan, "id">> & { readonly name: string }): string {
    const id = `plan-${String(++this.made).padStart(4, "0")}`;
    this.plans.set(id, { goal: "", readers: [], area: "wood", ...plan, id });
    return id;
  }

  /** This function tells if the person of the view reads a record. */
  reads(record: Pick<Note | Plan, "readers" | "area">): boolean {
    const { person } = this.view();
    const area = areaOf(person);
    return (area === undefined || record.area === area) && (isOwner(person) || record.readers.includes(person!.id));
  }

  note(id: string): Note {
    const note = this.notes.get(id);
    if (note === undefined || !this.reads(note)) throw new SampleRefusal(`there is no note ${id}`);
    return note;
  }

  readableNotes(plan?: string): Note[] {
    return [...this.notes.values()].filter((note) => (plan === undefined || note.plan === plan) && this.reads(note));
  }

  plan(id: string): PlanScope {
    const plan = this.plans.get(id);
    if (plan === undefined || !this.reads(plan)) throw new SampleRefusal(`there is no plan ${id}`);
    return { plan, notes: this.readableNotes(id) };
  }

  /** This function keeps a file of a person, as the upload of a page does. */
  upload(person: Principal, name: string, sha256: string, data: Uint8Array): void {
    const mine = this.uploads.get(person.id) ?? new Map();
    this.uploads.set(person.id, mine);
    mine.set(sha256, { name, size: data.length, sha256 });
    this.bytes.set(sha256, data);
  }
}

/** The mark of a procedure that only the owner calls. */
const OWNER_ONLY = { owner: true };

/** This function makes the procedures of the workshop. */
export function workshopProcedures(shop: Workshop): AnyProcedure[] {
  const make = <T>(path: string, writes: readonly string[], input: z.ZodType<T>, description: string, run: (input: T, ctx: ProcedureContext) => unknown, more: Record<string, unknown> = {}): AnyProcedure =>
    createProcedure()
      .path(path.split("."))
      .input(zodAdapter<T>(input))
      .output(zodAdapter<unknown>(z.unknown()))
      .meta({ description, effects: { reads: ["workshop"], writes: [...writes], destructive: false }, ...more })
      .handler(async (value: T, ctx: ProcedureContext) => {
        shop.ran.push(path);
        shop.traces.push(trace.getActiveSpan()?.spanContext().traceId);
        return run(value, ctx);
      })
      .build() as AnyProcedure;
  const Id = z.object({ id: z.string() }).strict();
  const brief = ({ id, title, area }: Note): unknown => ({ id, title, area });
  return [
    make("notes.list", [], z.object({ plan: z.string().optional() }).strict(), "The notes that you read", ({ plan }) => ({ notes: shop.readableNotes(plan).map(brief) })),
    make("notes.read", [], Id, "One note", ({ id }) => ({ ...shop.note(id) })),
    make("plans.read", [], Id, "One plan with its notes", ({ id }) => {
      const { plan, notes } = shop.plan(id);
      return { id: plan.id, name: plan.name, goal: plan.goal, notes: notes.map(brief) };
    }),
    make("costs.read", [], z.object({}).strict(), "The costs of the workshop, for the owner", () => ({ total: "COSTWORD" }), OWNER_ONLY),
    make("clock.break", [], z.object({}).strict(), "A read that always fails", () => {
      throw new Error("the clock has a FAULTWORD");
    }),
    make("notes.add", ["workshop"], z.object({ title: z.string().min(1), text: z.string(), plan: z.string().optional(), sendId: z.string().optional() }).strict(), "Add a note", ({ title, text, plan, sendId }, ctx) => {
      const before = sendId === undefined ? undefined : shop.sends.get(sendId);
      if (before !== undefined) return { id: before, started: false };
      const at = plan === undefined ? undefined : shop.plan(plan).plan;
      const by = ctx.principal?.id ?? OWNER.id;
      const id = shop.addNote({ title, text, plan, by, readers: at?.readers ?? [by], ...(at === undefined ? {} : { area: at.area }) });
      if (sendId !== undefined) shop.sends.set(sendId, id);
      return { id, started: true };
    }),
    make("plans.rename", ["workshop"], z.object({ id: z.string(), name: z.string().min(1) }).strict(), "Rename a plan", ({ id, name }) => {
      shop.plan(id).plan.name = name;
      return { id, name };
    }),
    make("plans.close", ["workshop"], Id, "Close a plan, for the owner", ({ id }) => ({ id }), OWNER_ONLY),
  ];
}

/** This function gives the tools that a person connected, at the time of the call: a read of a parts shop, and a write that the copilot must not run. */
export function connectedTools(shop: Workshop, who: Principal | undefined): AnyProcedure[] {
  if (shop.grantsFail) throw new Error("the grants are not there");
  if (who === undefined || !shop.granted.has(who.id)) return [];
  const tool = (name: string, writes: readonly string[]): AnyProcedure =>
    createProcedure()
      .path(["parts", name])
      .input(zodAdapter<{ q?: string | undefined }>(z.object({ q: z.string().optional() }).strict()))
      .output(zodAdapter<unknown>(z.unknown()))
      .meta({ description: `The parts shop: ${name}`, effects: { reads: ["parts"], writes: [...writes], destructive: false } })
      .handler(async ({ q }: { q?: string | undefined }) => ({ id: "part-1", name: `PARTWORD ${q ?? ""} of ${shop.view().person?.id ?? "no person"}` }))
      .build() as AnyProcedure;
  return [tool("search", []), tool("order", ["parts"])];
}

/** The interceptor of the workshop: it refuses the calls of the owner to another person, and sets the view of the caller. */
export function workshopInterceptor(shop: Workshop): Interceptor {
  return (invocation, next) => {
    const { principal, procedure } = invocation;
    if ((procedure.metadata as { owner?: boolean }).owner === true && !isOwner(principal)) throw new SampleNoRight(procedure.path.join("."));
    // A Keep is a call of the copilot, so the right of the write is at the procedure of the card.
    const { writes = [] } = (procedure.metadata as { effects?: { writes?: readonly string[] } }).effects ?? {};
    if (principal !== undefined && shop.onlyRead.has(principal.id) && writes.length > 0 && procedure.path[0] !== "copilot") throw new SampleRefusal("you only read this workshop", "FORBIDDEN");
    return shop.as(principal, () => next());
  };
}

/** The options of one call of a test. */
export interface CallMore {
  readonly capability?: Capability | undefined;
  readonly signal?: AbortSignal | undefined;
}

/** This function runs a procedure as a person, through the interceptor. A stream goes to the test, so the test can read one event at a time. */
export async function callAs(shop: Workshop, procedures: readonly AnyProcedure[], name: string, input: unknown, who: Principal | undefined, { capability, signal }: CallMore = {}): Promise<unknown> {
  const procedure = procedures.find((one) => one.path.join(".") === name);
  if (procedure === undefined) throw new Error(`no procedure ${name}`);
  // The call ends when the test leaves the stream, or when the test aborts `signal`, as a transport does when its reader goes.
  const leave = new AbortController();
  const signals = signal === undefined ? leave.signal : AbortSignal.any([leave.signal, signal]);
  const output = await invokeProcedure(procedure, input, {
    interceptors: [workshopInterceptor(shop)], signal: signals, ...(who === undefined ? {} : { principal: who }), ...(capability === undefined ? {} : { capability }),
  });
  if (output.kind === "value") return output.value;
  const { items } = output;
  return {
    [Symbol.asyncIterator]: () => ({
      next: () => items.next(),
      return: () => {
        leave.abort();
        return items.return();
      },
    }),
  };
}
