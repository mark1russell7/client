/** The schema of a GraphQL service as the definitions of a container: its types, its fields and its operations. */

import type { ValueType } from "../catalog/shapes.js";
import type { ContainerDraft, FieldDraft, OperationDraft, TypeDraft } from "../source/import.js";
import { operationsOf, type GraphqlField, type GraphqlInput, type GraphqlRef, type GraphqlSchema, type GraphqlType } from "./schema.js";

/** The value of each known scalar. A scalar that is not here can have each JSON value. */
const SCALARS: Readonly<Record<string, ValueType>> = {
  ID: { type: "string" },
  String: { type: "string" },
  Int: { type: "integer" },
  Float: { type: "number" },
  Boolean: { type: "boolean" },
  Date: { type: "string", format: "date" },
  DateTime: { type: "string", format: "date-time" },
  Time: { type: "string", format: "time" },
  UUID: { type: "string", format: "uuid" },
  URL: { type: "string", format: "uri" },
  URI: { type: "string", format: "uri" },
};

/** The value of a type that is not an object of the service. The format tells its kind, so it is not a table. */
const KINDS: Readonly<Partial<Record<GraphqlType["kind"], ValueType>>> = {
  ENUM: { type: "string", format: "enum" },
  INPUT_OBJECT: { type: "object", format: "input" },
  INTERFACE: { type: "object", format: "interface" },
  UNION: { type: "object", format: "union" },
};

/** This function gives the value of a type. A list has the value of its items. */
function valueOf({ name, kind, isList }: GraphqlRef): ValueType {
  const one: ValueType = kind === "SCALAR" ? (SCALARS[name] ?? {}) : kind === "ENUM" ? { type: "string" } : { type: "object" };
  return isList ? { type: "array", items: one } : one;
}

const inputDraft = ({ name, type, isNeeded }: GraphqlInput): FieldDraft => ({ name, value: valueOf(type), of: type.name, required: isNeeded });
const fieldDraft = ({ name, type, args }: GraphqlField): FieldDraft => ({ name, value: valueOf(type), of: type.name, required: type.isRequired, arguments: args.map(inputDraft) });

/** This function makes the draft of a type. An enum has its values as fields. */
function typeDraft({ name, kind, fields, inputs, values }: GraphqlType): TypeDraft {
  const value = kind === "SCALAR" ? { ...SCALARS[name], format: SCALARS[name]?.format ?? "scalar" } : (KINDS[kind] ?? { type: "object" });
  return { name, value, fields: [...fields.map(fieldDraft), ...inputs.map(inputDraft), ...values.map((one) => ({ name: one }))] };
}

/** The scalars of each GraphQL service. */
const BUILT_IN = new Set(["ID", "String", "Int", "Float", "Boolean"]);

/**
 * This function gives the definitions of a service for `importChanges`. A type of the introspection is not in it. An
 * operation with the name of a type or of an earlier operation gets its kind in front, for example `mutation.book`.
 */
export function graphqlDraft({ name, title, schema }: { readonly name: string; readonly title: string; readonly schema: GraphqlSchema }): ContainerDraft {
  const roots = new Set([schema.query, schema.mutation, schema.subscription]);
  const types = [...schema.types.values()].filter((type) => !type.name.startsWith("__") && !roots.has(type.name) && !BUILT_IN.has(type.name));
  const used = new Set(types.map((type) => type.name));
  const operations = (["query", "mutation", "subscription"] as const).flatMap((operation) =>
    operationsOf(schema, operation).map((field): OperationDraft => {
      const own = used.has(field.name) ? `${operation}.${field.name}` : field.name;
      used.add(own);
      return { ...fieldDraft(field), name: own, operation };
    }),
  );
  return { shape: "graphql", name, title, types: types.map(typeDraft), operations };
}
