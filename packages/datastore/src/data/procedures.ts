/**
 * The procedures `datastore.data.*`: one set of operations for the records of each shape. They are `Datastore.data` and
 * `Datastore.transact` as typed calls. `datastore.data.stream` gives each page of a container as one item of a stream.
 *
 * The host gives an open store for a caller, a container and an access. With no such part, each call has the answer
 * `NOT_FOUND`, so a host opens its data with a decision of its own only.
 */

import { isRecord } from "@mark1russell7/optional/read";
import { context as active } from "@opentelemetry/api";
import { createProcedure, pathToKey, type AnyProcedure, type Effects, type ProcedureContext } from "@procedures/client";
import { decodeBase64, encodeBase64, MAX_READ_BYTES } from "@procedures/media";
import type { ZodType } from "zod";
import type { Datastore } from "../contract/datastore.js";
import { PAGE_LIMIT } from "../contract/key-space.js";
import type { ContainerData, DataRecord, DataWrite } from "../contract/operations.js";
import { DatastoreRefusal, isDatastoreRefusal } from "../contract/refusal.js";
import { DATASTORE_ATTRIBUTES, observed, type CallReport } from "../telemetry.js";
import {
  DATA_CODES,
  DataDeleteInputSchema,
  DataGetInputSchema,
  DataListInputSchema,
  DataListOutputSchema,
  DataPatchInputSchema,
  DataRecordOutputSchema,
  DataTransactInputSchema,
  DataStreamInputSchema,
  DataWriteInputSchema,
  DataWriteManyInputSchema,
  DataWriteManyOutputSchema,
  DataWriteOutputSchema,
  type DataDeleteInput,
  type DataGetInput,
  type DataListInput,
  type DataListOutput,
  type DataPatchInput,
  type DataPlace,
  type DataRecordOutput,
  type DataRefusal,
  type DataTransactInput,
  type DataStreamInput,
  type DataWriteInput,
  type DataWriteManyInput,
  type DataWriteManyOutput,
  type DataWriteOutput,
} from "./schemas.js";

/**
 * The part of a host that opens its data. It gives an open store when the caller of the context has the access to the
 * container. It gives `undefined` for a store that is not there and for a caller with no right: the two have one answer.
 */
export type DataHost = (place: DataPlace & { readonly access: "read" | "write" }, context: ProcedureContext) => Pick<Datastore, "data" | "transact"> | undefined | Promise<Pick<Datastore, "data" | "transact"> | undefined>;

/** An answer that a call gives in the place of its result. */
class Refused extends Error {
  readonly code: DataRefusal["code"];
  constructor(code: DataRefusal["code"], message: string) {
    super(message);
    this.code = code;
  }
}

/** This function gives the refusal of an error, or throws the error again when it is a fault. */
function refusalOf(error: unknown): DataRefusal {
  const { code, message } = error as { readonly code?: unknown; readonly message: string };
  const known = DATA_CODES.find((one) => one === code);
  if (known === undefined || !(error instanceof Refused || isDatastoreRefusal(error))) throw error;
  const capability = error instanceof DatastoreRefusal ? error.capability : undefined;
  return { ok: false, code: known, message, ...(capability !== undefined && { capability }) };
}

/** This function changes the base64 text of a file to its bytes. */
function bytesOf(container: string, fields: unknown): unknown {
  if (!isRecord(fields) || typeof fields["base64"] !== "string") return fields;
  const { base64, ...rest } = fields;
  const bytes = decodeBase64(base64 as string);
  if (bytes === undefined) throw new Refused("BAD_ROWS", `The bytes of a file of ${container} are not canonical base64 text`);
  return { ...rest, bytes };
}

/** This function gives a record as JSON: the bytes of a file are base64 text. */
function wireOf(record: DataRecord): DataRecord {
  const { value } = record;
  if (!isRecord(value) || !(value["bytes"] instanceof Uint8Array)) return record;
  const { bytes, ...rest } = value;
  if (bytes.byteLength > MAX_READ_BYTES) throw new Refused("TOO_LARGE", `The file has ${bytes.byteLength} bytes, and an answer has ${MAX_READ_BYTES} at most`);
  return { ...record, value: { ...rest, base64: encodeBase64(bytes) } };
}

const READ: Effects = { reads: ["datastore"], writes: [], idempotent: true, destructive: false };
const WRITE: Effects = { reads: ["datastore"], writes: ["datastore"], idempotent: true, destructive: true };

/** The answer of each procedure, for its report. */
type Answer = DataRecordOutput | DataListOutput | DataWriteOutput | DataWriteManyOutput;

/** This function gives the report of an answer. The operation of the store gives the log record of a refusal. */
function reportOf(answer: Answer): CallReport {
  const count = "count" in answer ? answer.count : undefined;
  if (!answer.ok) return { outcome: "problems", spanAttributes: { [DATASTORE_ATTRIBUTES.problemCodes]: [answer.code], ...(count !== undefined && { [DATASTORE_ATTRIBUTES.rows]: count }) } };
  const rows = count !== undefined ? count : "records" in answer ? answer.records.length : "changed" in answer ? answer.changed.filter(Boolean).length : "record" in answer ? 1 : 0;
  return { outcome: "ok", spanAttributes: { [DATASTORE_ATTRIBUTES.rows]: rows } };
}

/** This function makes the procedures `datastore.data.*` for the stores of a host. */
export function dataProcedures(dataOf: DataHost | undefined): AnyProcedure[] {
  const storeFor = async (place: Parameters<DataHost>[0], context: ProcedureContext): Promise<NonNullable<Awaited<ReturnType<DataHost>>>> => {
    const store = await dataOf?.(place, context);
    if (store === undefined) throw new Refused("NOT_FOUND", "The host gives no such container to this caller");
    return store;
  };
  /** This function makes one procedure. A refusal is an answer, and a fault goes to the caller. */
  const procedure = <I, O extends Answer>(
    name: string,
    [input, output]: readonly [ZodType<I>, ZodType<O>],
    effects: Effects,
    args: string[],
    description: string,
    run: (input: I, context: ProcedureContext) => Promise<O>,
  ): AnyProcedure => {
    const path = ["datastore", "data", name];
    return createProcedure()
      .path(path)
      .input(input)
      .output(output)
      .meta({ description, tags: ["datastore", "data", name], args, shorts: {}, output: "json", effects })
      .handler(async (own: I, context: ProcedureContext) => observed(pathToKey(path), () => run(own, context).catch((error: unknown) => refusalOf(error) as O), reportOf))
      .build();
  };
  /** This function makes one procedure on the records of one container. */
  const onContainer = <I extends DataPlace, O extends Answer>(name: string, schemas: readonly [ZodType<I>, ZodType<O>], access: "read" | "write", args: string[], description: string, run: (data: ContainerData, input: I) => Promise<O>): AnyProcedure =>
    procedure(name, schemas, access === "read" ? READ : WRITE, ["store", "container", ...args], description, async (input, context) => run((await storeFor({ store: input.store, container: input.container, access }, context)).data(input.container), input));

  const STREAM_PATH = ["datastore", "data", "stream"];
  /**
   * This function gives each page of a container. Each page asks the host again, so a change of a right applies to an open
   * stream. Each page is also one span, in the context of the call.
   */
  async function* pages({ prefix, after, limit, ...place }: DataStreamInput, context: ProcedureContext): AsyncGenerator<DataListOutput> {
    const parent = active.active();
    for (let last = after; context.signal?.aborted !== true; ) {
      const page = await active.with(parent, () => observed(pathToKey(STREAM_PATH), async (): Promise<DataListOutput> => {
        try {
          return { ok: true, records: await (await storeFor({ ...place, access: "read" }, context)).data(place.container).list({ prefix, after: last, limit }) };
        } catch (error) {
          return refusalOf(error);
        }
      }, reportOf));
      if (page.ok && page.records.length === 0) return;
      yield page;
      if (!page.ok) return;
      last = page.records.at(-1)!.id;
      if (page.records.length < (limit ?? PAGE_LIMIT)) return;
    }
  }

  return [
    onContainer<DataGetInput, DataRecordOutput>("get", [DataGetInputSchema, DataRecordOutputSchema], "read", ["id"], "Give one record of a container of any shape: the cells of a row, the value of a key, or the type and the bytes of a file, with its version", async (data, { id }) => {
      const record = await data.get(id);
      return { ok: true, ...(record !== undefined && { record: wireOf(record) }) };
    }),
    onContainer<DataListInput, DataListOutput>("list", [DataListInputSchema, DataListOutputSchema], "read", [], "Give a page of the records of a container of any shape, in the order of their ids. A file has its metadata and no bytes", async (data, { prefix, after, limit }) => ({ ok: true, records: await data.list({ prefix, after, limit }) })),
    createProcedure()
      .path(STREAM_PATH)
      .input(DataStreamInputSchema)
      .output(DataListOutputSchema)
      .meta({ description: "Give each record of a container of any shape as a stream of pages, in the order of their ids. A file has its metadata and no bytes. A refusal is the last item", tags: ["datastore", "data", "stream"], args: ["store", "container"], shorts: {}, output: "json", streaming: true, effects: READ })
      .handler(pages as never)
      .build(),
    procedure<DataWriteManyInput, DataWriteManyOutput>("writeMany", [DataWriteManyInputSchema, DataWriteManyOutputSchema], WRITE, ["store", "container", "records"], "Write many records of a container of any shape, and give their count. It is not one transaction: a refused record stops the work, and the records of the count stay. datastore.data.transact writes all or none", async ({ store, container, records }, context) => {
      let count = 0;
      try {
        const data = (await storeFor({ store, container, access: "write" }, context)).data(container);
        const values = data.shape === "file" ? records.map(({ id, value }) => ({ id, value: bytesOf(container, value) })) : records;
        await data.writeMany(values, { onWritten: (written) => (count = written) });
        return { ok: true, count };
      } catch (error) {
        return { ...refusalOf(error), count };
      }
    }),
    onContainer<DataWriteInput, DataWriteOutput>("write", [DataWriteInputSchema, DataWriteOutputSchema], "write", ["id", "value"], "Write one record of a container of any shape. The value replaces the full old one. With expectedVersion, a newer record refuses the write", async (data, { container, id, value, expectedVersion }) => {
      await data.write(id, data.shape === "file" ? bytesOf(container, value) : value, { expectedVersion });
      return { ok: true, changed: [true] };
    }),
    onContainer<DataPatchInput, DataRecordOutput>("patch", [DataPatchInputSchema, DataRecordOutputSchema], "write", ["id", "fields"], "Change some fields of one record of a container of any shape, and give the new record. An answer with no record tells that the id is not there", async (data, { container, id, fields }) => {
      const record = await data.patch(id, (data.shape === "file" ? bytesOf(container, fields) : fields) as DataPatchInput["fields"]);
      return { ok: true, ...(record !== undefined && { record: wireOf(record) }) };
    }),
    onContainer<DataDeleteInput, DataWriteOutput>("delete", [DataDeleteInputSchema, DataWriteOutputSchema], "write", ["id"], "Remove one record of a container of any shape, and tell if it was there. With expectedVersion, a newer record stays", async (data, { id, expectedVersion }) => ({ ok: true, changed: [await data.delete(id, { expectedVersion })] })),
    procedure<DataTransactInput, DataWriteOutput>("transact", [DataTransactInputSchema, DataWriteOutputSchema], WRITE, ["store", "level", "writes"], "Do many writes as one transaction of a level: one-record, one-container, commit, snapshot or serial. A store that does not have the level refuses the call before the first write, and names the reason", async ({ store: id, level, writes }, context) => {
      let store: Awaited<ReturnType<typeof storeFor>> | undefined;
      // The host decides for each container before the first write.
      for (const container of new Set(writes.map((one) => one.container))) store = await storeFor({ store: id, container, access: "write" }, context);
      const own = store!;
      const batch = writes.map((one): DataWrite => {
        if (one.type === "delete" || own.data(one.container).shape !== "file") return one;
        return one.type === "set" ? { ...one, value: bytesOf(one.container, one.value) } : { ...one, fields: bytesOf(one.container, one.fields) as DataPatchInput["fields"] };
      });
      try {
        return { ok: true, changed: await own.transact(level, batch) };
      } catch (error) {
        if (error instanceof RangeError) throw new Refused("BAD_LEVEL", error.message);
        throw error;
      }
    }),
  ];
}
