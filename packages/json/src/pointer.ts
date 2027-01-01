/**
 * JSON Pointer (RFC 6901): the parse, and the value at a pointer.
 *
 * A pointer is `""` (the whole value) or a list of reference tokens, each after a `/`. In a token,
 * `~1` is `/` and `~0` is `~`. A pointer in the URI fragment form (`#/a/b`) is accepted too. A
 * pointer that names `__proto__`, `constructor` or `prototype` is refused (roadmap R6).
 */

import { parsePointer as readPointerText } from "@mark1russell7/optional/read";
import { hasOwn, JsonError, PROTOTYPE_KEYS, type JsonValue } from "./value.js";

/** This function gives the reference tokens of a pointer. A bad pointer throws `INVALID_POINTER`. */
export function parsePointer(pointer: string, label = "pointer"): string[] {
  const text = pointer.startsWith("#") ? decodeFragment(pointer.slice(1), label, pointer) : pointer;
  if (text !== "" && !text.startsWith("/")) {
    throw new JsonError("INVALID_POINTER", `The ${label} is not a JSON Pointer: it must be "" or start with "/"`, { pointer });
  }
  const tokens = readPointerText(text);
  if (tokens === undefined) {
    const index = text.slice(1).split("/").findIndex((token) => /~(?![01])/.test(token));
    throw new JsonError("INVALID_POINTER", `The ${label} has a "~" that is not "~0" or "~1" in token ${index}`, { pointer, text: text.slice(1).split("/")[index] });
  }
  const index = tokens.findIndex((token) => PROTOTYPE_KEYS.has(token));
  if (index >= 0) throw new JsonError("PROTOTYPE_KEY", `The ${label} reaches a prototype with token ${index}`, { pointer, key: tokens[index] });
  return [...tokens];
}

/** This function decodes the percent escapes of a pointer in the URI fragment form, before the split into tokens (RFC 6901, section 6). */
function decodeFragment(text: string, label: string, pointer: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    const raw = text.replace(/^\//, "").split("/");
    const index = raw.findIndex((token) => {
      try {
        return decodeURIComponent(token) === undefined;
      } catch {
        return true;
      }
    });
    throw new JsonError("INVALID_POINTER", `The ${label} has a bad percent escape in token ${index}`, { pointer, text: raw[index] });
  }
}

/** The index of an array token (`0`, or a digit 1 to 9 and more digits), or undefined. */
export function arrayIndex(token: string): number | undefined {
  return /^(0|[1-9][0-9]*)$/.test(token) ? Number(token) : undefined;
}

/** The result of a look-up: found, with the value, or not found. */
export type Lookup = { readonly found: true; readonly value: JsonValue } | { readonly found: false };

/** This function gives the value at the tokens of a pointer. Only own keys of an object count. */
export function lookup(value: JsonValue, tokens: readonly string[]): Lookup {
  let current: JsonValue = value;
  for (const token of tokens) {
    if (Array.isArray(current)) {
      const index = arrayIndex(token);
      if (index === undefined || index >= current.length) return { found: false };
      current = current[index]!;
    } else if (current !== null && typeof current === "object") {
      if (!hasOwn(current, token)) return { found: false };
      current = current[token]!;
    } else {
      return { found: false };
    }
  }
  return { found: true, value: current };
}
