/**
 * The hand-written procedure of `@procedures/files`: `files.findEntriesReport`. A walk of the home tells what it left
 * out through the callback `onLeftOut`, and JSON cannot carry a function. Here the paths left out are a part of the result.
 */

import { findEntriesAsync, LEFT_OUT_REASONS, type EntryKind, type LeftOut } from "@mark1russell7/files";
import { createProcedure, type AnyProcedure } from "@procedures/client";
import * as z from "zod";

const KINDS = ["file", "directory", "symlink", "other"] as const satisfies readonly EntryKind[];

const kind = z.enum(KINDS);

const ReportInputSchema = z.object({
  root: z.string().min(1).describe("The folder of the include patterns."),
  include: z.array(z.string()).describe("The glob patterns of the entries."),
  ignore: z.array(z.string()).optional().describe("The glob patterns of the entries to leave out."),
  ignoreRoot: z.string().optional().describe("The folder of the ignore patterns. The default is the field root."),
  skip: z.array(z.string()).optional().describe("The names of the folders that the walk does not enter. The default is the list of the library, for example node_modules."),
  dot: z.boolean().optional().describe("The value false keeps the dot entries out of the wildcards. The default is true."),
});

const ReportOutputSchema = z.object({
  entries: z
    .array(z.object({ path: z.string().describe("The absolute path."), kind: kind.describe("The kind of the entry. The value other is a socket, a device or a FIFO.") }))
    .describe("The entries that the walk found, in the order of their paths."),
  leftOut: z
    .array(
      z.object({
        path: z.string().describe("The absolute path."),
        reason: z.enum(LEFT_OUT_REASONS).describe("The reason why the walk left out the path."),
        kind: kind.nullable().describe("The kind of the entry, or null when the walk does not know it."),
        code: z.string().optional().describe("The code of the system error, for example EACCES. Only the reason unreadable has it."),
      }),
    )
    .describe("The paths that the walk left out, in the order of the paths. An entry that no include pattern matches is not in the list."),
});

const findEntriesReportProcedure: AnyProcedure = createProcedure()
  .path(["files", "findEntriesReport"])
  .input(ReportInputSchema)
  .output(ReportOutputSchema)
  .meta({
    description: "Find the entries of a folder with glob patterns, and tell each path that the walk left out and why. An unreadable folder does not end the walk",
    output: "json",
    effects: { reads: ["fs"], writes: [], idempotent: true },
    fsRoot: { refuse: "its patterns can name a path outside the root, so the root cannot examine them" },
  })
  .handler(async (input: z.infer<typeof ReportInputSchema>): Promise<z.infer<typeof ReportOutputSchema>> => {
    const leftOut: LeftOut[] = [];
    const entries = await findEntriesAsync({ ...input, onLeftOut: (one) => leftOut.push(one) });
    return { entries: entries.map((one) => ({ ...one })), leftOut };
  })
  .build();

/** The hand-written procedures of the package. */
export const handWrittenProcedures: readonly AnyProcedure[] = [findEntriesReportProcedure];
