/**
 * JSON Manifest Generator
 *
 * Generates JSON manifests from procedure definitions
 * for runtime discovery and visualization.
 */

import type { ProcedureInfo } from "../types.js";

/**
 * JSON manifest structure
 */
export interface ProcedureManifest {
  /** Manifest version */
  version: string;
  /** Generation timestamp */
  generatedAt: string;
  /** All procedures */
  procedures: ProcedureInfo[];
}

/** The options of a manifest. */
export interface ManifestOptions {
  /**
   * The time that the manifest shows. The default is the time of the call. With a fixed time, for example the time of a commit,
   * equal procedures give equal files.
   */
  generatedAt?: string | Date | undefined;
}

/** This function gives the time of a manifest as ISO 8601. It throws a `RangeError` for a text that is not a time. */
export function manifestTime(options: ManifestOptions = {}): string {
  return (options.generatedAt === undefined ? new Date() : new Date(options.generatedAt)).toISOString();
}

/**
 * This function gives the JSON manifest of the procedures.
 */
export function generateJson(procedures: ProcedureInfo[], options: ManifestOptions = {}): ProcedureManifest {
  return {
    version: "1.0.0",
    generatedAt: manifestTime(options),
    procedures,
  };
}

/**
 * This function gives the JSON manifest of the procedures as a text with an indent of two spaces.
 */
export function generateJsonString(procedures: ProcedureInfo[], options: ManifestOptions = {}): string {
  const manifest = generateJson(procedures, options);
  return JSON.stringify(manifest, null, 2);
}
