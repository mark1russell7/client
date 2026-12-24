/**
 * lib.graph procedure (roadmap R44)
 *
 * The dependency graph of the workspace packages (`<root>/packages/*`): one node for each
 * package, and one edge for each dependency with a `workspace:` specifier. The procedure finds
 * the cycles (the strongly connected components, and a package that depends on itself). Without
 * a cycle, it also gives the levels of a build order. It only reads, through `fs.readdir` and
 * `fs.read.json`, so a root of the host confines it as it confines `lib.scan`.
 */

import { stronglyConnectedComponents } from "@mark1russell7/collections/graph";
import { join } from "node:path";
import { buildLeveledDAG, type DAGNode } from "@procedures/dag";
import type { ProcedureContext } from "@procedures/client";
import type { DependencyKind, LibGraphEdge, LibGraphInput, LibGraphNode, LibGraphOutput } from "../../types.js";
import { packagesDir, resolveWorkspaceRoot } from "../../workspace.js";

const KINDS: readonly DependencyKind[] = ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"];

interface PackageJson {
  name?: unknown;
  version?: unknown;
  private?: unknown;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
}

interface FsReaddirOutput {
  entries: Array<{ name: string; type: string }>;
}

/**
 * This function gives the cycles of a graph: each strongly connected component with more than one node, and each
 * node with an edge to itself. Each cycle and the list are in name order. A target that is not in `names` is also a
 * node. The search is `stronglyConnectedComponents` of `@mark1russell7/collections/graph`. It keeps its own stack, so
 * a long chain of edges (the imports of a large source tree) does not overflow the call stack.
 */
export function findCycles(names: readonly string[], edges: ReadonlyMap<string, readonly string[]>): string[][] {
  const targetsOf = (name: string): readonly string[] => edges.get(name) ?? [];
  // A set gives the names that the loop adds too, so the loop finds each node that the names reach
  const nodes = new Set(names);
  for (const name of nodes) for (const target of targetsOf(name)) nodes.add(target);
  return stronglyConnectedComponents(nodes, targetsOf)
    .filter((component) => component.length > 1 || targetsOf(component[0]!).includes(component[0]!))
    .map((component) => component.sort())
    .sort((a, b) => a[0]!.localeCompare(b[0]!));
}

/**
 * The dependency graph of the workspace packages
 */
export async function libGraph(input: LibGraphInput, ctx: ProcedureContext): Promise<LibGraphOutput> {
  const root = resolveWorkspaceRoot(input.rootPath);
  const dir = packagesDir(root);
  const warnings: LibGraphOutput["warnings"] = [];
  const listing = await ctx.client.call<{ path: string }, FsReaddirOutput>(["fs", "readdir"], { path: dir });

  const packages: Array<{ folder: string; manifest: PackageJson }> = [];
  for (const entry of listing.entries.filter((item) => item.type === "directory").sort((a, b) => a.name.localeCompare(b.name))) {
    const path = join(dir, entry.name, "package.json");
    try {
      const { data } = await ctx.client.call<{ path: string }, { data: unknown }>(["fs", "read", "json"], { path });
      const manifest = data as PackageJson;
      if (typeof manifest.name !== "string" || manifest.name.length === 0) {
        warnings.push({ path, issue: "package.json has no name" });
        continue;
      }
      packages.push({ folder: entry.name, manifest });
    } catch (error) {
      warnings.push({ path, issue: `Failed to read package.json: ${error instanceof Error ? error.message : String(error)}` });
    }
  }

  const names = new Set(packages.map((pkg) => pkg.manifest.name as string));
  const nodes: LibGraphNode[] = [];
  const edges: LibGraphEdge[] = [];
  const adjacency = new Map<string, string[]>();
  for (const { folder, manifest } of packages) {
    const name = manifest.name as string;
    const node: LibGraphNode = { name, folder };
    if (typeof manifest.version === "string") node.version = manifest.version;
    if (typeof manifest.private === "boolean") node.private = manifest.private;
    nodes.push(node);
    const targets = new Set<string>();
    for (const kind of KINDS) {
      for (const [dependency, spec] of Object.entries(manifest[kind] ?? {})) {
        if (typeof spec !== "string" || !spec.startsWith("workspace:")) continue;
        if (!names.has(dependency)) {
          warnings.push({ path: join(dir, folder, "package.json"), issue: `${dependency} (${spec}) is not a package of the workspace` });
          continue;
        }
        edges.push({ from: name, to: dependency, kind, spec });
        targets.add(dependency);
      }
    }
    adjacency.set(name, [...targets].sort());
  }
  nodes.sort((a, b) => a.name.localeCompare(b.name));

  const cycles = findCycles(nodes.map((node) => node.name), adjacency);
  const output: LibGraphOutput = { root, nodes, edges, acyclic: cycles.length === 0, cycles, warnings };
  if (cycles.length === 0) {
    const dagNodes = new Map<string, DAGNode>(nodes.map((node) => [node.name, { id: node.name, dependencies: adjacency.get(node.name) ?? [] }]));
    output.levels = buildLeveledDAG(dagNodes).levels.map((level) => level.map((node) => node.id).sort());
  }
  return output;
}
