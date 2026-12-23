/** The writes of the adapter: one mutation for each row, with its cells in the arguments that the service has. */

import { isRecord } from "@mark1russell7/optional/read";
import { canonicalJson } from "@mark1russell7/rigor-generators";
import type { DatastoreRow } from "../contract/adapter.js";
import { DatastoreRefusal } from "../contract/refusal.js";
import { GraphqlError, type GraphqlProblem } from "./call.js";
import { inputValue, mutationPlace, type InputPlace, type ModelColumn, type TypeModel } from "./model.js";
import { needsMore, type GraphqlField, type GraphqlSchema } from "./schema.js";

/** One mutation with its variables. */
export interface Mutation {
  readonly field: GraphqlField;
  readonly values: Readonly<Record<string, unknown>>;
}

/** This function puts a value at a path of an object. */
export function put(target: Record<string, unknown>, [name, ...rest]: readonly string[], value: unknown): void {
  if (rest.length === 0) target[name!] = value;
  else put((target[name!] ??= {}) as Record<string, unknown>, rest, value);
}

const refuse = (why: string): never => {
  throw new DatastoreRefusal("READ_ONLY", why);
};

/** This function gives the mutation, or refuses the write when an argument that the service needs has no value. */
const complete = ({ type }: TypeModel, field: GraphqlField, values: Readonly<Record<string, unknown>>): Mutation =>
  needsMore(field.args, Object.keys(values)) ? refuse(`The mutation ${field.name} of the type ${type.name} needs an argument that a row does not have`) : { field, values };

/** This function puts the id of a row in the variables of a mutation. */
function putId(schema: GraphqlSchema, model: TypeModel, field: GraphqlField, id: string, values: Record<string, unknown>): void {
  const place = mutationPlace(schema, model, field, "id") ?? refuse(`The mutation ${field.name} takes no id, so the service gives the ids of the type ${model.type.name}`);
  const own = inputValue(schema, place.type, id, true) ?? refuse(`The mutation ${field.name} has the type ${place.type.text} for the id, and the id of the row is not of it`);
  put(values, place.path, own);
}

/** This function gives the value of a cell for its input. An input with no value is `undefined`. */
function cellInput(schema: GraphqlSchema, field: GraphqlField, { name, isLink }: ModelColumn, place: InputPlace | undefined, value: unknown, old: unknown): unknown {
  const isChanged = canonicalJson(value) !== canonicalJson(old);
  if (place === undefined) return isChanged ? refuse(`The mutation ${field.name} has no input for the field ${name}`) : undefined;
  if (value === null) {
    if (!isChanged) return undefined;
    return place.type.isRequired ? refuse(`The mutation ${field.name} needs a value for the field ${name}`) : null;
  }
  return inputValue(schema, place.type, value, isLink) ?? refuse(`The mutation ${field.name} has the type ${place.type.text} for the field ${name}, and the value is not of it`);
}

/**
 * This function gives the mutation that saves a row.
 *
 * @param old - The row before the write, or nothing for a new row.
 * @throws DatastoreRefusal with the code `READ_ONLY` when the service cannot save each changed cell. Then no mutation goes out.
 */
export function saveMutation(schema: GraphqlSchema, model: TypeModel, row: DatastoreRow, old: DatastoreRow | undefined): Mutation {
  const own = old === undefined ? model.create : model.update;
  const field = own ?? model.save ?? refuse(`The service has no mutation that ${old === undefined ? "makes" : "changes"} an object of the type ${model.type.name}`);
  const other = Object.keys(row.values).find((name) => (row.values[name] ?? null) !== null && !model.columns.some((column) => column.name === name));
  if (other !== undefined) refuse(`The type ${model.type.name} has no field ${other}`);
  const values: Record<string, unknown> = {};
  putId(schema, model, field, row.id, values);
  for (const column of model.columns) {
    const place = mutationPlace(schema, model, field, column);
    const input = cellInput(schema, field, column, place, row.values[column.name] ?? null, old?.values[column.name] ?? null);
    if (input !== undefined) put(values, place!.path, input);
  }
  return complete(model, field, values);
}

/** This function gives the mutation that deletes a row. */
export function deleteMutation(schema: GraphqlSchema, model: TypeModel, id: string): Mutation {
  const field = model.delete ?? refuse(`The service has no mutation that deletes an object of the type ${model.type.name}`);
  const values: Record<string, unknown> = {};
  putId(schema, model, field, id, values);
  return complete(model, field, values);
}

/** The fields of a result that can hold the errors of the input. */
const PROBLEMS = ["errors", "userErrors"];

/** This function gives the fields of the result of a mutation: its type, and the errors that it holds. */
export function resultSelection(schema: GraphqlSchema, { type }: GraphqlField): string {
  if (type.kind === "SCALAR" || type.kind === "ENUM") return "";
  const held = schema.types.get(type.name)!.fields.filter((field) => PROBLEMS.includes(field.name) && !needsMore(field.args, []) && schema.types.get(field.type.name)?.fields.some(({ name }) => name === "message"));
  return ["__typename", ...held.map(({ name }) => `${name} { message }`)].join(" ");
}

/**
 * This function tells if a mutation did its work. The result `false` tells that it did not.
 *
 * @throws GraphqlError when the result holds errors, or when its type is an error
 */
export function isDone(result: unknown): boolean {
  if (!isRecord(result)) return result !== false;
  const errors = PROBLEMS.flatMap((name) => (Array.isArray(result[name]) ? (result[name] as GraphqlProblem[]) : []));
  if (errors.length > 0) throw new GraphqlError(errors);
  const type = String(result["__typename"]);
  if (/(?:Error|Problem|Failure)$/.test(type)) throw new GraphqlError([{ message: `The result has the type ${type}` }]);
  return true;
}
