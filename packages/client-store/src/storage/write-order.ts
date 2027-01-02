/**
 * The order of the own writes of a `HybridStorage`.
 *
 * - `SendLanes` lets the direct writes of one id go to the remote one after the other. The writes of different
 *   ids do not wait for each other.
 * - `OpenWrites` holds the last good value of each id with a write that did not end. The undo of a write gives this
 *   value back, and not the value of another write that failed.
 */

/** The ids of a write, or `"*"` for a clear: it touches each id. */
export type WriteIds = readonly string[] | "*";

/** The turn of a write in its lanes. */
export interface SendTurn {
  /** The end of the older writes of the same ids, or undefined when no write is before this one. */
  readonly ready: Promise<unknown> | undefined;
  /** This method ends the turn. The next write of each id can then start. */
  leave(): void;
}

/** The lanes of the direct writes: one lane for each id. A clear waits for each lane, and each lane waits for it. */
export class SendLanes {
  private readonly tails = new Map<string, Promise<void>>();
  private all: Promise<void> | undefined;

  /** This method puts a write at the end of the lanes of its ids. */
  enter(ids: WriteIds): SendTurn {
    const before = new Set<Promise<void>>();
    if (this.all) before.add(this.all);
    if (ids === "*") {
      for (const tail of this.tails.values()) before.add(tail);
    } else {
      for (const id of ids) {
        const tail = this.tails.get(id);
        if (tail) before.add(tail);
      }
    }
    let open!: () => void;
    const turn = new Promise<void>((resolve) => (open = resolve));
    if (ids === "*") this.all = turn;
    else for (const id of ids) this.tails.set(id, turn);
    return {
      ready: before.size > 0 ? Promise.all(before) : undefined,
      leave: () => {
        if (this.all === turn) this.all = undefined;
        if (ids !== "*") for (const id of ids) if (this.tails.get(id) === turn) this.tails.delete(id);
        open();
      },
    };
  }
}

/** The state of an id with a write that did not end. */
interface OpenId<T> {
  /** The writes that hold the id */
  holders: number;
  /** True when `good` is known */
  known: boolean;
  /** The last value that is not the value of an open write or of a failed write: `undefined` for no item */
  good: T | undefined;
  /** The number of the write of `good`, or 0 */
  goodNumber: number;
  /** The writes that did not end, by their number, with their values */
  readonly live: Map<number, T | undefined>;
  /** The numbers of the writes that failed */
  readonly failed: Set<number>;
}

/**
 * The writes that did not end: the remote did not take them, and the queue does not keep them yet. Each write has a
 * number, and a newer write has a larger number.
 */
export class OpenWrites<T> {
  private readonly ids = new Map<string, OpenId<T>>();
  /** The clears that did not end: they hold each id */
  private clears = 0;

  /** True when a write that did not end holds the id. */
  has(id: string): boolean {
    return this.clears > 0 || this.ids.has(id);
  }

  /** True when each write ended. */
  get empty(): boolean {
    return this.clears === 0 && this.ids.size === 0;
  }

  /** This method holds the ids of a write, before the read of the values that the write replaces. */
  hold(ids: WriteIds): void {
    if (ids === "*") this.clears++;
    else for (const id of ids) this.idOf(id).holders++;
  }

  /** This method ends the hold of a write. */
  release(ids: WriteIds): void {
    if (ids === "*") {
      if (--this.clears > 0) return;
      for (const [id, open] of this.ids) if (open.holders === 0) this.ids.delete(id);
      return;
    }
    for (const id of ids) {
      const open = this.ids.get(id);
      if (open && --open.holders === 0 && this.clears === 0) this.ids.delete(id);
    }
  }

  /** This method starts a write of a value. `before` is the value of the id that the storage read for this write. */
  start(number: number, id: string, value: T | undefined, before: T | undefined): void {
    const open = this.idOf(id);
    if (!open.known) {
      open.known = true;
      open.good = before;
    }
    open.live.set(number, value);
  }

  /** This method ends a write that the remote or the queue has. */
  keep(number: number, id: string): void {
    const open = this.ids.get(id);
    if (!open?.live.has(number)) return;
    if (number > open.goodNumber) {
      open.good = open.live.get(number);
      open.goodNumber = number;
    }
    open.live.delete(number);
  }

  /**
   * This method ends a write that failed.
   *
   * @param newest - The number of the newest write of the id, also of a write that this object does not hold
   * @returns The value that the local copy must get, or undefined when a newer write of the id gives the value
   */
  fail(number: number, id: string, newest: number): { readonly value: T | undefined } | undefined {
    const open = this.ids.get(id);
    if (!open?.live.delete(number)) return undefined;
    open.failed.add(number);
    if (open.goodNumber > number || !open.failed.has(newest)) return undefined;
    let last = 0;
    for (const other of open.live.keys()) {
      if (other > number) return undefined;
      last = Math.max(last, other);
    }
    return { value: last > 0 ? open.live.get(last) : open.good };
  }

  /** This method takes a good value of an id from another source: a captured change (with its number), or a sync. */
  note(id: string, value: T | undefined, number?: number): void {
    const open = this.ids.get(id);
    if (!open) return;
    open.known = true;
    open.good = value;
    if (number !== undefined) open.goodNumber = number;
  }

  /** This method takes a captured clear: no id has an item. */
  noteClear(number: number): void {
    for (const id of this.ids.keys()) this.note(id, undefined, number);
  }

  private idOf(id: string): OpenId<T> {
    let open = this.ids.get(id);
    if (!open) {
      open = { holders: 0, known: false, good: undefined, goodNumber: 0, live: new Map(), failed: new Set() };
      this.ids.set(id, open);
    }
    return open;
  }
}
