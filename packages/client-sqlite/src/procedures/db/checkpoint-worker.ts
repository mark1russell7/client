/**
 * The procedures of a worker of checkpoints. `sqlite.startCheckpointWorker` starts the worker of `@mark1russell7/sqlite`
 * and gives its handle. The procedures `sqlite.checkpointWorker.*` take the handle.
 *
 * - The worker is a thread that copies the WAL files into their database files, at each `everyMs`.
 * - Each pause, each round and each log start gets a span, a duration metric and a log record. They come from
 *   `checkpointTelemetry` of the entry `/otel` of the home. The span is a child of the span of the call, and each file
 *   of a round has a child span with the times of the thread.
 * - The start and each resume get a span, a duration metric and a log record of a failure from the shared wrapper of
 *   `@procedures/client/observed`, because the home gives them no signal.
 * - A note of the worker and an end with no stop become log records. They have the name of the file, with no folder.
 * - The end of the handle scope stops the worker. Thus no worker stays without an owner.
 */

import { diagnostics, type Diagnostics } from "@mark1russell7/otel-ts/log";
import type { CheckpointNote, CheckpointOutcome, CheckpointWorker, LogStartOutcome } from "@mark1russell7/sqlite";
import { context, ROOT_CONTEXT } from "@opentelemetry/api";
import { createProcedure, HANDLE_KEYWORD, handleScopeOf, type AnyProcedure, type ProcedureContext } from "@procedures/client";
import { createProcedureTelemetry, type ProcedureTelemetry } from "@procedures/client/observed";
import * as z from "zod";
import { loadSqlite } from "../../load.js";

/** The kind of the handle of a worker of checkpoints. */
export const CHECKPOINT_WORKER_HANDLE = "@mark1russell7/sqlite#CheckpointWorker";

/** The longest time of a timer of Node.js, in milliseconds. A longer time fires at once, and the worker then never rests. */
const LONGEST_TIMER_MS = 2_147_483_647;

/** The most files and the most folders of one worker. */
const MOST_PATHS = 1_000;

/** This function gives the logger of the notes and of the end of a worker. Each record asks for it, because a logger keeps its first provider. */
const records = (): Diagnostics => diagnostics("@procedures/sqlite");

/** The histogram of the duration of each start and each resume of a worker, in seconds. */
export const CHECKPOINT_WORKER_CALL_DURATION = "procedures.sqlite.checkpoint_worker.duration";

const { observed }: ProcedureTelemetry = createProcedureTelemetry({
  scope: "@procedures/sqlite",
  durationMetric: CHECKPOINT_WORKER_CALL_DURATION,
  durationDescription: "The duration of a start or a resume of a worker of checkpoints. The points with error.type give the errors.",
  failureEvent: "procedures.sqlite.checkpoint_worker.failure",
  failureBody: (method, type) => `${method} failed: ${type}`,
  attributes: { "rpc.system.name": "procedures" },
});

/** The handle of a worker of checkpoints. */
export interface CheckpointWorkerRef {
  handle: string;
}

/** The input of `sqlite.startCheckpointWorker`: files, folders, or the two. */
export interface StartCheckpointWorkerInput {
  /** The database files */
  files?: string[] | undefined;
  /** The folders: each .sqlite file of a folder at each round is a database file too */
  folders?: string[] | undefined;
  /** The time between two rounds of the timer, in milliseconds */
  everyMs?: number | undefined;
  /** The pages of a WAL file that give a note */
  behindPages?: number | undefined;
  /** The time of one checkpoint that gives a note, in milliseconds */
  slowMs?: number | undefined;
}

/** The input of each procedure `sqlite.checkpointWorker.*`. */
export interface CheckpointWorkerInput {
  worker: CheckpointWorkerRef;
}

/** The output of `sqlite.checkpointWorker.round`. */
export interface CheckpointRoundOutput {
  outcomes: CheckpointOutcome[];
}

/** The output of `sqlite.checkpointWorker.startLog`. */
export interface CheckpointStartLogOutput {
  outcomes: LogStartOutcome[];
}

const paths = z.array(z.string().min(1)).max(MOST_PATHS);
const count = z.number().int().min(1);
const empty: z.ZodType<Record<string, never>> = z.strictObject({}) as z.ZodType<Record<string, never>>;

const StartInputSchema: z.ZodType<StartCheckpointWorkerInput, StartCheckpointWorkerInput> = z
  .strictObject({
    files: paths.optional().describe("The database files. A file with no WAL file gets no checkpoint"),
    folders: paths.optional().describe("The folders. Each .sqlite file of a folder at each round is a database file too"),
    everyMs: count.max(LONGEST_TIMER_MS).optional().describe("The time between two rounds of the timer, in milliseconds (default 5000)"),
    behindPages: count.optional().describe("The pages of a WAL file after a checkpoint that give a log record (default 16384)"),
    slowMs: count.optional().describe("The time of one checkpoint that gives a log record, in milliseconds (default 5000)"),
  })
  .refine(({ files, folders }) => (files?.length ?? 0) + (folders?.length ?? 0) > 0, { error: "Give one or more files or folders" });

const StartOutputSchema: z.ZodType<CheckpointWorkerRef> = z
  .object({ handle: z.string().describe("The id of the handle. Give it to the procedures of sqlite.checkpointWorker as worker, and stop the worker with handle.close") })
  .meta({ [HANDLE_KEYWORD]: CHECKPOINT_WORKER_HANDLE });

const WorkerInputSchema: z.ZodType<CheckpointWorkerInput, CheckpointWorkerInput> = z.strictObject({
  worker: z
    .strictObject({ handle: z.string().min(1).describe("The id of the handle. The procedure sqlite.startCheckpointWorker gives it") })
    .meta({ [HANDLE_KEYWORD]: CHECKPOINT_WORKER_HANDLE })
    .describe("The handle of the worker, from sqlite.startCheckpointWorker"),
});

/** The fields of the outcome of each file. */
const outcomeFields = {
  path: z.string().describe("The path of the file, with / between the folders"),
  file: z.string().describe("The name of the file, with no folder"),
  ms: z.number().describe("The time of the work on the file, in milliseconds"),
  at: z.number().optional().describe("The start of the work, in milliseconds since the epoch"),
};
const faultOutcome = z.looseObject({
  kind: z.literal("fault").describe("The work on the file failed"),
  ...outcomeFields,
  message: z.string().describe("The message of the fault"),
  errcode: z.number().optional().describe("The extended result code of SQLite, when SQLite gave the fault"),
});
const pages = z.number().describe("The pages in the log");
const copiedPages = z.number().describe("The pages of the log that are in the database file");

const RoundOutputSchema: z.ZodType<CheckpointRoundOutput> = z.object({
  outcomes: z
    .array(
      z.discriminatedUnion("kind", [
        z.looseObject({
          kind: z.literal("copied").describe("The checkpoint ended"),
          ...outcomeFields,
          busy: z.boolean().describe("True when a different connection stopped the copy before its end"),
          log: pages,
          checkpointed: copiedPages,
        }),
        faultOutcome,
      ]),
    )
    .describe("The outcome of each file with a WAL file"),
}) as z.ZodType<CheckpointRoundOutput>;

const StartLogOutputSchema: z.ZodType<CheckpointStartLogOutput> = z.object({
  outcomes: z
    .array(
      z.discriminatedUnion("kind", [
        z.looseObject({ kind: z.literal("started").describe("One small write started the log again"), ...outcomeFields, log: pages }),
        z.looseObject({ kind: z.literal("held").describe("A read transaction held a part of the log, so the log did not start again"), ...outcomeFields, log: pages }),
        z.looseObject({ kind: z.literal("busy").describe("A different connection held a lock, and the worker did not wait"), ...outcomeFields }),
        z.looseObject({ kind: z.literal("pending").describe("The log has pages that are not in the database file"), ...outcomeFields, log: pages, checkpointed: copiedPages }),
        faultOutcome,
      ]),
    )
    .describe("The outcome of each file with a WAL file"),
}) as z.ZodType<CheckpointStartLogOutput>;

/**
 * This function writes the log record of a note. A note tells a change of one file, and a round of the timer and a
 * round on request can send it. The message of a fault can hold a path, so the record leaves it out. A round on request
 * gives the message to its caller.
 */
export function recordNote(note: CheckpointNote): void {
  const facts = { "db.system.name": "sqlite", "db.namespace": note.file, "sqlite.checkpoint.note": note.kind };
  switch (note.kind) {
    case "fault":
      records().error("A checkpoint failed.", new Error("The worker of checkpoints got a fault for a file."), facts);
      return;
    case "slow":
      records().warn("A checkpoint was slow.", { ...facts, "sqlite.checkpoint.ms": note.ms });
      return;
    case "behind":
      records().warn("The WAL file of a database is behind.", { ...facts, "sqlite.checkpoint.log_pages": note.pages, "sqlite.checkpoint.checkpointed_pages": note.checkpointed });
      return;
    case "caught-up":
      records().info("The WAL file of a database is small again.", { ...facts, "sqlite.checkpoint.log_pages": note.pages });
  }
}

/** This function writes the log record of a worker that ended with no stop. */
export function recordEnd(error: unknown): void {
  records().error("The worker of checkpoints ended with no stop.", error ?? new Error("The thread of the worker of checkpoints exited."), { "db.system.name": "sqlite" });
}

/** This function gives the worker of a handle, from the scope of the caller. */
const workerOf = ({ worker }: CheckpointWorkerInput, ctx: ProcedureContext): CheckpointWorker => handleScopeOf(ctx).get<CheckpointWorker>(worker, CHECKPOINT_WORKER_HANDLE);

const startProcedure: AnyProcedure = createProcedure()
  .path(["sqlite", "startCheckpointWorker"])
  .input(StartInputSchema)
  .output(StartOutputSchema)
  .meta({
    description: "Start a thread that copies the WAL files of databases into their files at each everyMs, and give its handle",
    effects: { reads: ["fs"], writes: ["fs", "handles"], destructive: false, idempotent: false },
    fsRoot: { paths: ["files", "folders"] },
    output: "json",
  })
  .handler(({ files = [], ...options }: StartCheckpointWorkerInput, ctx): Promise<CheckpointWorkerRef> => observed("sqlite.startCheckpointWorker", async () => {
    const scope = handleScopeOf(ctx);
    const [{ startCheckpointWorker }, { checkpointTelemetry }] = await Promise.all([loadSqlite(), import("@mark1russell7/sqlite/otel")]);
    // A note or the end comes long after the start, so its record is not in the span of the start
    const worker = startCheckpointWorker({
      ...options,
      files,
      onNote: context.bind(ROOT_CONTEXT, recordNote),
      onEnd: context.bind(ROOT_CONTEXT, recordEnd),
      telemetry: checkpointTelemetry(),
    });
    try {
      await worker.ready;
      return { ...scope.open(CHECKPOINT_WORKER_HANDLE, worker, { label: [...files, ...(options.folders ?? [])].join(", "), close: (value) => value.stop() }) };
    } catch (error) {
      // The scope refused the handle, or the thread did not start: this call still owns the worker
      await worker.stop();
      throw error;
    }
  }))
  .build();

const pauseProcedure: AnyProcedure = createProcedure()
  .path(["sqlite", "checkpointWorker", "pause"])
  .input(WorkerInputSchema)
  .output(empty)
  .meta({
    description: "Stop the timer rounds of a worker of checkpoints. A round in progress ends first. Each pause needs one resume",
    effects: { reads: ["handles"], writes: ["handles"], destructive: false, idempotent: false },
    fsRoot: {},
    output: "json",
  })
  .handler(async (input: CheckpointWorkerInput, ctx): Promise<Record<string, never>> => {
    await workerOf(input, ctx).pause();
    return {};
  })
  .build();

const resumeProcedure: AnyProcedure = createProcedure()
  .path(["sqlite", "checkpointWorker", "resume"])
  .input(WorkerInputSchema)
  .output(empty)
  .meta({
    description: "End one pause of a worker of checkpoints. After the last resume, the timer rounds start again",
    effects: { reads: ["handles"], writes: ["handles"], destructive: false, idempotent: false },
    fsRoot: {},
    output: "json",
  })
  .handler((input: CheckpointWorkerInput, ctx): Promise<Record<string, never>> =>
    observed("sqlite.checkpointWorker.resume", () => {
      workerOf(input, ctx).resume();
      return {};
    }),
  )
  .build();

const roundProcedure: AnyProcedure = createProcedure()
  .path(["sqlite", "checkpointWorker", "round"])
  .input(WorkerInputSchema)
  .output(RoundOutputSchema)
  .meta({
    description: "Do one round of checkpoints now, also in a pause, and give the outcome of each file",
    effects: { reads: ["handles", "fs"], writes: ["fs"], destructive: false, idempotent: true },
    fsRoot: {},
    output: "json",
  })
  .handler(async (input: CheckpointWorkerInput, ctx): Promise<CheckpointRoundOutput> => ({ outcomes: [...(await workerOf(input, ctx).round())] }))
  .build();

const startLogProcedure: AnyProcedure = createProcedure()
  .path(["sqlite", "checkpointWorker", "startLog"])
  .input(WorkerInputSchema)
  .output(StartLogOutputSchema)
  .meta({
    description: "Start the log of each WAL file again on the thread of the worker, after a full copy, and give the outcome of each file",
    effects: { reads: ["handles", "fs"], writes: ["fs"], destructive: false, idempotent: true },
    fsRoot: {},
    output: "json",
  })
  .handler(async (input: CheckpointWorkerInput, ctx): Promise<CheckpointStartLogOutput> => ({ outcomes: [...(await workerOf(input, ctx).startLog())] }))
  .build();

/** The procedures of a worker of checkpoints. */
export const checkpointWorkerProcedures: readonly AnyProcedure[] = [startProcedure, pauseProcedure, resumeProcedure, roundProcedure, startLogProcedure];
