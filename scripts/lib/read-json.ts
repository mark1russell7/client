// Typed reads of JSON values for the release scripts: the record check, and the check of a
// package manifest. The scripts read package.json files and the replies of npm and GitHub with them.

import { readFileSync } from "node:fs";
import type { Manifest } from "./workspace.ts";

/** The fields of a manifest that map a package name to a range. */
const DEPENDENCY_FIELDS = ["dependencies", "peerDependencies", "optionalDependencies"] as const;

/**
 * This function tells if a JSON value is an object: not null and not an array.
 *
 * This is a local copy of the record check of the area "optional values". When the planned entry
 * `/read` of `@mark1russell7/optional` is on npm, the scripts import its record check, and this
 * function goes away.
 */
export function isJsonObject(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** This function tells if a JSON value is an object whose values are all strings. */
function isStringMap(value: unknown): value is Readonly<Record<string, string>> {
  return isJsonObject(value) && Object.values(value).every((item) => typeof item === "string");
}

/** This function gives the first field of a manifest with a wrong type, or undefined when each field that the scripts read has its type. */
function manifestProblem(value: unknown): string | undefined {
  if (!isJsonObject(value)) return "the file is not a JSON object";
  for (const field of ["name", "version"]) {
    if (value[field] !== undefined && typeof value[field] !== "string") return `${field} is not a string`;
  }
  if (value.private !== undefined && typeof value.private !== "boolean") return "private is not a boolean";
  if (value.exports !== undefined && typeof value.exports !== "string" && !isJsonObject(value.exports)) return "exports is not a string or an object";
  const sideEffects = value.sideEffects;
  if (sideEffects !== undefined && typeof sideEffects !== "boolean" && !(Array.isArray(sideEffects) && sideEffects.every((item) => typeof item === "string"))) {
    return "sideEffects is not a boolean or a list of strings";
  }
  if (value.bin !== undefined && typeof value.bin !== "string" && !isStringMap(value.bin)) return "bin is not a string or a map of strings";
  for (const field of DEPENDENCY_FIELDS) {
    if (value[field] !== undefined && !isStringMap(value[field])) return `${field} is not a map of strings`;
  }
  return undefined;
}

/** This function tells if a JSON value is a manifest: each field that the scripts read has its type. */
function isManifest(value: unknown): value is Manifest {
  return manifestProblem(value) === undefined;
}

/** This function reads a `package.json` file. It throws when the file is not a manifest. */
export function readManifest(file: string): Manifest {
  const value: unknown = JSON.parse(readFileSync(file, "utf8"));
  if (!isManifest(value)) throw new Error(`${file} is not a package manifest: ${manifestProblem(value)}.`);
  return value;
}
