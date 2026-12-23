/** The read of one gap of the event loop: which part of it is GC, by kind (roadmap CLI-137). */

/** One gap between two tasks of the event loop. The times are `performance.now()`. */
export interface GapRead {
  readonly start: number;
  readonly end: number;
  /** The time of the handler calls of the slice in the gap. */
  readonly handlersMs: number;
  /** The CPU time of the process, with the helper threads of the GC. */
  readonly cpuMs: number;
  /** The CPU time of the main thread. When it is much less than the gap, the main thread waited. */
  readonly mainCpuMs: number;
  readonly faults: number;
}

/** One GC event. */
export interface GcRead {
  readonly start: number;
  readonly ms: number;
  readonly kind: string;
}

/** The parts of one gap. */
export interface GapSteps {
  readonly start: number;
  readonly ms: number;
  /** The GC time in the gap. An event that only overlaps the gap counts with its part in the gap. */
  readonly gcMs: number;
  /** The gap less its GC time. */
  readonly restMs: number;
  /** For each kind, the time in the gap and the count of the events. */
  readonly gc: Readonly<Record<string, { readonly ms: number; readonly count: number }>>;
  readonly handlersMs: number;
  readonly cpuMs: number;
  readonly mainCpuMs: number;
  readonly faults: number;
}

/** One complete event (`ph: "X"`) of the trace events of V8. The times are microseconds of the monotonic clock. */
export interface TraceEvent {
  readonly name: string;
  readonly ph: string;
  readonly pid: number;
  readonly tid: number;
  readonly ts: number;
  readonly dur?: number;
}

/** The phases of V8 in one gap. A phase can contain another phase, so their times do not add up to the gap. */
export interface GapPhases {
  /** The part of the gap in which the main thread is in a phase of V8. The rest is JavaScript, Node.js or a wait. */
  readonly mainMs: number;
  /** The longest phases of the main thread, by name. */
  readonly main: Readonly<Record<string, number>>;
  /** The longest phases of the helper threads, by name: the part of the gap in which one helper or more is in the phase. */
  readonly helpers: Readonly<Record<string, number>>;
}

/** This function gives the time that the spans cover together. */
function covered(spans: ReadonlyArray<readonly [start: number, end: number]>): number {
  let sum = 0;
  let last = Number.NEGATIVE_INFINITY;
  for (const [start, end] of [...spans].sort((a, b) => a[0] - b[0])) {
    sum += Math.max(0, end - Math.max(start, last));
    last = Math.max(last, end);
  }
  return sum;
}

/** This function gives the phases of V8 in a gap. `origin` is the monotonic time of `performance.now() === 0` in milliseconds. */
export function phasesIn(gap: { readonly start: number; readonly ms: number }, events: readonly TraceEvent[], origin: number, most = 4): GapPhases {
  const from = gap.start + origin;
  const to = from + gap.ms;
  const all: Array<readonly [number, number]> = [];
  const main = new Map<string, Array<readonly [number, number]>>();
  const helpers = new Map<string, Array<readonly [number, number]>>();
  for (const { name, ph, pid, tid, ts, dur = 0 } of events) {
    const span = [Math.max(ts / 1000, from), Math.min((ts + dur) / 1000, to)] as const;
    if (ph !== "X" || span[1] <= span[0]) continue;
    // On Linux, the id of the main thread is the id of the process
    if (tid === pid) all.push(span);
    const names = tid === pid ? main : helpers;
    const spans = names.get(name);
    if (spans === undefined) names.set(name, [span]);
    else spans.push(span);
  }
  const longest = (names: ReadonlyMap<string, ReadonlyArray<readonly [number, number]>>): Record<string, number> =>
    Object.fromEntries([...names].map(([name, spans]) => [name, covered(spans)] as const).sort((a, b) => b[1] - a[1]).slice(0, most));
  return { mainMs: covered(all), main: longest(main), helpers: longest(helpers) };
}

/**
 * This function gives the parts of a gap. V8 can report a GC event inside another one, for example a weak callback in a
 * major GC. `gcMs` counts such a time once.
 */
export function gapSteps(gap: GapRead, events: readonly GcRead[]): GapSteps {
  const gc: Record<string, { ms: number; count: number }> = {};
  let gcMs = 0;
  let covered = gap.start;
  for (const event of [...events].sort((a, b) => a.start - b.start)) {
    const start = Math.max(event.start, gap.start);
    const end = Math.min(event.start + event.ms, gap.end);
    if (end <= start) continue;
    const kind = (gc[event.kind] ??= { ms: 0, count: 0 });
    kind.ms += end - start;
    kind.count += 1;
    gcMs += Math.max(0, end - Math.max(start, covered));
    covered = Math.max(covered, end);
  }
  const ms = gap.end - gap.start;
  return { start: gap.start, ms, gcMs, restMs: ms - gcMs, gc, handlersMs: gap.handlersMs, cpuMs: gap.cpuMs, mainCpuMs: gap.mainCpuMs, faults: gap.faults };
}
