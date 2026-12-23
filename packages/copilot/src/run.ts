/**
 * The run of a copilot session: the steps of the session as a run document that grows live.
 *
 * - A run has nodes and edges. The session is the outer box. It holds one step for each question,
 *   and a step holds its tool calls. An edge tells that one step led to the next step, or that one tool call led to the next one.
 * - Each text of a step goes through `stepText`: the redactor of the host cuts the secrets first, and then the function cuts the length.
 *   The run keeps only the cut texts.
 * - `seq` increases at each change. A reader that gives the `seq` of its last read gets no document when nothing changed.
 * - `CopilotRuns` keeps the run of the current session of each person, by the key of the broker. A new session starts a new run.
 * - The rights are not here: run-procedures.ts gives a run only to its person and to the owner.
 */
import { truncate } from "@mark1russell7/text/length";
import { CONTEXT_SHAPES, redactSecretShapes, SECRET_SHAPES } from "@mark1russell7/text/redact";
import { COPILOT_MEMORY } from "./broker.js";
import { dataText } from "./tool.js";

/** The most characters of a text of a node. */
export const RUN_HEAD = 2_000;
/** The most steps that a run keeps. An older step leaves the run, and the gaps of the document tell it. */
export const RUN_STEPS_MAX = 60;
/** The most tool calls of one step. */
export const RUN_TOOLS_MAX = 30;
/** The last steps that go to the copilot in the block `<run>`, and the characters of each text there. */
export const RUN_PROMPT_STEPS = 20;
export const RUN_PROMPT_TEXT = 300;
/** The characters of the title of a node. */
const TITLE_MAX = 120;
/** The text after the cut of the secrets that no head shows: a secret at the end of the window can be in two parts. */
const WINDOW_EDGE = 4_000;

/** The kinds of the nodes of a copilot run. */
export type CopilotRunKind = "session" | "step" | "tool";

/** The state of a node. `stopped`: the session ended before the step ended. */
export type CopilotRunState = "running" | "done" | "failed" | "stopped";

/** One text of a node. `more` is true when the text is only the head. */
export interface RunText {
  readonly label: string;
  readonly text: string;
  readonly more: boolean;
}

/** One short fact of a node. */
export interface RunFact {
  readonly label: string;
  readonly value: string;
}

/** One node of a copilot run. */
export interface CopilotRunNode {
  readonly id: string;
  readonly kind: CopilotRunKind;
  readonly parent: string | null;
  readonly title: string;
  readonly state: CopilotRunState;
  readonly at: string;
  readonly end: string | null;
  readonly href: null;
  /** The id of the trace of the question of the step. */
  readonly trace: string | null;
  readonly facts: readonly RunFact[];
  readonly texts: readonly RunText[];
}

/** One edge: `from` led to `to`. */
export interface RunEdge {
  readonly from: string;
  readonly to: string;
}

/** The run document of one copilot session. */
export interface CopilotRunDocument {
  /** The id of the session. */
  readonly id: string;
  /** The number of the last change. */
  readonly seq: number;
  readonly nodes: readonly CopilotRunNode[];
  readonly edges: readonly RunEdge[];
  /** What the document does not have, in words for the reader. */
  readonly gaps: readonly string[];
}

/** A redactor gives a text with no secret. A host can also cut its private addresses. */
export type Redactor = (text: string) => string;

/** This function cuts each token of a known form, and each value with the name of a secret. It is the default redactor of a run. */
export const redactRunText: Redactor = (text) => redactSecretShapes(text, { shapes: [...SECRET_SHAPES, ...CONTEXT_SHAPES] });

/**
 * This function gives a text that went through the redactor, with `max` characters or fewer.
 * The cut of the secrets comes first, on a window that is longer than the result. Thus no part of a secret stays at the end of the result.
 */
export function stepText(raw: string, max: number = RUN_HEAD, redact: Redactor = redactRunText): { readonly text: string; readonly more: boolean } {
  const size = Math.max(max * 10, WINDOW_EDGE * 2);
  const windowed = raw.length > size;
  const safe = redact(windowed ? raw.slice(0, size) : raw);
  const limit = windowed ? Math.max(0, Math.min(max, safe.length - WINDOW_EDGE)) : max;
  return safe.length <= limit && !windowed ? { text: safe, more: false } : { text: safe.slice(0, limit), more: true };
}

const inputText = (input: unknown): string => {
  try {
    return typeof input === "string" ? input : (JSON.stringify(input) ?? "");
  } catch {
    return String(input);
  }
};

interface ToolRecord {
  readonly id: string;
  readonly name: string;
  readonly at: string;
  readonly input: RunText[];
  state: CopilotRunState;
  end: string | null;
  texts: RunText[];
}

interface StepRecord {
  readonly n: number;
  readonly id: string;
  readonly title: string;
  readonly at: string;
  readonly trace: string | null;
  readonly question: RunText[];
  readonly tools: ToolRecord[];
  /** The tool calls that the step did not keep. */
  dropped: number;
  /** The raw text of the answer, up to the window of `stepText`. */
  said: string;
  state: CopilotRunState;
  end: string | null;
  error: RunText[];
}

/** The steps of one copilot session. */
export class CopilotRun {
  /** The id of the session. */
  readonly id: string;
  readonly at: string;
  private change = 0;
  private count = 0;
  private readonly steps: StepRecord[] = [];
  private readonly redact: Redactor;

  constructor(id: string, at: string, redact: Redactor = redactRunText) {
    this.id = id;
    this.at = at;
    this.redact = redact;
  }

  private text(label: string, raw: string): RunText[] {
    return raw.trim() === "" ? [] : [{ label, ...stepText(raw, RUN_HEAD, this.redact) }];
  }

  private title(raw: string): string {
    return truncate(stepText(raw.replace(/\s+/g, " ").trim(), TITLE_MAX * 2, this.redact).text, TITLE_MAX);
  }

  /** The number of the last change. */
  get seq(): number {
    return this.change;
  }

  /** The number of the steps of the session, also of the steps that left the run. */
  get total(): number {
    return this.count;
  }

  /** This function adds the step of a question, and gives its number. */
  ask(question: string, trace: string | null, at: string): number {
    const n = (this.count += 1);
    this.steps.push({ n, id: `step-${n}`, title: this.title(question), at, trace, question: this.text("Question", question), tools: [], dropped: 0, said: "", state: "running", end: null, error: [] });
    this.steps.splice(0, Math.max(0, this.steps.length - RUN_STEPS_MAX));
    this.change += 1;
    return n;
  }

  /** This function adds a tool call to a step, and gives the id of its node. A step that ended or left the run takes no call, and gives undefined. */
  tool(step: number, name: string, input: unknown, at: string): string | undefined {
    const one = this.step(step);
    if (one === undefined || one.state !== "running") return undefined;
    if (one.tools.length >= RUN_TOOLS_MAX) {
      one.dropped += 1;
      this.change += 1;
      return undefined;
    }
    const id = `${one.id}.tool-${one.tools.length + one.dropped + 1}`;
    one.tools.push({ id, name: truncate(name, TITLE_MAX), at, input: this.text("Input", inputText(input)), state: "running", end: null, texts: [] });
    this.change += 1;
    return id;
  }

  /** This function ends a tool call with its result or its error. */
  toolEnd(id: string, outcome: { readonly result: string } | { readonly error: string }, at: string): void {
    const tool = this.steps.flatMap((one) => one.tools).find((one) => one.id === id);
    if (tool === undefined || tool.state !== "running") return;
    tool.state = "error" in outcome ? "failed" : "done";
    tool.end = at;
    tool.texts = "error" in outcome ? this.text("Error", outcome.error) : this.text("Result", outcome.result);
    this.change += 1;
  }

  /** This function adds a part of the answer of a step. The document shows the answer at the end of the step. */
  answer(step: number, part: string): void {
    const one = this.step(step);
    if (one === undefined || one.state !== "running") return;
    const room = Math.max(RUN_HEAD * 10, WINDOW_EDGE * 2) + 1 - one.said.length;
    if (room > 0) one.said += part.slice(0, room);
  }

  /** This function ends a step. Each tool call that still runs ends with the same state. A second end has no effect. */
  end(step: number, state: Exclude<CopilotRunState, "running">, at: string, error?: string): void {
    const one = this.step(step);
    if (one === undefined || one.state !== "running") return;
    one.state = state;
    one.end = at;
    one.error = error === undefined ? [] : this.text("Error", error);
    for (const tool of one.tools) {
      if (tool.state !== "running") continue;
      tool.state = state === "done" ? "stopped" : state;
      tool.end = at;
    }
    this.change += 1;
  }

  /** This function ends each step that runs, for the end of the session. */
  stop(at: string): void {
    for (const one of this.steps) if (one.state === "running") this.end(one.n, "stopped", at, "The session ended before the step ended.");
  }

  /** This function gives the run document. */
  document(): CopilotRunDocument {
    const kept = this.steps;
    const last = kept.at(-1);
    const session: CopilotRunNode = {
      id: "session", kind: "session", parent: null, title: "Copilot session", state: last?.state === "running" ? "running" : "done", at: this.at, end: null, href: null, trace: null,
      facts: [{ label: "Steps", value: String(this.count) }], texts: [],
    };
    const nodes: CopilotRunNode[] = [session];
    const edges: RunEdge[] = [];
    kept.forEach((one, i) => {
      const answer = one.end === null ? [] : this.text("Answer", one.said);
      const facts = [{ label: "Tool calls", value: String(one.tools.length + one.dropped) }];
      nodes.push({ id: one.id, kind: "step", parent: session.id, title: one.title, state: one.state, at: one.at, end: one.end, href: null, trace: one.trace, facts, texts: [...one.question, ...answer, ...one.error] });
      if (i > 0) edges.push({ from: kept[i - 1]!.id, to: one.id });
      one.tools.forEach((tool, j) => {
        nodes.push({ id: tool.id, kind: "tool", parent: one.id, title: tool.name, state: tool.state, at: tool.at, end: tool.end, href: null, trace: one.trace, facts: [], texts: [...tool.input, ...tool.texts] });
        if (j > 0) edges.push({ from: one.tools[j - 1]!.id, to: tool.id });
      });
    });
    const gaps: string[] = [];
    const first = kept[0];
    if (first !== undefined && first.n > 1) gaps.push(`The run keeps the last ${RUN_STEPS_MAX} steps. Steps 1 to ${first.n - 1} left it.`);
    const dropped = kept.reduce((sum, one) => sum + one.dropped, 0);
    if (dropped > 0) gaps.push(`A step keeps ${RUN_TOOLS_MAX} tool calls. ${dropped} more tool calls are not in the run.`);
    return { id: this.id, seq: this.change, nodes, edges, gaps };
  }

  private step(n: number): StepRecord | undefined {
    return this.steps.find((one) => one.n === n);
  }
}

/**
 * This function writes the open run for the copilot, as data for the block `<run>`: the last steps with their tool calls, and the edges.
 * It leaves out the step `skip`, which is the question that the copilot answers.
 */
export function runDigest(run: CopilotRunDocument, skip?: string): string {
  const steps = run.nodes.filter((node) => node.kind === "step" && node.id !== skip).slice(-RUN_PROMPT_STEPS);
  const ids = new Set(steps.map((node) => node.id));
  const short = (texts: readonly RunText[]): Record<string, string> => Object.fromEntries(texts.map((one) => [one.label.toLowerCase(), truncate(one.text, RUN_PROMPT_TEXT)]));
  const nodes = run.nodes
    .filter((node) => ids.has(node.id) || (node.parent !== null && ids.has(node.parent)))
    .map((node) => ({ id: node.id, kind: node.kind, parent: node.parent, title: node.title, state: node.state, at: node.at, ...short(node.texts) }));
  const kept = new Set(nodes.map((node) => node.id));
  return steps.length === 0 ? "" : dataText({ nodes, edges: run.edges.filter((edge) => kept.has(edge.from) && kept.has(edge.to)), gaps: run.gaps });
}

/** One run in the list of the owner: the key of the person, the name, and the size of the run. */
export interface CopilotRunEntry {
  readonly person: string;
  readonly name: string;
  readonly id: string;
  readonly steps: number;
  readonly seq: number;
  readonly at: string;
}

/** This function gives the name of a person from the key of the broker. For a key that is a JSON array, the name is its last part. */
export function nameOfKey(key: string): string {
  try {
    const parts = JSON.parse(key) as unknown;
    return Array.isArray(parts) ? String(parts.at(-1) ?? key) : key;
  } catch {
    return key;
  }
}

/** The runs of the current sessions of all the people, by the key of the broker. */
export class CopilotRuns {
  private readonly runs = new Map<string, { run: CopilotRun; usedAt: number }>();
  private readonly people: number;
  private readonly redact: Redactor;

  constructor(people: number = COPILOT_MEMORY.people, redact: Redactor = redactRunText) {
    this.people = people;
    this.redact = redact;
  }

  /** This function gives the run of the session `id` of a person. A new session replaces the run of the session before it. */
  start(key: string, id: string, at: string, now: number): CopilotRun {
    const kept = this.runs.get(key);
    if (kept !== undefined && kept.run.id === id) {
      kept.usedAt = now;
      return kept.run;
    }
    kept?.run.stop(at);
    this.runs.delete(key);
    if (this.runs.size >= this.people) {
      const oldest = [...this.runs].sort(([, a], [, b]) => a.usedAt - b.usedAt)[0];
      if (oldest !== undefined) this.runs.delete(oldest[0]);
    }
    const run = new CopilotRun(id, at, this.redact);
    this.runs.set(key, { run, usedAt: now });
    return run;
  }

  /** This function gives the run of a person, or undefined. */
  get(key: string): CopilotRun | undefined {
    return this.runs.get(key)?.run;
  }

  /** This function gives each run, the newest first. Only the owner reads this list. */
  list(): CopilotRunEntry[] {
    return [...this.runs]
      .sort(([, a], [, b]) => b.usedAt - a.usedAt)
      .map(([person, { run }]) => ({ person, name: nameOfKey(person), id: run.id, steps: run.total, seq: run.seq, at: run.at }));
  }
}
