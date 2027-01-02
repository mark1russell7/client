/**
 * The procedures of the second copy: `media.copy`, `media.verify` and `media.repair`. They are for the operator of the
 * store, so they are not in `createMediaModule()`: a host registers them with `createMediaCopyModule()`.
 */

import type { BlobStore } from "@mark1russell7/backup";
import { createProcedure, defineModule, type AnyProcedure, type ProcedureContext, type ProcedureModule } from "@procedures/client";
import * as z from "zod";
import type { MediaCopyChecks } from "./copy-checks.js";
import { MediaCopyError, repairMedia, runMediaCopy, verifyMedia, type MediaCopyName, type MediaCopyProblem } from "./store-copy.js";

/** The most problems in one answer. The field `problemCount` has the count of all problems. */
export const MAX_COPY_PROBLEMS = 100;

/** One problem in the answer of a procedure. */
export interface MediaCopyProblemOutput {
  copy: MediaCopyName;
  file: string;
  chunk?: string | undefined;
  state: "missing" | "bad";
}

const copySchema = z.enum(["first", "second"]);
const problemCountSchema = z.number().int().describe("The number of all problems");
const problemsSchema = z
  .array(
    z.object({
      copy: copySchema.describe("The copy with the problem: first is the store of the app, second is its copy"),
      file: z.string().describe("The id of the file"),
      chunk: z.string().optional().describe("The id of the chunk. Without it, the problem is in the record or in all the bytes of the file"),
      state: z.enum(["missing", "bad"]).describe("missing: the copy does not have it. bad: the bytes do not have the SHA-256 of the id"),
    }),
  )
  .describe(`The first ${MAX_COPY_PROBLEMS} problems`);
const strictSchema = z.boolean().optional().describe("True gives the error COPY_BROKEN for a problem, so a scheduled program fails. The default is false");

/** The input of `media.copy`. */
export interface MediaCopyInput {
  strict?: boolean | undefined;
}

export const MediaCopyInputSchema: z.ZodType<MediaCopyInput> = z.object({ strict: strictSchema });

/** The output of `media.verify`. */
export interface MediaVerifyOutput {
  ok: boolean;
  files: number;
  chunks: number;
  problemCount: number;
  problems: MediaCopyProblemOutput[];
}

const verifyShape = {
  ok: z.boolean().describe("True when each file is in both copies with the right SHA-256"),
  files: z.number().int().describe("The number of files that the check examined"),
  chunks: z.number().int().describe("The number of chunks that the check read, in both copies"),
  problemCount: problemCountSchema,
  problems: problemsSchema,
};

/** The output of `media.copy`: the answer of the check, and the counts of the copy before it. */
export interface MediaCopyOutput extends MediaVerifyOutput {
  copied: { files: number; chunks: number; bytes: number; documents: number };
}

export const MediaCopyOutputSchema: z.ZodType<MediaCopyOutput> = z.object({
  ...verifyShape,
  copied: z
    .object({
      files: z.number().int().describe("The number of files that the copy wrote"),
      chunks: z.number().int().describe("The number of chunks that the copy wrote"),
      bytes: z.number().int().describe("The number of bytes of those chunks"),
      documents: z.number().int().describe("The number of documents that the copy wrote"),
    })
    .describe("The counts of what the copy wrote before the check"),
});

/** The input of `media.verify`. */
export interface MediaVerifyInput {
  strict?: boolean | undefined;
}

export const MediaVerifyInputSchema: z.ZodType<MediaVerifyInput> = z.object({ strict: strictSchema });
export const MediaVerifyOutputSchema: z.ZodType<MediaVerifyOutput> = z.object(verifyShape);

/** The input of `media.repair`. */
export interface MediaRepairInput {
  /** The copy that gets the lost and bad files from the other copy. */
  copy: MediaCopyName;
}

export const MediaRepairInputSchema: z.ZodType<MediaRepairInput> = z.object({
  copy: copySchema.describe("The copy to repair: first is the store of the app, second is its copy"),
});

/** The output of `media.repair`. */
export interface MediaRepairOutput {
  files: number;
  problemCount: number;
  problems: MediaCopyProblemOutput[];
}

export const MediaRepairOutputSchema: z.ZodType<MediaRepairOutput> = z.object({
  files: z.number().int().describe("The number of files that the repair wrote"),
  problemCount: problemCountSchema,
  problems: problemsSchema,
});

/** A call of a procedure of the copy: the last part of its path, and its input. The hook `before` gets it. */
export type MediaCopyCall =
  | { readonly procedure: "copy"; readonly input: MediaCopyInput }
  | { readonly procedure: "verify"; readonly input: MediaVerifyInput }
  | { readonly procedure: "repair"; readonly input: MediaRepairInput };

/** The options of `createMediaCopyModule()`. */
export interface MediaCopyModuleOptions {
  /** The blob store of the media store of the app. */
  readonly first: BlobStore;
  /** The blob store of the second copy, for example on a different disk or at a provider. */
  readonly second: BlobStore;
  /**
   * This function runs before each call. A throw refuses the call. A host checks here that the caller is an operator.
   *
   * Without it, each caller that reaches the host can start the three procedures, and `media.repair` writes in the store of
   * the app. Leave it out only on a host that no other person reaches.
   */
  readonly before?: ((ctx: ProcedureContext, call: MediaCopyCall) => void | Promise<void>) | undefined;
  /** The budget of the check of one `media.copy`, as in `runMediaCopy()`. The default is a check of each file in each call. */
  readonly checks?: MediaCopyChecks | undefined;
}

const problemsOf = (problems: readonly MediaCopyProblem[]): { problemCount: number; problems: MediaCopyProblemOutput[] } => ({
  problemCount: problems.length,
  problems: problems.slice(0, MAX_COPY_PROBLEMS).map((problem) => ({ ...problem })),
});

/** This function gives the procedures of the copy over the two blob stores. */
export function mediaCopyProcedures({ first, second, before, checks }: MediaCopyModuleOptions): AnyProcedure[] {
  const copy = createProcedure()
    .path(["media", "copy"])
    .input(MediaCopyInputSchema)
    .output(MediaCopyOutputSchema)
    .meta({
      description: "Copy the media files and documents to the second store, then check the SHA-256 of each file in both copies",
      args: [],
      shorts: {},
      output: "json",
      // A document replaces its older copy, so the procedure is destructive.
      effects: { reads: ["media"], writes: ["media"], idempotent: true, destructive: true },
    })
    .handler(async (input: MediaCopyInput, ctx: ProcedureContext): Promise<MediaCopyOutput> => {
      await before?.(ctx, { procedure: "copy", input });
      const { copied, verified } = await runMediaCopy(first, second, { signal: ctx.signal, strict: input.strict, checks });
      const { files, chunks, bytes, documents } = copied;
      return { ok: verified.ok, files: verified.files, chunks: verified.chunks, ...problemsOf(verified.problems), copied: { files, chunks, bytes, documents } };
    })
    .build();

  const verify = createProcedure()
    .path(["media", "verify"])
    .input(MediaVerifyInputSchema)
    .output(MediaVerifyOutputSchema)
    .meta({
      description: "Check that each media file is in both copies with the right SHA-256, and write nothing",
      args: [],
      shorts: {},
      output: "json",
      effects: { reads: ["media"], writes: [], idempotent: true, destructive: false },
    })
    .handler(async (input: MediaVerifyInput, ctx: ProcedureContext): Promise<MediaVerifyOutput> => {
      await before?.(ctx, { procedure: "verify", input });
      const { ok, files, chunks, problems } = await verifyMedia(first, second, { signal: ctx.signal });
      if (input.strict === true && !ok) throw new MediaCopyError(problems);
      return { ok, files, chunks, ...problemsOf(problems) };
    })
    .build();

  const repair = createProcedure()
    .path(["media", "repair"])
    .input(MediaRepairInputSchema)
    .output(MediaRepairOutputSchema)
    .meta({
      description: "Write the lost and bad media files of one copy from the other copy",
      args: ["copy"],
      shorts: {},
      output: "json",
      // The repair removes a bad blob before it writes the correct bytes.
      effects: { reads: ["media"], writes: ["media"], idempotent: true, destructive: true },
    })
    .handler(async (input: MediaRepairInput, ctx: ProcedureContext): Promise<MediaRepairOutput> => {
      await before?.(ctx, { procedure: "repair", input });
      const { files, problems } = await repairMedia(first, second, input.copy, { signal: ctx.signal });
      return { files, ...problemsOf(problems) };
    })
    .build();

  return [copy, verify, repair];
}

/** This function gives the module of the copy, with its three procedures over the two blob stores. */
export function createMediaCopyModule(options: MediaCopyModuleOptions): ProcedureModule {
  return defineModule("@procedures/media/copy", mediaCopyProcedures(options));
}
