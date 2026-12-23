/**
 * The growth of the heap between two snapshots of one process, in two parts: the objects of the
 * program, and the records of the engine (compiled code, shapes, lists of weak references).
 *
 * A leak is in the first part. The second part also grows while a program runs, because V8
 * compiles hot functions again and keeps a list of the code that depends on each shape. V8 gives
 * those lists more room when they are full. That growth ends when the code is stable.
 *
 * `process.memoryUsage().heapUsed` adds the two parts, so it cannot tell a leak from the engine.
 */

/** The parts of a heap snapshot file of V8 that this module reads. */
export interface HeapSnapshot {
  readonly snapshot: { readonly meta: { readonly node_fields: readonly string[]; readonly node_types: readonly unknown[] } };
  readonly nodes: readonly number[];
  readonly strings: readonly string[];
}

/** The size of each class of nodes, in bytes. The key is its type and its name, with a line break between them. */
export type HeapSizes = Map<string, number>;

/** The types of the nodes that the engine makes for itself. */
const ENGINE_TYPES: ReadonlySet<string> = new Set(["code", "hidden", "object shape"]);

/** The growth of the heap between two snapshots, in bytes. */
export interface HeapGrowth {
  /** The growth of the objects of the program: objects, arrays, closures, texts and native memory. */
  readonly objects: number;
  /** The growth of the records of the engine. */
  readonly engine: number;
  /** The classes that grew most, the largest first. */
  readonly top: ReadonlyArray<{ readonly name: string; readonly bytes: number; readonly engine: boolean }>;
}

/** This function gives the size of each class of a snapshot. The snapshot itself can then go away: it is large. */
export function heapSizes({ snapshot, nodes, strings }: HeapSnapshot): HeapSizes {
  const fields = snapshot.meta.node_fields;
  const [type, name, size] = ["type", "name", "self_size"].map((field) => fields.indexOf(field)) as [number, number, number];
  if (type < 0 || name < 0 || size < 0) throw new Error("the heap snapshot has no type, name or self_size field");
  const types = snapshot.meta.node_types[type] as readonly string[];
  const sizes: HeapSizes = new Map();
  for (let at = 0; at < nodes.length; at += fields.length) {
    const key = `${types[nodes[at + type]!]}\n${strings[nodes[at + name]!]!.slice(0, 80)}`;
    sizes.set(key, (sizes.get(key) ?? 0) + nodes[at + size]!);
  }
  return sizes;
}

/** This function gives the growth of the heap from `before` to `after`, with its `limit` largest classes. */
export function heapGrowth(before: HeapSizes, after: HeapSizes, limit = 10): HeapGrowth {
  const sizes = new Map(after);
  for (const [key, bytes] of before) sizes.set(key, (sizes.get(key) ?? 0) - bytes);
  const classes = [...sizes].map(([key, bytes]) => {
    const [type, name] = key.split("\n") as [string, string];
    return { name: `${type} ${name}`, bytes, engine: ENGINE_TYPES.has(type) };
  });
  const sum = (engine: boolean): number => classes.reduce((total, entry) => (entry.engine === engine ? total + entry.bytes : total), 0);
  return { objects: sum(false), engine: sum(true), top: classes.filter(({ bytes }) => bytes > 0).sort((a, b) => b.bytes - a.bytes).slice(0, limit) };
}
