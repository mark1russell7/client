/** The read of one gap of the event loop: which part of it is GC, by kind (roadmap CLI-137). */

/** One gap between two tasks of the event loop. The times are `performance.now()`. */
export interface GapRead {
  readonly start: number;
  readonly end: number;
  /** The time of the handler calls of the slice in the gap. */
  readonly handlersMs: number;
  /** The CPU time of the process, with the helper threads of the GC. */
  readonly cpuMs: number;
  readonly faults: number;
}

/** One GC event. */
export interface GcRead {
  readonly start: number;
  readonly ms: number;
  readonly kind: string;
}

/** One GC pause of the text of `--trace-gc`. */
export interface TracedPause {
  /** The end of the pause, in milliseconds from the start of the isolate. */
  readonly end: number;
  readonly ms: number;
  /** `Scavenge` is a minor GC and `Mark-Compact` is a major GC. */
  readonly kind: "Scavenge" | "Mark-Compact";
}

/** The clock of the isolate starts some milliseconds after `performance.timeOrigin`, or before it. */
const CLOCK_SLACK_MS = 10;

const TRACE_LINE = /^\[\d+:0x[0-9a-f]+\]\s+(\d+) ms: [^\n]*?(Scavenge|Mark-Compact) [^\n]*? MB, (\d+(?:\.\d+)?) \/ \d/;

/** This function reads the GC pauses from the output of a process with `--trace-gc`. Each other line has no effect. */
export function tracedPauses(text: string): readonly TracedPause[] {
  return text.split("\n").flatMap((line) => {
    const [, end, kind, ms] = TRACE_LINE.exec(line) ?? [];
    return end === undefined ? [] : [{ end: Number(end), ms: Number(ms), kind: kind as TracedPause["kind"] }];
  });
}

/**
 * This function gives the longest traced pause that fits in the gap, or undefined. `perf_hooks` of Node.js 24 gave no GC
 * event for some long gaps on CI, so the trace of V8 is the second witness.
 */
export function pauseIn(gap: { readonly start: number; readonly ms: number }, pauses: readonly TracedPause[]): TracedPause | undefined {
  return pauses
    .filter(({ end, ms }) => ms <= gap.ms && end >= gap.start - CLOCK_SLACK_MS && end <= gap.start + gap.ms + CLOCK_SLACK_MS)
    .reduce<TracedPause | undefined>((longest, pause) => (longest !== undefined && longest.ms >= pause.ms ? longest : pause), undefined);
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
  readonly faults: number;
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
  return { start: gap.start, ms, gcMs, restMs: ms - gcMs, gc, handlersMs: gap.handlersMs, cpuMs: gap.cpuMs, faults: gap.faults };
}
