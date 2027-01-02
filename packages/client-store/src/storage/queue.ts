/**
 * The queue of `HybridStorage` and the store that keeps it (roadmap R28).
 *
 * A write that waits for the remote is a `QueuedOperation`. The storage keeps the queue in
 * memory and writes each change to a `QueueStore` before it acknowledges the write. A new storage
 * with the same store loads the queue again, so a write that waits survives a restart.
 *
 * - `MemoryQueueStore` keeps the queue in memory. It is the default. A new storage that gets the
 *   same instance loads its queue, so the tests can simulate a restart.
 * - `FileQueueStore` keeps the queue in a JSON Lines file. It is in `@procedures/store/file-queue`,
 *   because it uses `node:fs`. The root of the package stays usable in a browser.
 * - `IndexedDbQueueStore` keeps the queue in IndexedDB, for a browser (roadmap R45). It is in
 *   `@procedures/store/indexeddb`, and it implements the four methods of `QueueStore` on one
 *   object store.
 */

/** A write that waits in the queue for the remote. Each field is JSON. */
export interface QueuedOperation {
  /** The kind of the write. */
  type: "set" | "delete" | "setBatch" | "deleteBatch" | "clear";
  /**
   * The arguments of the write: `{ id, value }` for set, `{ id }` for delete,
   * `{ items: [[id, value]] }` for setBatch, `{ ids }` for deleteBatch, `{}` for clear.
   */
  data: unknown;
  /** The time of the write, in milliseconds since 1970. */
  timestamp: number;
  /**
   * The remote version that the write changed, for each id with a known version. `null`: the
   * remote had no item. Only a storage with `versionOf` writes it. A conflict test after a restart
   * reads it.
   */
  base?: Array<[string, string | null]>;
  /**
   * The remote value at the version of `base`, for each id with a known value (roadmap CLI-109). `null`: the remote had
   * no item. Only a storage with `versionOf` and the policy `merge` writes it, and `mergeFn` gets it as the base of a
   * three-way merge. An operation from before this field loads, and its merge gets no base.
   */
  baseValues?: Array<[string, unknown]>;
}

/**
 * The store that keeps the queue of a `HybridStorage` (roadmap R28). The storage calls the
 * methods one at a time, in the order of the changes.
 */
export interface QueueStore {
  /** This method gives the operations that the store holds, the oldest first. */
  load(): Promise<QueuedOperation[]>;
  /** This method adds an operation at the end. */
  append(operation: QueuedOperation): Promise<void>;
  /** This method puts these operations in the place of all operations. */
  replace(operations: QueuedOperation[]): Promise<void>;
  /** This method removes all operations. */
  clear(): Promise<void>;
}

/** A queue store in memory: the default. Its queue lives as long as the instance. */
export class MemoryQueueStore implements QueueStore {
  private operations: QueuedOperation[] = [];

  load(): Promise<QueuedOperation[]> {
    return Promise.resolve(this.operations.slice());
  }

  append(operation: QueuedOperation): Promise<void> {
    this.operations.push(operation);
    return Promise.resolve();
  }

  replace(operations: QueuedOperation[]): Promise<void> {
    this.operations = operations.slice();
    return Promise.resolve();
  }

  clear(): Promise<void> {
    this.operations = [];
    return Promise.resolve();
  }

  /** The number of operations that the store holds. */
  get size(): number {
    return this.operations.length;
  }
}

/**
 * The ids that an operation changes ("*" for clear). An item can have the id "*" too: `touches` tells if an operation
 * changes an id, and the type of the operation tells if it is a clear.
 */
export function idsOf(op: QueuedOperation): string[] {
  const data = op.data as { id?: string; ids?: string[]; items?: Array<[string, unknown]> };
  switch (op.type) {
    case "set":
    case "delete":
      return data.id === undefined ? [] : [data.id];
    case "setBatch":
      return (data.items ?? []).map(([id]) => id);
    case "deleteBatch":
      return data.ids ?? [];
    case "clear":
      return ["*"];
  }
}

/** True when an operation changes an id. A clear changes each id. */
export function touches(op: QueuedOperation, id: string): boolean {
  return op.type === "clear" || idsOf(op).includes(id);
}

/** The base versions and the base values of an operation for the ids that pass `keep`. An empty list goes away. */
function basesFor(op: QueuedOperation, keep: (id: string) => boolean): Pick<QueuedOperation, "base" | "baseValues"> {
  const base = op.base?.filter(([id]) => keep(id)) ?? [];
  const baseValues = op.baseValues?.filter(([id]) => keep(id)) ?? [];
  return { ...(base.length > 0 && { base }), ...(baseValues.length > 0 && { baseValues }) };
}

/**
 * The operation without the id, its base version and its base value, or undefined when nothing stays. A clear cannot
 * lose an id: it stays as it is.
 */
export function withoutId(op: QueuedOperation, id: string): QueuedOperation | undefined {
  const data = op.data as { id?: string; ids?: string[]; items?: Array<[string, unknown]> };
  const bases = (): Pick<QueuedOperation, "base" | "baseValues"> => basesFor(op, (other) => other !== id);
  switch (op.type) {
    case "set":
    case "delete":
      return data.id === id ? undefined : op;
    case "setBatch": {
      const items = (data.items ?? []).filter(([itemId]) => itemId !== id);
      return items.length === 0 ? undefined : { type: op.type, data: { items }, timestamp: op.timestamp, ...bases() };
    }
    case "deleteBatch": {
      const ids = (data.ids ?? []).filter((other) => other !== id);
      return ids.length === 0 ? undefined : { type: op.type, data: { ids }, timestamp: op.timestamp, ...bases() };
    }
    case "clear":
      return op;
  }
}

/**
 * The operations of one id each that a batch holds, in its order, with the base version of each id (roadmap CLI-108).
 * A set, a delete and a clear give an array of the operation itself.
 */
export function singlesOf(op: QueuedOperation): QueuedOperation[] {
  const data = op.data as { ids?: string[]; items?: Array<[string, unknown]> };
  const bases = new Map(op.base?.map((base) => [base[0], base]));
  const baseValues = new Map(op.baseValues?.map((value) => [value[0], value]));
  const baseOf = (id: string): Pick<QueuedOperation, "base" | "baseValues"> => {
    const base = bases.get(id);
    const value = baseValues.get(id);
    return { ...(base !== undefined && { base: [base] }), ...(value !== undefined && { baseValues: [value] }) };
  };
  switch (op.type) {
    case "setBatch":
      return (data.items ?? []).map(([id, value]) => ({ type: "set", data: { id, value }, timestamp: op.timestamp, ...baseOf(id) }));
    case "deleteBatch":
      return (data.ids ?? []).map((id) => ({ type: "delete", data: { id }, timestamp: op.timestamp, ...baseOf(id) }));
    default:
      return [op];
  }
}

/**
 * This function cuts a batch into batches of consecutive ids within the caps, in its order, with the base version of
 * each id (roadmap CLI-121). The size of a chunk is the UTF-8 bytes of the JSON texts of its entries with the commas
 * between them. An entry over `maxBytes` goes in a chunk alone. A set, a delete and a clear give an array of the operation itself.
 */
export function chunksOf(op: QueuedOperation, maxItems: number, maxBytes: number): QueuedOperation[] {
  if (op.type !== "setBatch" && op.type !== "deleteBatch") return [op];
  const data = op.data as { ids?: string[]; items?: Array<[string, unknown]> };
  const entries: Array<string | [string, unknown]> = op.type === "setBatch" ? (data.items ?? []) : (data.ids ?? []);
  const groups: Array<Array<string | [string, unknown]>> = [];
  let group: Array<string | [string, unknown]> = [];
  let bytes = 0;
  for (const entry of entries) {
    const size = jsonBytes(entry);
    if (group.length > 0 && (group.length + 1 > maxItems || bytes + 1 + size > maxBytes)) {
      groups.push(group);
      group = [];
      bytes = 0;
    }
    // The comma between two entries is one byte
    bytes += size + (group.length > 0 ? 1 : 0);
    group.push(entry);
  }
  if (group.length > 0) groups.push(group);
  if (groups.length <= 1) return [op];
  return groups.map((chunk) => {
    const ids = new Set(chunk.map((entry) => (typeof entry === "string" ? entry : entry[0])));
    return {
      type: op.type,
      data: op.type === "setBatch" ? { items: chunk as Array<[string, unknown]> } : { ids: chunk as string[] },
      timestamp: op.timestamp,
      ...basesFor(op, (id) => ids.has(id)),
    };
  });
}

const encoder = new TextEncoder();

/** The number of the UTF-8 bytes of the JSON text of a value. A value without a JSON text has 0. */
export function jsonBytes(value: unknown): number {
  let text: string | undefined;
  try {
    text = JSON.stringify(value) as string | undefined;
  } catch {
    // For example a BigInt: a transport of its own can send it
  }
  return text === undefined ? 0 : encoder.encode(text).byteLength;
}

/** True when a value is a list of pairs with a string first. A pair without a second value is a pair with no value. */
function isPairs(value: unknown, second: (item: unknown) => boolean = () => true): boolean {
  return Array.isArray(value) && value.every((pair: unknown) => Array.isArray(pair) && typeof pair[0] === "string" && second(pair[1]));
}

/** True when the data of an operation has the fields of its type. JSON drops an undefined `value`, so a set can lack it. */
function hasDataOf(type: unknown, data: { id?: unknown; ids?: unknown; items?: unknown }): boolean {
  switch (type) {
    case "set":
    case "delete":
      return typeof data.id === "string";
    case "setBatch":
      return isPairs(data.items);
    case "deleteBatch":
      return Array.isArray(data.ids) && data.ids.every((id) => typeof id === "string");
    case "clear":
      return true;
    default:
      return false;
  }
}

/** True when a value is a queued operation with the data of its type. A loaded file can hold anything. */
export function isQueuedOperation(value: unknown): value is QueuedOperation {
  if (typeof value !== "object" || value === null) return false;
  const { type, data, timestamp, base, baseValues } = value as Partial<Record<keyof QueuedOperation, unknown>>;
  return (
    typeof timestamp === "number" &&
    typeof data === "object" && data !== null &&
    hasDataOf(type, data) &&
    (base === undefined || isPairs(base, (version) => version === null || typeof version === "string")) &&
    (baseValues === undefined || isPairs(baseValues))
  );
}
