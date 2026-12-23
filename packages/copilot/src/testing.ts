/**
 * A scripted engine for the tests of a host of the copilot. It runs no model and no process.
 */
import type { CopilotEngine, EngineEvent, EngineFile } from "./broker.js";
import type { CopilotTool } from "./tool.js";

/** One session of the fake engine: the questions that came, its tools, and its stop. */
export interface FakeSession {
  readonly asked: string[];
  /** The image and PDF files of each question, in the order of the questions. */
  readonly files: (readonly EngineFile[])[];
  readonly tools: ReadonlyMap<string, CopilotTool>;
  stopped: boolean;
  /** This function ends the session as a process that ends by itself. */
  readonly crash: () => void;
}

/** The answer of the fake model to one message. */
export type FakeAnswer = (text: string, session: FakeSession) => AsyncIterable<EngineEvent>;

/** This function gives a fake engine with its sessions, the oldest first. */
export function fakeEngine(answer: FakeAnswer): CopilotEngine & { readonly sessions: FakeSession[] } {
  const sessions: FakeSession[] = [];
  return {
    sessions,
    start: async ({ tools }) => {
      let end: () => void = () => undefined;
      const ended = new Promise<void>((resolve) => (end = resolve));
      const session: FakeSession = { asked: [], files: [], tools: new Map(tools.map((tool) => [tool.name, tool])), stopped: false, crash: end };
      sessions.push(session);
      return {
        ended,
        ask: (text, files = []) => {
          session.asked.push(text);
          session.files.push(files);
          return stopWith(answer(text, session), ended);
        },
        stop: async () => {
          session.stopped = true;
          end();
        },
      };
    },
  };
}

/** The end of a session ends its answer with an error, as the process of the real engine does. */
async function* stopWith(events: AsyncIterable<EngineEvent>, ended: Promise<void>): AsyncGenerator<EngineEvent, void, undefined> {
  const iterator = events[Symbol.asyncIterator]();
  const over = ended.then(() => "over" as const);
  for (;;) {
    const step = await Promise.race([iterator.next(), over]);
    if (step === "over") throw new Error("the session ended");
    if (step.done === true) return;
    yield step.value;
  }
}

/** A gate that a test opens. */
export function gate(): { readonly opened: Promise<void>; readonly open: () => void } {
  let open: () => void = () => undefined;
  const opened = new Promise<void>((resolve) => (open = resolve));
  return { opened, open };
}

/** This function gives an answer of some text parts. */
export async function* words(...parts: readonly string[]): AsyncGenerator<EngineEvent, void, undefined> {
  for (const text of parts) yield { type: "text", text };
}

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * This function gives a fake engine whose process needs `bootMs` to start, as the CLI of a model.
 * The start ends at once, as the start of the real engine does. Each answer waits for the end of the start, then `modelMs`, and then
 * it gives `text`. Thus the first question of a new session waits `bootMs + modelMs`, and a question after the start waits `modelMs`.
 */
export function bootingEngine(bootMs: number, modelMs: number, text = "The first words."): CopilotEngine & { readonly sessions: FakeSession[] } {
  const booted = new WeakMap<FakeSession, Promise<void>>();
  const engine = fakeEngine(async function* (_text, session) {
    await booted.get(session);
    await sleep(modelMs);
    yield { type: "text", text };
  });
  return {
    sessions: engine.sessions,
    start: async (options) => {
      const session = await engine.start(options);
      booted.set(engine.sessions.at(-1)!, sleep(bootMs));
      return session;
    },
  };
}
