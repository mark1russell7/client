/** The JSON text of a value: the text blocks of a result and the results of the search tools use it. */

/** How the JSON of a text block looks: `"pretty"` has an indent of 2 spaces, and `"compact"` is one line. */
export type JsonStyle = "pretty" | "compact";

/** JSON has no large integer: a `bigint` becomes its decimal text, so no result is lost after the work is done. */
function bigintAsText(_key: string, value: unknown): unknown {
  return typeof value === "bigint" ? value.toString() : value;
}

/** The JSON text of a value, or undefined for a value with no JSON form (`undefined`, a function). */
export function jsonText(value: unknown, style: JsonStyle = "pretty"): string | undefined {
  return JSON.stringify(value, bigintAsText, style === "compact" ? undefined : 2);
}

/** The text of a value: a string as it is, another value as JSON. */
export function toText(value: unknown, style?: JsonStyle): string {
  if (typeof value === "string") return value;
  return jsonText(value, style) ?? String(value);
}
