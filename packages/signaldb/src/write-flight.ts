/**
 * One write of a `SignalDbStorage` that runs: its steps, their results, and the events that the
 * collection sends for them.
 *
 * SignalDB 1 sends the event of a change in the call. SignalDB 2 sends it after the persistence has the
 * item, and the app can write during that time. So the storage cannot tell its events from the events of
 * the app by the time. The flight compares each event with the items of its steps.
 */

import type { StorageChangeEvent } from "@procedures/collections";
import { valuesEqual } from "@procedures/collections";
import { isPlainObject, type SignalDbItem } from "./codec.js";

/** One call on the collection, and the change that the observers get for it. */
export interface FlightStep<T> {
  readonly change: StorageChangeEvent<T>;
  /** The item that a `set` writes */
  readonly item?: SignalDbItem;
  /** The call: it gives the number of the changed items (0: no change), or the id of a new item */
  run(): unknown;
}

/** True for a promise, also of another realm. */
function isThenable(value: unknown): value is PromiseLike<unknown> {
  return typeof value === "object" && value !== null && typeof (value as { then?: unknown }).then === "function";
}

/** One write of the storage that runs. */
export class WriteFlight<T> {
  /** The changes of the app that came after the change of this write on the same id */
  readonly held: Array<StorageChangeEvent<T>> = [];
  private readonly steps: ReadonlyArray<FlightStep<T>>;
  /** The steps whose event did not come yet, by id */
  private readonly expected = new Map<string, Array<FlightStep<T>>>();
  /** The ids for which the event of a step came */
  private readonly landed = new Set<string>();
  private readonly clears: boolean;
  private readonly changed: boolean[];
  private readonly pending: Array<PromiseLike<void>> = [];
  private failure: { readonly error: unknown } | undefined;
  /** True during the synchronous part of the calls */
  private starting = false;

  constructor(steps: ReadonlyArray<FlightStep<T>>) {
    this.steps = steps;
    this.changed = steps.map(() => false);
    this.clears = steps.some((step) => step.change.type === "clear");
    for (const step of steps) {
      if (step.change.type === "clear") continue;
      const list = this.expected.get(step.change.id);
      if (list) list.push(step);
      else this.expected.set(step.change.id, [step]);
    }
  }

  /** True when a call gave a promise. */
  get waits(): boolean {
    return this.pending.length > 0;
  }

  /**
   * This method starts each step, in order. A step that throws stops the next steps. It does not throw:
   * `Collection.batch()` of SignalDB 1 does not end its batch when the callback throws.
   *
   * @returns The end of the steps, for the batch of SignalDB 2. The value is undefined when no step waits.
   */
  start(): Promise<unknown> | undefined {
    this.starting = true;
    try {
      for (const [index, step] of this.steps.entries()) {
        const result = step.run();
        if (!isThenable(result)) {
          this.changed[index] = result !== 0;
          continue;
        }
        this.pending.push(
          result.then(
            (value) => void (this.changed[index] = value !== 0),
            (error: unknown) => void (this.failure ??= { error }),
          ),
        );
      }
    } catch (error) {
      this.failure ??= { error };
    } finally {
      this.starting = false;
    }
    return this.waits ? this.settled() : undefined;
  }

  /** The end of each step that gave a promise. It does not reject: refer to `check()`. */
  async settled(): Promise<void> {
    await Promise.all(this.pending);
  }

  /** This method throws the first error of the steps. */
  check(): void {
    if (this.failure) throw this.failure.error;
  }

  /** The changes of the steps that changed the collection, in the order of the steps. */
  changes(): Array<StorageChangeEvent<T>> {
    return this.steps.filter((_, index) => this.changed[index]).map((step) => step.change);
  }

  /** True when an event of the collection is the event of a step. Each step has one event. */
  owns(type: "set" | "delete", item: unknown): boolean {
    if (this.clears) return type === "delete";
    if (!isPlainObject(item) || typeof item["id"] !== "string") return false;
    const steps = this.expected.get(item["id"]);
    const index = steps?.findIndex((step) => step.change.type === type && (type === "delete" || valuesEqual(step.item, item))) ?? -1;
    if (index < 0) return false;
    steps!.splice(index, 1);
    this.landed.add(item["id"]);
    return true;
  }

  /**
   * This method keeps a change of the app until the observers have the batch of this write, when the
   * change came after the write. Thus the observers get the changes of one id in their order.
   *
   * @returns False when the change is not later than the write: the observers get it at once
   */
  hold(change: StorageChangeEvent<T>): boolean {
    if (!this.starting && !this.clears && !(change.type !== "clear" && this.landed.has(change.id))) return false;
    this.held.push(change);
    return true;
  }
}
