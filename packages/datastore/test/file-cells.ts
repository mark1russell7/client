/** A host with a file column for the tests: a garden with plants, the rights of two people, and a media store in the memory. */

import { blobStore, memoryBytes } from "@mark1russell7/backup";
import { createRegistry, invokePath, outputValue, type ProcedureContext, type ProcedureRegistry } from "@procedures/client";
import { createMediaModule, type HostMediaStore } from "@procedures/media";
import { mediaStore, type MediaStoreOptions } from "@procedures/media/store";
import type { MediaCall } from "@procedures/media/upload";
import type { Catalog, SchemaChange } from "../src/catalog/index.js";
import { schemaAlgebra } from "../src/catalog/index.js";
import { openDatastore, type Datastore } from "../src/contract/index.js";
import type { FileCell, SourceFile } from "../src/file-cell/index.js";
import type { FileCellHost } from "../src/file-cell/read.js";
import { memoryAdapter } from "../src/memory/index.js";
import { createDatastoreModule } from "../src/module.js";

export const STORE = "garden";
export const PLANTS = "tbl-plants0000";
export const PHOTOS = "col-photos0000";
export const LABEL = "col-label00000";

/** A table with a text column and a file column. The stored name of the file column is not its name. */
export const FILE_CATALOG: Catalog = {
  workspace: STORE,
  tables: [{ id: PLANTS, name: "plants", title: "Plants", kind: "table", stored: "plants" }],
  columns: [
    { id: LABEL, table: PLANTS, name: "label", stored: "s_label", type: "text", order: 0 },
    { id: PHOTOS, table: PLANTS, name: "photos", stored: "s_photos", type: "file", order: 1 },
  ],
  links: [],
};

export const cellOf = (row: string, column: string = PHOTOS): FileCell => ({ store: STORE, table: PLANTS, row, column });

/** This function makes a file as a page gets it from a drop. */
export const sourceFile = (name: string, type: string, content: string | Uint8Array<ArrayBuffer>): SourceFile => new File([content], name, { type });

/** The person of a call, from the metadata that a server sets. */
export const callerOf = (context: ProcedureContext): string => String((context.metadata as Readonly<Record<string, unknown>>)["person"]);

export interface Garden {
  readonly registry: ProcedureRegistry;
  readonly store: Datastore<SchemaChange>;
  readonly media: HostMediaStore;
  /** The places that the host was asked for. */
  readonly asked: Parameters<FileCellHost["rowOf"]>[0][];
  /** The calls of the media store that the read of a cell made. */
  readonly touched: string[];
  /** This function calls the procedures as a person. */
  readonly as: (person: string) => MediaCall;
  /** This function writes the files of a row. */
  readonly save: (row: string, photos: unknown) => Promise<void>;
}

/** This function makes the host. Ada reads each row. Ben reads only the row `open`. */
export function garden(options: MediaStoreOptions = {}): Garden {
  const media = mediaStore(blobStore(memoryBytes()), options);
  const store = openDatastore({ catalog: FILE_CATALOG, adapter: memoryAdapter(), changes: schemaAlgebra(STORE) });
  const asked: Garden["asked"] = [];
  const touched: string[] = [];
  const files: FileCellHost = {
    rowOf: async (place, context) => {
      asked.push(place);
      const person = callerOf(context);
      if (place.store !== STORE || (person !== "ada" && !(person === "ben" && place.row === "open"))) return undefined;
      const row = await store.collection(PLANTS).get(place.row);
      return row && { catalog: store.catalog, row };
    },
    media: {
      open: (name) => (touched.push("open"), media.open(name)),
      read: (...args) => (touched.push("read"), media.read(...args)),
    },
  };
  const registry = createRegistry(createDatastoreModule({ files }), createMediaModule({ store: media }));
  return {
    registry,
    store,
    media,
    asked,
    touched,
    as: (person) => async (path, input) => outputValue(await invokePath([...path], input, { registry, metadata: { person } })),
    save: async (row, photos) => void (await store.collection(PLANTS).set(row, { id: row, values: { s_label: row, s_photos: photos } })),
  };
}
