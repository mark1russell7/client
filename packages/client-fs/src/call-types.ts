/**
 * The types of the calls of the file procedures, for a caller in another package (`@procedures/fs/types`).
 *
 * - `FsReadInput`, `FsReadOutput` and the other names with the prefix `Fs`: the input and the output of each procedure.
 *   An input type has the fields that a caller gives, so a field with a default is optional.
 * - `FsReadInputSchema`, `FsReadOutputSchema` and so on: the Zod schemas that the procedures use.
 * - `FsCalls`: the path, the input and the output of each procedure, by its key (`fs.read.json`).
 * - `FsClient`: the client of a procedure context with these types. A wrong path, a wrong field and a wrong use of an
 *   output do not compile.
 *
 * @example
 * ```typescript
 * import type { FsClient } from "@procedures/fs/types";
 *
 * const files: FsClient = ctx.client;
 * const { content } = await files.call(["fs", "read"], { path, allowMissing: true });
 * //      ^ string | null
 * ```
 */

import type * as z from "zod";
import type { NestedCallOptions, ProcedurePath } from "@procedures/client";
import type {
  ReadInputSchema,
  WriteInputSchema,
  ExistsInputSchema,
  MkdirInputSchema,
  RmInputSchema,
  ReaddirInputSchema,
  StatInputSchema,
  CopyInputSchema,
  MoveInputSchema,
  GlobInputSchema,
  ReadJsonInputSchema,
  ReadOutput as FsReadOutput,
  WriteOutput as FsWriteOutput,
  ExistsOutput as FsExistsOutput,
  MkdirOutput as FsMkdirOutput,
  RmOutput as FsRmOutput,
  ReaddirOutput as FsReaddirOutput,
  StatOutput as FsStatOutput,
  CopyOutput as FsCopyOutput,
  MoveOutput as FsMoveOutput,
  GlobOutput as FsGlobOutput,
  ReadJsonOutput as FsReadJsonOutput,
  MissingFileOutput as FsMissingFileOutput,
  MissingJsonOutput as FsMissingJsonOutput,
  FsWriteJsonInput,
  FsWriteJsonOutput,
  FsHashInput,
  FsHashOutput,
  FsTempInput,
  FsTempOutput,
  FsWatchInput,
  FsWatchOutput,
} from "./types.js";

export {
  ReadInputSchema as FsReadInputSchema,
  ReadOutputSchema as FsReadOutputSchema,
  WriteInputSchema as FsWriteInputSchema,
  WriteOutputSchema as FsWriteOutputSchema,
  ExistsInputSchema as FsExistsInputSchema,
  ExistsOutputSchema as FsExistsOutputSchema,
  MkdirInputSchema as FsMkdirInputSchema,
  MkdirOutputSchema as FsMkdirOutputSchema,
  RmInputSchema as FsRmInputSchema,
  RmOutputSchema as FsRmOutputSchema,
  ReaddirInputSchema as FsReaddirInputSchema,
  ReaddirOutputSchema as FsReaddirOutputSchema,
  StatInputSchema as FsStatInputSchema,
  StatOutputSchema as FsStatOutputSchema,
  CopyInputSchema as FsCopyInputSchema,
  CopyOutputSchema as FsCopyOutputSchema,
  MoveInputSchema as FsMoveInputSchema,
  MoveOutputSchema as FsMoveOutputSchema,
  GlobInputSchema as FsGlobInputSchema,
  GlobOutputSchema as FsGlobOutputSchema,
  ReadJsonInputSchema as FsReadJsonInputSchema,
  ReadJsonOutputSchema as FsReadJsonOutputSchema,
  FsWriteJsonInputSchema,
  FsWriteJsonOutputSchema,
  FsHashInputSchema,
  FsHashOutputSchema,
  FsTempInputSchema,
  FsTempOutputSchema,
  FsWatchInputSchema,
  FsWatchOutputSchema,
  FileType as FsFileType,
} from "./types.js";
export type {
  ReadOutput as FsReadOutput,
  WriteOutput as FsWriteOutput,
  ExistsOutput as FsExistsOutput,
  MkdirOutput as FsMkdirOutput,
  RmOutput as FsRmOutput,
  ReaddirOutput as FsReaddirOutput,
  StatOutput as FsStatOutput,
  CopyOutput as FsCopyOutput,
  MoveOutput as FsMoveOutput,
  GlobOutput as FsGlobOutput,
  ReadJsonOutput as FsReadJsonOutput,
  MissingFileOutput as FsMissingFileOutput,
  MissingJsonOutput as FsMissingJsonOutput,
  ReaddirEntry as FsReaddirEntry,
  HashAlgorithm as FsHashAlgorithm,
  FsWriteJsonInput,
  FsWriteJsonOutput,
  FsHashInput,
  FsHashOutput,
  FsTempInput,
  FsTempOutput,
  FsWatchInput,
  FsWatchOutput,
} from "./types.js";

/** The input of `fs.read`, as a caller gives it. */
export type FsReadInput = z.input<typeof ReadInputSchema>;
/** The input of `fs.write`, as a caller gives it. */
export type FsWriteInput = z.input<typeof WriteInputSchema>;
/** The input of `fs.exists`, as a caller gives it. */
export type FsExistsInput = z.input<typeof ExistsInputSchema>;
/** The input of `fs.mkdir`, as a caller gives it. */
export type FsMkdirInput = z.input<typeof MkdirInputSchema>;
/** The input of `fs.rm`, as a caller gives it. */
export type FsRmInput = z.input<typeof RmInputSchema>;
/** The input of `fs.readdir`, as a caller gives it. */
export type FsReaddirInput = z.input<typeof ReaddirInputSchema>;
/** The input of `fs.stat`, as a caller gives it. */
export type FsStatInput = z.input<typeof StatInputSchema>;
/** The input of `fs.copy`, as a caller gives it. */
export type FsCopyInput = z.input<typeof CopyInputSchema>;
/** The input of `fs.move`, as a caller gives it. */
export type FsMoveInput = z.input<typeof MoveInputSchema>;
/** The input of `fs.glob`, as a caller gives it. */
export type FsGlobInput = z.input<typeof GlobInputSchema>;
/** The input of `fs.read.json`, as a caller gives it. */
export type FsReadJsonInput = z.input<typeof ReadJsonInputSchema>;

/** One procedure: its path, its input and its output. */
export interface FsCallShape<Path extends ProcedurePath, Input, Output> {
  readonly path: Path;
  readonly input: Input;
  readonly output: Output;
}

/** The path, the input and the output of each file procedure, by its key. The output of `fs.watch` is one item of its stream. */
export interface FsCalls {
  "fs.read": FsCallShape<["fs", "read"], FsReadInput, FsReadOutput | FsMissingFileOutput>;
  "fs.write": FsCallShape<["fs", "write"], FsWriteInput, FsWriteOutput>;
  "fs.exists": FsCallShape<["fs", "exists"], FsExistsInput, FsExistsOutput>;
  "fs.mkdir": FsCallShape<["fs", "mkdir"], FsMkdirInput, FsMkdirOutput>;
  "fs.rm": FsCallShape<["fs", "rm"], FsRmInput, FsRmOutput>;
  "fs.readdir": FsCallShape<["fs", "readdir"], FsReaddirInput, FsReaddirOutput>;
  "fs.stat": FsCallShape<["fs", "stat"], FsStatInput, FsStatOutput>;
  "fs.copy": FsCallShape<["fs", "copy"], FsCopyInput, FsCopyOutput>;
  "fs.move": FsCallShape<["fs", "move"], FsMoveInput, FsMoveOutput>;
  "fs.glob": FsCallShape<["fs", "glob"], FsGlobInput, FsGlobOutput>;
  "fs.read.json": FsCallShape<["fs", "read", "json"], FsReadJsonInput, FsReadJsonOutput | FsMissingJsonOutput>;
  "fs.write.json": FsCallShape<["fs", "write", "json"], FsWriteJsonInput, FsWriteJsonOutput>;
  "fs.hash": FsCallShape<["fs", "hash"], FsHashInput, FsHashOutput>;
  "fs.temp": FsCallShape<["fs", "temp"], FsTempInput, FsTempOutput>;
  "fs.watch": FsCallShape<["fs", "watch"], FsWatchInput, FsWatchOutput>;
}

/** The path of a file procedure. */
export type FsPath = FsCalls[keyof FsCalls]["path"];

/** The procedure at a path, from the union `Call`. */
type CallAt<Path, Call = FsCalls[keyof FsCalls]> = Call extends FsCallShape<infer Own, unknown, unknown> ? (Path extends Own ? Call : never) : never;

/** The input of the file procedure at `Path`. */
export type FsInputAt<Path extends FsPath> = CallAt<Path>["input"];

/** The output of the file procedure at `Path`. */
export type FsOutputAt<Path extends FsPath> = CallAt<Path>["output"];

/** A read that must find its file: without `allowMissing`, a missing file is the error `ENOENT`. */
type MustExist = { allowMissing?: false | undefined };

/**
 * The client of a procedure context (`ctx.client`) with the types of the file procedures. Each `ProcedureClient` fits, so a
 * caller needs no cast: `const files: FsClient = ctx.client`.
 */
export interface FsClient {
  /** A read without `allowMissing` always has a content. */
  call(path: ["fs", "read"], input: FsReadInput & MustExist, options?: NestedCallOptions): Promise<FsReadOutput>;
  /** A JSON read without `allowMissing` always has the stats of a file. */
  call(path: ["fs", "read", "json"], input: FsReadJsonInput & MustExist, options?: NestedCallOptions): Promise<FsReadJsonOutput>;
  /** A call of the file procedure at `path`. For `fs.watch`, the result is the last item. */
  call<Path extends FsPath>(path: Path, input: FsInputAt<Path>, options?: NestedCallOptions): Promise<FsOutputAt<Path>>;
}
