/**
 * The hand-written procedure of `@procedures/files`: `files.findEntriesReport`. A walk of the home tells what it left
 * out through the callback `onLeftOut`, and JSON cannot carry a function. Here the paths left out are a part of the result.
 */

import { findEntriesAsync, LEFT_OUT_REASONS, type EntryKind, type LeftOut } from "@mark1russell7/files";
import { ABSOLUTE_POSIX_PATH, DOT_PATH, JSON_POINTER, POSIX_PATH, URL_PATH, type PathForm } from "@mark1russell7/files/path";
import { createProcedure, type AnyProcedure } from "@procedures/client";
import { ServerError } from "@procedures/client/server";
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

/** The text forms of `@mark1russell7/files/path`, each with its name in an input. */
const PATH_FORMS = {
  "json-pointer": JSON_POINTER,
  dot: DOT_PATH,
  url: URL_PATH,
  posix: POSIX_PATH,
  "absolute-posix": ABSOLUTE_POSIX_PATH,
} as const satisfies Readonly<Record<string, PathForm>>;

const formName = z
  .enum(Object.keys(PATH_FORMS) as (keyof typeof PATH_FORMS)[])
  .describe("The text form: json-pointer (/users/0/name), dot (users.0.name), url (/docs/a%20b), posix (src/index.ts) or absolute-posix (/etc/hosts).");

const steps = z.array(z.string()).describe("The path: a list of steps. An index of a list is a step too, for example \"0\".");

const FormatInputSchema = z.object({ form: formName, path: steps });

/** The error code of `files.path.formatPath` for a step that the form does not hold. */
const PATH_NOT_HELD = "PATH_NOT_HELD";

const formatPathProcedure: AnyProcedure = createProcedure()
  .path(["files", "path", "formatPath"])
  .input(FormatInputSchema)
  .output(z.string().describe("The text of the path."))
  .meta({
    description: `Give the text of a path in one form. A step that the form has no text for gives the error ${PATH_NOT_HELD}, for example an empty step in a dot path`,
    output: "text",
    effects: { reads: [], writes: [], idempotent: true },
  })
  .handler(({ form, path }: z.infer<typeof FormatInputSchema>): Promise<string> => {
    const { name, holds, format } = PATH_FORMS[form];
    const wrong = path.findIndex((step) => !holds(step));
    // The message of the home has the step, and the status of a span holds the message. Thus this message has only the index.
    if (wrong !== -1) return Promise.reject(new ServerError(`${name}: the form has no text for the step at index ${wrong}`, PATH_NOT_HELD));
    return Promise.resolve(format(path));
  })
  .build();

const ParseInputSchema = z.object({ form: formName, text: z.string().describe("The text to read.") });

const ParseOutputSchema = z
  .discriminatedUnion("tag", [
    z.object({ tag: z.literal("ok"), value: steps }),
    z.object({ tag: z.literal("err"), error: z.string().describe("The reason why the text is not in the form.") }),
  ])
  .describe("The path, or the reason why the text has none.");

const parsePathProcedure: AnyProcedure = createProcedure()
  .path(["files", "path", "parsePath"])
  .input(ParseInputSchema)
  .output(ParseOutputSchema)
  .meta({
    description: "Read the path of a text in one form. A text that is not in the form gives the tag err with the reason, and the call does not fail",
    output: "json",
    effects: { reads: [], writes: [], idempotent: true },
  })
  .handler(({ form, text }: z.infer<typeof ParseInputSchema>): Promise<z.infer<typeof ParseOutputSchema>> => {
    const parsed = PATH_FORMS[form].parse(text);
    return Promise.resolve(parsed.tag === "ok" ? { tag: "ok", value: [...parsed.value] } : { tag: "err", error: parsed.error });
  })
  .build();

/** The hand-written procedures of the package. */
export const handWrittenProcedures: readonly AnyProcedure[] = [findEntriesReportProcedure, formatPathProcedure, parsePathProcedure];
