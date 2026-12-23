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

/** The parts of one gap. */
export interface GapSteps {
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
  return { ms, gcMs, restMs: ms - gcMs, gc, handlersMs: gap.handlersMs, cpuMs: gap.cpuMs, faults: gap.faults };
}
