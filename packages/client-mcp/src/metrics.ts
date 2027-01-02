/**
 * The metrics of this package: the ends of the sessions, the refusals of the HTTP endpoint, and the
 * tasks of the stores. The program registers the meter provider. With no provider, each call is a
 * no-op.
 */

import { metrics, type Attributes, type Counter, type MeterProvider, type UpDownCounter } from "@opentelemetry/api";

/** The name of the meter. */
const METER = "@procedures/mcp-server";

/** The names of the metrics, each with its unit and its description. */
const METRICS = {
  sessionEnds: { name: "procedures.mcp.sessions.ended", unit: "{session}", description: "The sessions that ended, by the reason in mcp.session.end" },
  refusals: { name: "procedures.mcp.refusals", unit: "{request}", description: "The requests that the HTTP endpoint refused, by the code in error.type" },
  taskRefusals: { name: "procedures.mcp.tasks.refused", unit: "{task}", description: "The tasks and the results that a store refused, by the code in error.type" },
  tasksStored: { name: "procedures.mcp.tasks.stored", unit: "{task}", description: "The tasks in the stores of the process" },
  tasksRunning: { name: "procedures.mcp.tasks.running", unit: "{task}", description: "The tasks whose work runs" },
} as const;

/** The instruments of one meter provider. */
type Instruments = Readonly<Record<"sessionEnds" | "refusals" | "taskRefusals", Counter> & Record<"tasksStored" | "tasksRunning", UpDownCounter>>;

/** The instruments by provider, because a program can register its provider after the first call. */
const known = new WeakMap<MeterProvider, Instruments>();

/** This function gives the instruments of the current provider of the program. */
function instruments(provider: MeterProvider = metrics.getMeterProvider()): Instruments {
  let found = known.get(provider);
  if (found === undefined) {
    const meter = provider.getMeter(METER);
    const counter = ({ name, ...options }: (typeof METRICS)[keyof typeof METRICS]): Counter => meter.createCounter(name, options);
    const level = ({ name, ...options }: (typeof METRICS)[keyof typeof METRICS]): UpDownCounter => meter.createUpDownCounter(name, options);
    found = {
      sessionEnds: counter(METRICS.sessionEnds),
      refusals: counter(METRICS.refusals),
      taskRefusals: counter(METRICS.taskRefusals),
      tasksStored: level(METRICS.tasksStored),
      tasksRunning: level(METRICS.tasksRunning),
    };
    known.set(provider, found);
  }
  return found;
}

/** This function counts one end of a session, or one refusal. */
export function count(metric: "sessionEnds" | "refusals" | "taskRefusals", attributes: Attributes): void {
  instruments()[metric].add(1, attributes);
}

/**
 * The levels of one task store. Each store adds only its change, so the sum of the stores of a
 * process is correct. A new provider gets the full level of the store.
 */
export class TaskLevels {
  private provider: MeterProvider | undefined;
  private stored = 0;
  private running = 0;

  /** This method takes the current counts of the store. */
  set(stored: number, running: number): void {
    const provider = metrics.getMeterProvider();
    if (provider !== this.provider) {
      this.provider = provider;
      this.stored = 0;
      this.running = 0;
    }
    const { tasksStored, tasksRunning } = instruments(provider);
    if (stored !== this.stored) tasksStored.add(stored - this.stored);
    if (running !== this.running) tasksRunning.add(running - this.running);
    this.stored = stored;
    this.running = running;
  }
}
