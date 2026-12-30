/**
 * A simple path query: a small part of JSONPath, without filters and scripts.
 *
 * | Part | Meaning |
 * |---|---|
 * | `$` | The whole value. It is optional at the start. |
 * | `.name` or `name` | The member `name` of an object. A name has letters, digits, `_`, `$` and `-`. |
 * | `["a.b"]` or `['a.b']` | The member with any key. `\` escapes a quote or a backslash. |
 * | `[2]` | The item 2 of an array. `[-1]` is the last item. |
 * | `*` or `[*]` | Each member of an object, or each item of an array. |
 * | `..name`, `..*`, `..[0]` | The same step on the value and on each value in it, at each depth. |
 *
 * A path that names `__proto__`, `constructor` or `prototype` is refused (roadmap R6).
 *
 * A query has a limit of work: `maxSteps`. Each step `..` can multiply the matches, so a short path
 * can ask for more memory than a process has. A query over the limit throws `LIMIT`.
 */

import { DEFAULT_QUERY_STEPS } from "./limits.js";
import { JsonError, PROTOTYPE_KEYS, hasOwn, stepBudget, textSteps, tokensOf, type JsonValue, type Spend, type Trail } from "./value.js";

/** One step of a path. */
export type PathStep =
  | { readonly kind: "key"; readonly key: string; readonly deep: boolean }
  | { readonly kind: "index"; readonly index: number; readonly deep: boolean }
  | { readonly kind: "wildcard"; readonly deep: boolean };

/** One match of a path: its JSON Pointer tokens and its value. */
export interface PathMatch {
  readonly tokens: readonly (string | number)[];
  readonly value: JsonValue;
}

const NAME_CHAR = /[A-Za-z0-9_$\-\u0080-￿]/;

/** This function parses a path query. A bad path throws `INVALID_POINTER`. */
export function parsePath(path: string): PathStep[] {
  const steps: PathStep[] = [];
  const fail = (at: number, message: string): never => {
    throw new JsonError("INVALID_POINTER", `The path ${JSON.stringify(path)} is not valid at character ${at + 1}: ${message}`);
  };
  const key = (name: string, deep: boolean, at: number): PathStep => {
    if (PROTOTYPE_KEYS.has(name)) {
      throw new JsonError("PROTOTYPE_KEY", `The path ${JSON.stringify(path)} has the key "${name}" at character ${at + 1}, which reaches a prototype`);
    }
    return { kind: "key", key: name, deep };
  };
  let i = 0;
  if (path.startsWith("$")) i = 1;
  let first = true;
  while (i < path.length) {
    let deep = false;
    const start = i;
    if (path.startsWith("..", i)) {
      deep = true;
      i += 2;
    } else if (path[i] === ".") {
      i += 1;
    } else if (path[i] !== "[" && !(first && i === 0)) {
      fail(i, 'expected ".", ".." or "["');
    }
    first = false;
    const char = path[i];
    if (char === undefined) fail(i, "the path ends after a dot");
    if (char === "*") {
      steps.push({ kind: "wildcard", deep });
      i += 1;
    } else if (char === "[") {
      if ((path[start] === "." && !deep)) fail(i, 'a "[" does not come after a single "."');
      const close = (from: number): void => {
        if (path[from] !== "]") fail(from, 'expected "]"');
      };
      const inner = path[i + 1];
      if (inner === "*") {
        close(i + 2);
        steps.push({ kind: "wildcard", deep });
        i += 3;
      } else if (inner === '"' || inner === "'") {
        let j = i + 2;
        let name = "";
        while (j < path.length && path[j] !== inner) {
          if (path[j] === "\\") {
            j += 1;
            if (j >= path.length) break;
          }
          name += path[j];
          j += 1;
        }
        if (j >= path.length) fail(i, "the quoted key has no end");
        close(j + 1);
        steps.push(key(name, deep, i));
        i = j + 2;
      } else {
        const match = /^-?(0|[1-9][0-9]*)/.exec(path.slice(i + 1));
        if (!match) fail(i + 1, "expected an index, a quoted key or *");
        close(i + 1 + match![0].length);
        steps.push({ kind: "index", index: Number(match![0]), deep });
        i += match![0].length + 2;
      }
    } else {
      let j = i;
      while (j < path.length && NAME_CHAR.test(path[j]!)) j += 1;
      if (j === i) fail(i, "expected a name, * or [");
      steps.push(key(path.slice(i, j), deep, i));
      i = j;
    }
  }
  return steps;
}

/** The options of a query. */
export interface PathOptions {
  /**
   * The most steps of the query. The default is `DEFAULT_QUERY_STEPS`. Each value that a step of the
   * path reaches is 1 step, and each token of the pointer of a match is 1 step. `Infinity` removes
   * the limit.
   */
  readonly maxSteps?: number | undefined;
}

/** A value that a path reached. It has a link to the value that holds it, and not a copy of the tokens. */
interface Place extends Trail {
  readonly up: Place | undefined;
  readonly value: JsonValue;
  /** The steps to write the tokens of the place. */
  readonly tokenSteps: number;
}

/** The place of a member or an item of a value. */
function placeIn(up: Place, token: string | number, value: JsonValue): Place {
  return { up, token, value, tokenSteps: up.tokenSteps + (typeof token === "string" ? textSteps(token) : 1) };
}

/** This function calls `each` for each member of an object, or each item of an array, in document order. */
function forEachChild(place: Place, each: (child: Place) => void): void {
  const { value } = place;
  if (Array.isArray(value)) {
    for (let index = 0; index < value.length; index++) each(placeIn(place, index, value[index]!));
  } else if (value !== null && typeof value === "object") {
    for (const name of Object.keys(value)) each(placeIn(place, name, value[name]!));
  }
}

/** This function calls `each` for the value and each value in it, at each depth, in document order. It has no recursion. */
function forEachIn(place: Place, spend: Spend, each: (source: Place) => void): void {
  const stack = [place];
  while (stack.length > 0) {
    const current = stack.pop()!;
    each(current);
    const start = stack.length;
    forEachChild(current, (child) => {
      spend(1);
      stack.push(child);
    });
    // The stack gives the last one first, so the children go in from the last one
    for (let low = start, high = stack.length - 1; low < high; low++, high--) [stack[low], stack[high]] = [stack[high]!, stack[low]!];
  }
}

/** This function calls `match` for each value that a step reaches from a place. */
function stepOn(step: PathStep, place: Place, match: (found: Place) => void): void {
  const { value } = place;
  switch (step.kind) {
    case "wildcard":
      forEachChild(place, match);
      break;
    case "key":
      if (value !== null && typeof value === "object" && !Array.isArray(value) && hasOwn(value, step.key)) match(placeIn(place, step.key, value[step.key]!));
      break;
    case "index": {
      if (!Array.isArray(value)) break;
      const index = step.index < 0 ? value.length + step.index : step.index;
      if (index >= 0 && index < value.length) match(placeIn(place, index, value[index]!));
    }
  }
}

/** This function gives the matches of a path in a value, in document order. A query with more work than `maxSteps` throws `LIMIT`. */
export function queryPath(value: JsonValue, path: string, options: PathOptions = {}): PathMatch[] {
  const spend = stepBudget(options.maxSteps, DEFAULT_QUERY_STEPS, "json.query");
  const root: Place = { up: undefined, token: "", value, tokenSteps: 0 };
  let matches: Place[] = [root];
  for (const step of parsePath(path)) {
    const next: Place[] = [];
    const match = (found: Place): void => {
      spend(1);
      next.push(found);
    };
    for (const place of matches) {
      spend(1);
      if (step.deep) forEachIn(place, spend, (source) => stepOn(step, source, match));
      else stepOn(step, place, match);
    }
    matches = next;
  }
  return matches.map((place) => {
    spend(place.tokenSteps);
    return { tokens: tokensOf(place).slice(1), value: place.value };
  });
}
