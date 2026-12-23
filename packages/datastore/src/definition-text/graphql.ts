/**
 * The GraphQL schema text of a catalog. The text has all tables, so a table or a field that is not in the text is a drop.
 *
 * | Part of the text | Part of the catalog |
 * | --- | --- |
 * | `type tasks { … }` | A table. A text in quotation marks before it is its title. |
 * | `title: String!` | A column. With the mark `!`, each row must have the cell. |
 * | `String`, `Float`, `Int`, `Boolean`, `Date`, `Link` | The types `text`, `number`, `number`, `yes-no`, `date` and `link`. |
 * | `Cell @type(name: "json")` | A column of a different type. |
 * | `owner: people @link(back: "tasks", one: true, onDelete: cascade)` | A link. Each part of `@link` is optional. |
 * | `@name(is: "my table")` | A name that GraphQL does not permit. |
 * | `@was(name: "people")` | The name before a rename. Without it, a new name is a drop and a new record. |
 */

import { GraphQLError, Kind, parse, type ConstDirectiveNode, type ConstValueNode, type FieldDefinitionNode, type ObjectTypeDefinitionNode } from "graphql";
import { DELETE_RULES, type Catalog, type DeleteRule } from "../catalog/records.js";
import { namesWithout } from "../graphql-face/names.js";
import { checkDraft, draftOf, matchDraft, placesOf, START, type Draft, type DraftColumn, type DraftLink, type DraftTable, type TextProblem } from "./draft.js";
import { thrownAs } from "../thrown.js";

const TYPES: ReadonlyMap<string, string> = new Map([
  ["String", "text"],
  ["Float", "number"],
  ["Int", "number"],
  ["Boolean", "yes-no"],
  ["Date", "date"],
  ["Link", "link"],
]);

/** The scalar of a column whose type has no scalar of its own. */
const CELL = "Cell";

/** The names that a table cannot have in the text. */
const OWN_NAMES: ReadonlySet<string> = new Set([...TYPES.keys(), CELL, "ID", "Query", "Mutation", "Subscription"]);

/** The most tokens of a text. */
const MOST_TOKENS = 100_000;

/** The parts of each directive, with the kinds of value that each one takes. */
const DIRECTIVES: Readonly<Record<string, Readonly<Record<string, "text" | "yes-no" | "rule">>>> = {
  name: { is: "text" },
  was: { name: "text" },
  type: { name: "text" },
  link: { back: "text", one: "yes-no", onDelete: "rule" },
};

/** The values of the directives of a type or a field. */
interface Marks {
  readonly name?: string;
  readonly was?: string;
  readonly type?: string;
  readonly link?: Partial<DraftLink>;
}

/** This function gives the value of an argument, or `undefined` for a value of a wrong kind. */
function valueOf(kind: "text" | "yes-no" | "rule", value: ConstValueNode): string | boolean | undefined {
  if (kind === "yes-no") return value.kind === Kind.BOOLEAN ? value.value : undefined;
  if (kind === "text") return value.kind === Kind.STRING && value.value !== "" ? value.value : undefined;
  return value.kind === Kind.ENUM && DELETE_RULES.includes(value.value as DeleteRule) ? value.value : undefined;
}

const KIND_WORDS = { "text": "a text", "yes-no": "true or false", "rule": `one of ${DELETE_RULES.join(", ")}` } as const;

/** This function reads the draft of a GraphQL schema text. */
export function draftOfGraphql(catalog: Catalog, text: string): Draft {
  const problems: TextProblem[] = [];
  const placeAt = placesOf(text);
  const at = (node: { readonly loc?: { readonly start: number } | undefined }) => placeAt(node.loc!.start);
  const refuse = (node: Parameters<typeof at>[0], problem: string): void => void problems.push({ ...at(node), problem });

  /** This function gives the values of the directives of a type or a field. */
  const directives = (nodes: readonly ConstDirectiveNode[] | undefined, permitted: readonly string[]): Marks => {
    const found: Record<string, unknown> = {};
    for (const node of nodes ?? []) {
      const name = node.name.value;
      if (!permitted.includes(name)) refuse(node, `The directive "@${name}" has no meaning here. This place takes ${permitted.map((one) => `@${one}`).join(", ")}`);
      else if (Object.hasOwn(found, name)) refuse(node, `The directive "@${name}" comes two times`);
      else {
        const parts = DIRECTIVES[name]!;
        const link: Record<string, string | boolean> = {};
        found[name] = name === "link" ? link : undefined;
        for (const { name: part, value, loc } of node.arguments ?? []) {
          const kind = Object.hasOwn(parts, part.value) ? parts[part.value] : undefined;
          const own = kind === undefined ? undefined : valueOf(kind, value);
          if (kind === undefined) refuse({ loc }, `The directive "@${name}" has no part "${part.value}". It takes ${Object.keys(parts).join(", ")}`);
          else if (own === undefined) refuse(value, `The part "${part.value}" of "@${name}" takes ${KIND_WORDS[kind]}`);
          else if (name === "link") link[part.value] = own;
          else found[name] = own;
        }
        if (name !== "link" && (node.arguments ?? []).length === 0) refuse(node, `The directive "@${name}" needs its part "${Object.keys(parts)[0]}"`);
      }
    }
    return found;
  };

  const columnOf = (node: FieldDefinitionNode, tables: ReadonlyMap<string, string>): DraftColumn | undefined => {
    const required = node.type.kind === Kind.NON_NULL_TYPE;
    const type = node.type.kind === Kind.NON_NULL_TYPE ? node.type.type : node.type;
    if (node.description !== undefined) refuse(node.description, "The catalog keeps no title of a column. Remove this text");
    if ((node.arguments ?? []).length > 0) refuse(node.arguments![0]!, "A column takes no arguments");
    if (type.kind === Kind.LIST_TYPE) {
      refuse(type, 'A list is not a column. For the other side of a link, write @link(back: "…") on the field that points here');
      return undefined;
    }
    const target = type.name.value;
    const isRef = tables.has(target);
    const { name, was, type: named, link } = directives(node.directives, ["name", "was", ...(isRef ? ["link"] : target === CELL ? ["type"] : [])]);
    const own = target === CELL ? named : TYPES.get(target);
    if (!isRef && own === undefined) {
      refuse(type, target === CELL ? 'The scalar "Cell" needs the type of the column: @type(name: "…")' : target === "ID" ? "Each row has its id already. Remove this field" : `No scalar and no type of the text has the name "${target}"`);
      return undefined;
    }
    return {
      name: name ?? node.name.value,
      ...(was !== undefined && { was }),
      type: isRef ? "ref" : own!,
      required,
      place: at(node.name),
      ...(isRef && { link: { ...link, table: tables.get(target)! } }),
    };
  };

  let types: readonly ObjectTypeDefinitionNode[] = [];
  try {
    // A text with no definition is a catalog with no table, and the parser of GraphQL refuses it
    const definitions = text.replace(/#.*/g, "").trim() === "" ? [] : parse(text, { maxTokens: MOST_TOKENS }).definitions;
    types = definitions.filter((node): node is ObjectTypeDefinitionNode => {
      if (node.kind !== Kind.OBJECT_TYPE_DEFINITION) refuse(node, 'The text has only types: "type people { … }"');
      else if (OWN_NAMES.has(node.name.value)) refuse(node.name, `The name "${node.name.value}" has a meaning of its own. Write a different name, with @name(is: "${node.name.value}")`);
      else return true;
      return false;
    });
  } catch (error) {
    const { locations, message } = thrownAs(error, GraphQLError);
    problems.push({ ...(locations?.[0] ?? START), problem: message });
  }
  const heads = types.map((node) => ({ node, ...directives(node.directives, ["name", "was"]) }));
  const names = new Map(heads.map(({ node, name }) => [node.name.value, name ?? node.name.value]));
  const tables = heads.map(({ node, was }): DraftTable => {
    if ((node.interfaces ?? []).length > 0) refuse(node.interfaces![0]!, "A table has no interface");
    return {
      name: names.get(node.name.value)!,
      ...(was !== undefined && { was }),
      ...(node.description !== undefined && { title: node.description.value }),
      columns: (node.fields ?? []).flatMap((field) => columnOf(field, names) ?? []),
      place: at(node.name),
    };
  });
  matchDraft(catalog, tables, problems);
  checkDraft(catalog, tables, problems);
  return { tables, problems };
}

/** This function writes the tables of a catalog as a GraphQL schema text. */
export function graphqlOfCatalog(catalog: Catalog): string {
  const tables = draftOf(catalog);
  const quoted = (text: string): string => JSON.stringify(text);
  const typeName = namesWithout(OWN_NAMES);
  const types = new Map(tables.map(({ name }) => [name, typeName(name)]));
  const scalars = new Map([...TYPES].map(([scalar, type]) => [type, scalar]).reverse() as [string, string][]);
  const renamed = (shown: string, name: string): string => (shown === name ? "" : ` @name(is: ${quoted(name)})`);
  const blocks = tables.map(({ name, title, columns }) => {
    const fieldName = namesWithout([]);
    const lines = columns.map((column) => {
      const { link, type, required } = column;
      const field = fieldName(column.name);
      const own = link !== undefined ? types.get(link.table)! : (scalars.get(type) ?? CELL);
      const parts = link === undefined ? (scalars.has(type) ? "" : ` @type(name: ${quoted(type)})`) : ` @link(back: ${quoted(link.back!)}${link.one ? ", one: true" : ""}, onDelete: ${link.onDelete})`;
      return `  ${field}: ${own}${required ? "!" : ""}${renamed(field, column.name)}${parts}`;
    });
    const head = `${title === name ? "" : `${quoted(title!)}\n`}type ${types.get(name)!}${renamed(types.get(name)!, name)}`;
    return lines.length === 0 ? head : `${head} {\n${lines.join("\n")}\n}`;
  });
  return blocks.length === 0 ? "" : `${blocks.join("\n\n")}\n`;
}
