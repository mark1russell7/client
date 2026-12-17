/** The form of a typed change of a catalog. The schema of it is `SchemaChangeSchema`, and `applyChanges` applies it. */

import type { ColumnRecord, DeleteRule, LinkRecord, ONE_CARDINALITIES, Side, Stamp, TableRecord } from "./records.js";

/** A change with the person and the time of it. A new record keeps the stamp in `by` and `at`, and a changed record in `changed`. */
export interface Stamped {
  readonly stamp?: Stamp | undefined;
}

/** The program of a formula with the type of its result. A change with a program replaces the two. */
export interface Formula {
  readonly result?: string | undefined;
  readonly program?: Readonly<Record<string, unknown>> | undefined;
}

/** The id and the name of a new `ref` column. */
export interface NewRefColumn {
  readonly id: string;
  readonly name: string;
}

/** One side of a new link from many to many: its table, its name, and its column in the join table. */
export interface NewManySide {
  readonly table: string;
  readonly name: string;
  readonly column: NewRefColumn;
}

/** One typed change of a catalog. `set-records` is for a catalog from a different source and for an undo that no other change can say. */
export type SchemaChange =
  | ({ readonly op: "add-table"; readonly id: string; readonly name: string; readonly title: string } & Stamped)
  | ({ readonly op: "rename-table"; readonly table: string; readonly name: string; readonly title?: string | undefined } & Stamped)
  | ({ readonly op: "drop-table"; readonly table: string } & Stamped)
  | ({ readonly op: "add-view"; readonly id: string; readonly name: string; readonly title: string; readonly query: Readonly<Record<string, unknown>>; readonly kept?: boolean | undefined } & Stamped)
  | ({ readonly op: "set-view"; readonly view: string; readonly query?: Readonly<Record<string, unknown>> | undefined; readonly kept?: boolean | undefined } & Stamped)
  | ({ readonly op: "add-column"; readonly id: string; readonly table: string; readonly name: string; readonly type: string; readonly required?: boolean | undefined; readonly order?: number | undefined } & Formula & Stamped)
  | ({ readonly op: "rename-column"; readonly column: string; readonly name: string } & Stamped)
  | ({ readonly op: "set-column"; readonly column: string; readonly type?: string | undefined; readonly required?: boolean | undefined } & Formula & Stamped)
  | ({ readonly op: "move-column"; readonly column: string; readonly order: number } & Stamped)
  | ({ readonly op: "drop-column"; readonly column: string } & Stamped)
  | ({
      readonly op: "add-link";
      readonly id: string;
      readonly cardinality: (typeof ONE_CARDINALITIES)[number];
      readonly left: { readonly table: string; readonly name: string };
      readonly right: { readonly table: string; readonly column: NewRefColumn };
      readonly onDelete: DeleteRule;
    } & Stamped)
  | ({
      readonly op: "add-many-link";
      readonly id: string;
      readonly join: { readonly id: string; readonly name: string; readonly title?: string | undefined };
      readonly left: NewManySide;
      readonly right: NewManySide;
      readonly onDelete: DeleteRule;
    } & Stamped)
  | ({ readonly op: "rename-end"; readonly link: string; readonly side: Side; readonly name: string } & Stamped)
  | ({ readonly op: "set-link"; readonly link: string; readonly cardinality?: (typeof ONE_CARDINALITIES)[number] | undefined; readonly onDelete?: DeleteRule | undefined } & Stamped)
  | ({ readonly op: "drop-link"; readonly link: string } & Stamped)
  | ({ readonly op: "restore"; readonly record: string; readonly parts: readonly string[] } & Stamped)
  | { readonly op: "set-records"; readonly tables?: readonly TableRecord[] | undefined; readonly columns?: readonly ColumnRecord[] | undefined; readonly links?: readonly LinkRecord[] | undefined };
