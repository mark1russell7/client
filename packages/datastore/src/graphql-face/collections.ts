/**
 * The collections of documents in the GraphQL schema of one caller. Only a collection that the host permits is in it.
 *
 * | Part of the collection | Part of the schema |
 * | --- | --- |
 * | A collection | A type, and a field of `Query` with `where`, `order` and `limit`. |
 * | The id of a document | The field `_id`. |
 * | A text, a number or a yes-no | A field with a scalar. It can be empty, because a document can have a value of a different type. |
 * | An object with fields | A field with its own type. |
 * | A list of objects with fields, or of single values | A list. An absent list and an empty list are both `[]`. |
 *
 * A filter and an order read the single values of the document, and a nested one has the name `buyer_city`. A field that
 * `document-query/1` cannot read is not in the schema. Examples are a field with no type and a name that two fields have.
 */

import { GraphQLID, GraphQLList, GraphQLNonNull, GraphQLObjectType, type GraphQLFieldConfig, type GraphQLScalarType } from "graphql";
import { isLive, type Catalog } from "../catalog/records.js";
import { recordsIn, type ContainerRecord, type FieldRecord } from "../catalog/shapes.js";
import type { Datastore } from "../contract/datastore.js";
import { documentForms, type DocumentField } from "../document/form.js";
import { cellTypeOf } from "../document/mapping.js";
import { DOCUMENT_CELLS } from "../document/query.js";
import { namesWithout } from "./names.js";

/**
 * The collections of a store that a GraphQL request can read. `may` is the decision of the host about a collection, or
 * about a field of it. A nested field needs the right on each field that holds it. A request writes no document.
 */
export interface GraphqlCollections {
  readonly documents: Datastore["documents"];
  readonly may: (container: ContainerRecord, field?: FieldRecord) => boolean;
}

/** One field of a type of a collection. `path` has the names of `document-query/1`, from the document or from the item of the nearest list. */
export type CollectionField =
  | { readonly kind: "id" }
  | { readonly kind: "cell"; readonly path: string; readonly type: GraphQLScalarType }
  | { readonly kind: "object"; readonly fields: CollectionFields; readonly type: GraphQLObjectType }
  | CollectionList;

/** A list in a document. A list of single values has no fields. */
export interface CollectionList {
  readonly kind: "list";
  readonly path: string;
  readonly fields?: CollectionFields;
  readonly type: GraphQLObjectType | GraphQLScalarType;
}

/** The fields of a type by their names in the schema. */
export type CollectionFields = ReadonlyMap<string, CollectionField>;

/** One collection of the schema of a caller. */
export interface FaceCollection {
  readonly record: ContainerRecord;
  readonly type: GraphQLObjectType;
  readonly fields: CollectionFields;
  /** The single values that a filter and an order can read: the name in the schema, the path and the scalar. */
  readonly cells: readonly (readonly [name: string, path: string, type: GraphQLScalarType])[];
}

/** This function gives the path of each live field of a source. Two fields can have one path, because a name can have a dot. */
const pathsOf = (level: readonly DocumentField[], nameOf: (field: DocumentField) => string, start = ""): string[] =>
  level.flatMap((field) => {
    if (field.dropped) return [];
    const path = `${start}${nameOf(field)}`;
    return [path, ...(field.value.type === "object" ? pathsOf(field.fields ?? [], nameOf, `${path}.`) : [])];
  });

/** This function gives the paths that only one field has. */
const onePaths = (paths: readonly string[]): ReadonlySet<string> => new Set(paths.filter((path) => paths.indexOf(path) === paths.lastIndexOf(path)));

/** This function gives the configuration of the field of a type. */
function outputOf(field: CollectionField): GraphQLFieldConfig<unknown, unknown> {
  if (field.kind === "id") return { type: new GraphQLNonNull(GraphQLID) };
  if (field.kind === "cell") return { type: field.type };
  if (field.kind === "object") return { type: new GraphQLNonNull(field.type) };
  return { type: new GraphQLNonNull(new GraphQLList(field.fields === undefined ? field.type : new GraphQLNonNull(field.type))) };
}

/** This function makes the type of some fields. */
const typeOf = (name: string, fields: CollectionFields, description?: string): GraphQLObjectType =>
  new GraphQLObjectType({ name, description, fields: Object.fromEntries([...fields].map(([field, one]) => [field, outputOf(one)])) });

/**
 * This function gives the collections that the caller can read.
 *
 * @param typeName - It gives each type a name that no other type of the schema has.
 * @param scalars - The scalar of each type of a cell.
 */
export function collectionsOf(catalog: Catalog, { may }: Pick<GraphqlCollections, "may">, typeName: (name: string) => string, scalars: ReadonlyMap<string, GraphQLScalarType>): FaceCollection[] {
  const records = new Map(recordsIn(catalog, "fields").map((field) => [field.id, field]));
  const nameOf = ({ id }: DocumentField): string => records.get(id)!.name;
  const scalarOf = (value: DocumentField["value"]): GraphQLScalarType | undefined => scalars.get(cellTypeOf(value) ?? "");
  const forms = documentForms(catalog);

  return recordsIn(catalog, "containers").flatMap((record): FaceCollection[] => {
    if (record.shape !== "document" || !isLive(record) || !may(record)) return [];
    /** This function reads a level. `good` has the paths of the source that one field has, and `start` is the path of the object of the level. */
    const levelOf = (level: readonly DocumentField[], owner: string, good: ReadonlySet<string>, start = "", fields = new Map<string, CollectionField>()): Map<string, CollectionField> => {
      const fieldName = namesWithout(fields.keys());
      for (const field of level) {
        const path = `${start}${nameOf(field)}`;
        if (field.dropped || !good.has(path) || !may(record, records.get(field.id)!)) continue;
        const found = collectionFieldOf(field, `${owner}_${nameOf(field)}`, path, good);
        if (found !== undefined) fields.set(fieldName(nameOf(field)), found);
      }
      return fields;
    };
    /** This function gives the field of the schema of a field of a document, or nothing for a value that no query reads. */
    const collectionFieldOf = ({ value, fields }: DocumentField, owner: string, path: string, good: ReadonlySet<string>): CollectionField | undefined => {
      const own = scalarOf(value);
      if (own !== undefined) return { kind: "cell", path, type: own };
      if (value.type === "object") {
        const inner = levelOf(fields ?? [], owner, good, `${path}.`);
        return inner.size === 0 ? undefined : { kind: "object", fields: inner, type: typeOf(typeName(owner), inner) };
      }
      if (value.type !== "array" || value.items === undefined) return undefined;
      const item = scalarOf(value.items);
      if (item !== undefined) return { kind: "list", path, type: item };
      if (value.items.type !== "object") return undefined;
      const paths = pathsOf(fields ?? [], nameOf);
      // A field with this name takes the name of the place of an item, and the order of the items needs the place.
      if (paths.includes(DOCUMENT_CELLS.place)) return undefined;
      const inner = levelOf(fields ?? [], owner, onePaths(paths));
      return inner.size === 0 ? undefined : { kind: "list", path, fields: inner, type: typeOf(typeName(owner), inner) };
    };

    const level = forms.get(record.id)!.fields;
    const paths = pathsOf(level, nameOf);
    // A field with this name takes the name of the id of the document, so no query can join a document and its lists.
    if (paths.includes(DOCUMENT_CELLS.id)) return [];
    const name = typeName(record.name);
    const fields = levelOf(level, name, onePaths(paths), "", new Map([[DOCUMENT_CELLS.id, { kind: "id" }]]));
    const cellName = namesWithout([DOCUMENT_CELLS.id]);
    const cellsOf = (level: CollectionFields, start: string): [string, string, GraphQLScalarType][] =>
      [...level].flatMap(([own, field]): [string, string, GraphQLScalarType][] =>
        field.kind === "cell" ? [[cellName(`${start}${own}`), field.path, field.type]] : field.kind === "object" ? cellsOf(field.fields, `${start}${own}_`) : [],
      );
    return [{ record, type: typeOf(name, fields, record.title), fields, cells: [[DOCUMENT_CELLS.id, DOCUMENT_CELLS.id, GraphQLID], ...cellsOf(fields, "")] }];
  });
}
