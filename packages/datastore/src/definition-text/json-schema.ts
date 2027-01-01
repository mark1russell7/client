/**
 * The JSON Schema text of a catalog, in draft 2020-12. The text has all tables, so a table or a property that is not in the
 * text is a drop.
 *
 * | Part of the text | Part of the catalog |
 * | --- | --- |
 * | `$defs.<name>` with `"type": "object"` | A table. Its `title` is the title of the table. |
 * | `properties.<name>` and `required` | A column, and the columns whose cell each row must have. |
 * | `string`, `number`, `integer`, `boolean` | The types `text`, `number`, `number` and `yes-no`. |
 * | `string` with the format `date` or `uri` | The types `date` and `link`. |
 * | `x-type` | A column of a different type. |
 * | `"$ref": "#/$defs/people"` with `x-link` | A link. The parts `back`, `one` and `onDelete` of `x-link` are optional. |
 * | `x-was` | The name before a rename. Without it, a new name is a drop and a new record. |
 *
 * A keyword that is not in this table is a problem, because the catalog does not keep it.
 */

import { formatPointer, parsePointer } from "@mark1russell7/optional/read";
import { parseTree, printParseErrorCode, type Node, type ParseError } from "jsonc-parser";
import { DELETE_RULES, type Catalog, type DeleteRule } from "../catalog/records.js";
import { checkDraft, draftOf, matchDraft, placesOf, START, type Draft, type DraftColumn, type DraftLink, type DraftTable, type TextProblem } from "./draft.js";

/** The dialect of the text. */
const DIALECT = "https://json-schema.org/draft/2020-12/schema";

const REF = "#/$defs/";

/** The type and the format of each type of a column that JSON Schema knows. */
const FORMS: ReadonlyMap<string, { readonly type: string; readonly format?: string }> = new Map([
  ["text", { type: "string" }],
  ["number", { type: "number" }],
  ["yes-no", { type: "boolean" }],
  ["date", { type: "string", format: "date" }],
  ["link", { type: "string", format: "uri" }],
]);

const TYPE_OF: ReadonlyMap<string, string> = new Map([...[...FORMS].map(([own, { type, format = "" }]) => [`${type} ${format}`, own] as const), ["integer ", "number"]]);

/** The words of the errors of the parser, for example `CommaExpected` as `comma expected`. */
const words = (code: string): string => code.replace(/(?<=[a-z])(?=[A-Z])/g, " ").toLowerCase();

/** This function reads the draft of a JSON Schema text. */
export function draftOfJsonSchema(catalog: Catalog, text: string): Draft {
  const problems: TextProblem[] = [];
  const placeAt = placesOf(text);
  const refuse = (node: Pick<Node, "offset">, problem: string): void => void problems.push({ ...placeAt(node.offset), problem });

  /** This function gives the members of an object by name. It refuses each name that is not permitted, and each name that comes two times. */
  const members = (node: Node | undefined, what: string, permitted?: readonly string[]): Map<string, { readonly key: Node; readonly value: Node }> => {
    const found = new Map<string, { readonly key: Node; readonly value: Node }>();
    if (node === undefined) return found;
    if (node.type !== "object") refuse(node, `${what} is an object`);
    else {
      for (const { children } of node.children ?? []) {
        const [key, value] = children as [Node, Node];
        const name = String(key.value);
        if (found.has(name)) refuse(key, `The name "${name}" comes two times`);
        else if (permitted !== undefined && !permitted.includes(name)) refuse(key, `The catalog does not keep the keyword "${name}". ${what} takes ${permitted.join(", ")}`);
        else found.set(name, { key, value });
      }
    }
    return found;
  };
  /** This function gives the value of a member when it has the correct kind. */
  const read = <T extends string | boolean>(member: { readonly value: Node } | undefined, is: (value: unknown) => value is T, kind: string): T | undefined => {
    if (member === undefined || is(member.value.value)) return member?.value.value as T | undefined;
    refuse(member.value, `This value is ${kind}`);
    return undefined;
  };
  const isText = (value: unknown): value is string => typeof value === "string";
  const isName = (value: unknown): value is string => isText(value) && value !== "";
  const isYesNo = (value: unknown): value is boolean => typeof value === "boolean";
  const isRule = (value: unknown): value is DeleteRule => DELETE_RULES.includes(value as DeleteRule);

  /** This function gives the name of the table that a `$ref` points to. */
  const targetOf = (value: string): string | undefined => {
    if (!value.startsWith(REF)) return undefined;
    try {
      const names = parsePointer(`/${decodeURIComponent(value.slice(REF.length))}`);
      return names?.length === 1 ? names[0] : undefined;
    } catch {
      return undefined;
    }
  };

  const columnOf = (name: string, key: Node, node: Node, required: boolean): DraftColumn | undefined => {
    const isRef = node.children?.some(({ children }) => children?.[0]?.value === "$ref") === true;
    const own = members(node, `The column "${name}"`, isRef ? ["$ref", "x-link", "x-was"] : ["type", "format", "x-type", "x-was"]);
    const was = read(own.get("x-was"), isName, "the name before the rename");
    const column = { name, ...(was !== undefined && { was }), required, place: placeAt(key.offset) };
    const ref = own.get("$ref");
    if (ref !== undefined) {
      const table = isText(ref.value.value) ? targetOf(ref.value.value) : undefined;
      if (table === undefined) {
        refuse(ref.value, `A link points to a table of the text, for example "${REF}people"`);
        return undefined;
      }
      const parts = members(own.get("x-link")?.value, "The keyword x-link", ["back", "one", "onDelete"]);
      const [back, one, onDelete] = [read(parts.get("back"), isName, "a text"), read(parts.get("one"), isYesNo, "true or false"), read(parts.get("onDelete"), isRule, `one of ${DELETE_RULES.join(", ")}`)];
      const link: DraftLink = { table, ...(back !== undefined && { back }), ...(one !== undefined && { one }), ...(onDelete !== undefined && { onDelete }) };
      return { ...column, type: "ref", link };
    }
    if (node.type !== "object") return undefined;
    const named = own.get("x-type");
    if (named !== undefined) {
      const type = read(named, isName, "the type of the column");
      return type === undefined ? undefined : { ...column, type };
    }
    const [type, format] = [read(own.get("type"), isText, "a text"), read(own.get("format"), isText, "a text")];
    const known = TYPE_OF.get(`${type} ${format ?? ""}`);
    if (known === undefined) refuse(own.get("format")?.value ?? own.get("type")?.value ?? key, `The column "${name}" needs a type: string, number, integer or boolean, a string with the format date or uri, or x-type`);
    return known === undefined ? undefined : { ...column, type: known };
  };

  const errors: ParseError[] = [];
  const root = text.trim() === "" ? undefined : parseTree(text, errors, { disallowComments: true, allowTrailingComma: false });
  if (errors.length > 0) return { tables: [], problems: errors.slice(0, 1).map(({ error, offset }) => ({ ...placeAt(offset), problem: `The text is not JSON: ${words(printParseErrorCode(error))}` })) };
  if (root === undefined) return { tables: [], problems: [{ ...START, problem: "The text is not JSON. A catalog with no table is { \"$defs\": {} }" }] };
  const top = members(root, "The schema", ["$schema", "$defs"]);
  const dialect = top.get("$schema");
  if (dialect !== undefined && dialect.value.value !== DIALECT) refuse(dialect.value, `The dialect of the text is "${DIALECT}"`);
  if (root.type === "object" && !top.has("$defs")) refuse(root, 'The schema needs "$defs", with one part for each table');
  const tables = [...members(top.get("$defs")?.value, "The part $defs")].map(([name, { key, value }]): DraftTable => {
    const own = members(value, `The table "${name}"`, ["title", "type", "properties", "required", "x-was"]);
    const type = own.get("type");
    if (value.type === "object" && type?.value.value !== "object") refuse(type?.value ?? key, `The table "${name}" needs "type": "object"`);
    const [title, was] = [read(own.get("title"), isText, "a text"), read(own.get("x-was"), isName, "the name before the rename")];
    const properties = members(own.get("properties")?.value, "The keyword properties");
    const list = own.get("required")?.value;
    if (list !== undefined && list.type !== "array") refuse(list, "The keyword required is a list of names");
    const required = new Set<unknown>();
    for (const item of (list?.type === "array" && list.children) || []) {
      if (properties.has(String(item.value)) && isText(item.value)) required.add(item.value);
      else refuse(item, `The table "${name}" has no column with this name`);
    }
    return {
      name,
      ...(was !== undefined && { was }),
      ...(title !== undefined && { title }),
      columns: [...properties].flatMap(([column, part]) => columnOf(column, part.key, part.value, required.has(column)) ?? []),
      place: placeAt(key.offset),
    };
  });
  for (const { name, place, columns } of tables) {
    if (name === "") problems.push({ ...place, problem: "A table needs a name" });
    for (const column of columns) if (column.name === "") problems.push({ ...column.place, problem: "A column needs a name" });
  }
  matchDraft(catalog, tables, problems);
  checkDraft(catalog, tables, problems);
  return { tables, problems };
}

/** This function writes an object with its members in their order. `JSON.stringify` moves a name that is a number, for example `2026`, to the start. */
const objectText = (members: readonly (readonly [string, string])[], indent: string): string =>
  members.length === 0 ? "{}" : `{\n${members.map(([name, value]) => `${indent}  ${JSON.stringify(name)}: ${value}`).join(",\n")}\n${indent}}`;

/** This function writes the tables of a catalog as a JSON Schema text. */
export function jsonSchemaOfCatalog(catalog: Catalog): string {
  const tables = draftOf(catalog).map(({ name, title, columns }) => {
    const required = columns.filter((column) => column.required).map((column) => column.name);
    const properties = columns.map((column) => {
      const { link, type } = column;
      if (link === undefined) return [column.name, JSON.stringify(FORMS.get(type) ?? { "x-type": type })] as const;
      const { table, back, one, onDelete } = link;
      const target = encodeURIComponent(formatPointer([table]).slice(1));
      return [column.name, JSON.stringify({ "$ref": `${REF}${target}`, "x-link": { back, ...(one && { one }), onDelete } })] as const;
    });
    const parts: (readonly [string, string])[] = [["type", '"object"'], ["properties", objectText(properties, "      ")]];
    if (title !== name) parts.unshift(["title", JSON.stringify(title)]);
    if (required.length > 0) parts.push(["required", JSON.stringify(required)]);
    return [name, objectText(parts, "    ")] as const;
  });
  return `${objectText([["$schema", JSON.stringify(DIALECT)], ["$defs", objectText(tables, "  ")]], "")}\n`;
}
