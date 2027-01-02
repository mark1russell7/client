/**
 * The growth of the heap between two snapshots of one process, in two parts: the objects of the
 * program, and the records of the engine (compiled code, shapes, lists and tables of weak references).
 *
 * A leak is in the first part. The second part also grows while a program runs, because V8
 * compiles hot functions again and keeps a list of the code that depends on each shape. V8 gives
 * those lists more room when they are full. That growth ends when the code is stable.
 *
 * `process.memoryUsage().heapUsed` adds the two parts, so it cannot tell a leak from the engine.
 */

/** The parts of a heap snapshot file of V8 that this module reads. */
export interface HeapSnapshot {
  readonly snapshot: {
    readonly meta: { readonly node_fields: readonly string[]; readonly node_types: readonly unknown[]; readonly edge_fields: readonly string[] };
  };
  readonly nodes: readonly number[];
  /** The edges of the first node, then the edges of the second node, and so on. */
  readonly edges: readonly number[];
  readonly strings: readonly string[];
}

/** The size of each class of nodes, in bytes. The key is its type and its name, with a line break between them. */
export type HeapSizes = Map<string, number>;

/** The type that `heapSizes` gives to a table of the engine. */
const ENGINE_TABLE = "engine table";

/** The types of the nodes that the engine makes for itself. */
const ENGINE_TYPES: ReadonlySet<string> = new Set(["code", "hidden", "object shape", ENGINE_TABLE]);

/**
 * The type and the name of the nodes whose arrays with no name are tables of the engine. The room of such a table follows
 * the number of objects that wait for a garbage collection, so it grows and shrinks with no leak.
 *
 * - The list of the roots holds the caches of V8, for example the texts of numbers.
 * - A `FinalizationRegistry` holds a table of its keys. undici registers each request in one, and Node.js registers each
 *   signal of `AbortSignal.any` in one. Each of the two had from 16 kB to 131 kB in the same runs on Node.js 24.
 *   Registrations that stay are still in the growth of the objects: 50,000 of them for one living target gave 42 bytes or
 *   more for each one on Node.js 26, without the table.
 * - An entry of a `WeakMap` or a `WeakSet` stays only while its key stays, and the key is in the objects of the program.
 */
const ENGINE_HOLDERS: ReadonlySet<string> = new Set(["synthetic (Strong root list)", "object FinalizationRegistry", "object WeakMap", "object WeakSet"]);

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
export function heapSizes({ snapshot, nodes, edges, strings }: HeapSnapshot): HeapSizes {
  const fields = snapshot.meta.node_fields;
  const [type, name, size, edgeCount] = ["type", "name", "self_size", "edge_count"].map((field) => fields.indexOf(field)) as [number, number, number, number];
  const edgeFields = snapshot.meta.edge_fields;
  const target = edgeFields.indexOf("to_node");
  if (Math.min(type, name, size, edgeCount, target) < 0) throw new Error("the heap snapshot has no type, name, self_size, edge_count or to_node field");
  const types = snapshot.meta.node_types[type] as readonly string[];
  const engineTables = new Set<number>();
  for (let at = 0, edge = 0; at < nodes.length; at += fields.length) {
    const end = edge + nodes[at + edgeCount]! * edgeFields.length;
    if (ENGINE_HOLDERS.has(`${types[nodes[at + type]!]} ${strings[nodes[at + name]!]}`)) {
      for (let to = edge + target; to < end; to += edgeFields.length) {
        const node = edges[to]!;
        // An array that holds the elements or the properties of an object has a name
        if (types[nodes[node + type]!] === "array" && strings[nodes[node + name]!] === "") engineTables.add(node);
      }
    }
    edge = end;
  }
  const sizes: HeapSizes = new Map();
  for (let at = 0; at < nodes.length; at += fields.length) {
    const key = `${engineTables.has(at) ? ENGINE_TABLE : types[nodes[at + type]!]}\n${strings[nodes[at + name]!]!.slice(0, 80)}`;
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
