/** The implementation of the fixture `forms.d.ts`. */

import type { Clock, Report, RunOptions, WatchOptions } from "./forms.js";

/** The generators that ended, so a test sees that the loader closed them. */
export const ended: string[] = [];
/** The options that `run()` got. */
export const seen: (RunOptions | undefined)[] = [];

export function faultOf(error: unknown): { readonly kind: string; readonly code: string | null } {
  if (!(error instanceof Error)) return { kind: "none", code: null };
  const { code } = error as Error & { readonly code?: string };
  return { kind: error.name, code: code ?? null };
}

export function reportOf(label: string): Report {
  const cause = Object.assign(new TypeError("the inner fault"), { code: "ENOENT", errno: -2 });
  return { label, fault: Object.assign(new Error("the outer fault", { cause }), { headers: { authorization: "a value to hide" } }) };
}

export function rootMessage(error: Error): string {
  return error.cause instanceof Error ? rootMessage(error.cause) : error.message;
}

export function* upTo(limit: number): Generator<number, void> {
  try {
    for (let value = 0; value < limit; value += 1) yield value;
  } finally {
    ended.push("upTo");
  }
}

export async function* laterUpTo(limit: number): AsyncGenerator<number> {
  for (let value = 0; value < limit; value += 1) yield await Promise.resolve(value);
}

export function* steps(limit: number): Generator<number, number> {
  let total = 0;
  for (let value = 0; value < limit; value += 1) yield (total += value);
  return total;
}

export function run(total: number, options?: RunOptions): string {
  seen.push(options);
  options?.onDone?.(total);
  return `${options?.label ?? "run"} ${total}`;
}

export function watch(options: WatchOptions): number {
  const { clock }: { readonly clock: Clock } = options;
  return clock.now();
}

export function size(value: string | readonly unknown[]): number {
  return value.length;
}

export function has(target: object, name: PropertyKey): boolean {
  return name in target;
}
