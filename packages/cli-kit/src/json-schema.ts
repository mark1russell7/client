/**
 * The check of a JSON Schema that comes from a caller, for example in a command description.
 *
 * The functions of the fields read the words of a schema without a check. A wrong word there, for
 * example `"properties": 5`, gives an error that names no place. This check names the place.
 */

/** The words that hold one schema. `true` and `false` are also schemas. */
const ONE = ["additionalProperties", "additionalItems"];
/** The words that hold a list of schemas. */
const LIST = ["anyOf", "oneOf", "allOf", "prefixItems"];
/** The words that hold a record of schemas. */
const RECORD = ["properties", "definitions", "$defs"];
/** The words that hold a text. */
const TEXT = ["$ref", "description"];

/** This function tells whether a value is an object that is no list. */
function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** This function tells whether a value is a list of texts. */
function isTextList(value: unknown): boolean {
  return Array.isArray(value) && value.every((one) => typeof one === "string");
}

/**
 * This function gives the text of the first wrong place of a JSON Schema, or undefined for a good
 * one. It reads only the words that the command line uses. It uses no recursion, so a deep schema
 * does not fill the stack.
 */
export function jsonSchemaProblem(schema: unknown): string | undefined {
  const left: { at: string; node: unknown }[] = [{ at: "the schema", node: schema }];
  for (let next = left.pop(); next !== undefined; next = left.pop()) {
    const { at, node } = next;
    if (typeof node === "boolean") continue;
    if (!isObject(node)) return `${at} is not a JSON Schema: it needs an object`;
    const put = (word: string, value: unknown): void => void left.push({ at: at === "the schema" ? word : `${at}.${word}`, node: value });
    const wrong = (word: string, needs: string): string => `${at === "the schema" ? word : `${at}.${word}`} needs ${needs}`;
    for (const word of TEXT) {
      if (node[word] !== undefined && typeof node[word] !== "string") return wrong(word, "a text");
    }
    if (node["type"] !== undefined && typeof node["type"] !== "string" && !isTextList(node["type"])) return wrong("type", "a text or a list of texts");
    if (node["required"] !== undefined && !isTextList(node["required"])) return wrong("required", "a list of texts");
    if (node["enum"] !== undefined && !Array.isArray(node["enum"])) return wrong("enum", "a list");
    for (const word of RECORD) {
      const value = node[word];
      if (value === undefined) continue;
      if (!isObject(value)) return wrong(word, "an object");
      for (const [name, one] of Object.entries(value)) put(`${word}.${name}`, one);
    }
    const items = node["items"];
    for (const word of Array.isArray(items) ? [...LIST, "items"] : LIST) {
      const value = node[word];
      if (value === undefined) continue;
      if (!Array.isArray(value)) return wrong(word, "a list");
      for (const [k, one] of value.entries()) put(`${word}.${k}`, one);
    }
    for (const word of Array.isArray(items) ? ONE : [...ONE, "items"]) {
      if (node[word] !== undefined) put(word, node[word]);
    }
  }
  return undefined;
}
