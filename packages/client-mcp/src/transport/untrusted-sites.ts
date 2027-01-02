/**
 * The untrusted fields of an output, at each depth (CLI-10).
 *
 * A field is untrusted when the tool declares it (`metadata.untrusted`), or when the invocation
 * marked its object (`markUntrusted()` of `@procedures/client`). The mark goes with the output of
 * a procedure into the output of each caller: `client.chain`, a procedure of `procedure.define`, or
 * a procedure of code that gives the object.
 */

import { untrustedMarkOf, type UntrustedText } from "@procedures/client";

/** One untrusted field of an output. */
export interface UntrustedSite {
  /** The path of the field from the top of the output, with dots: for example `steps.0.web_content`. */
  readonly label: string;
  /** True for a field at the top of the output that the tool declares. */
  readonly declared: boolean;
  /** The texts of the field, each with its source. */
  readonly texts: readonly UntrustedText[];
}

/** An output with its untrusted fields apart. */
export interface SeparatedOutput {
  /** The output without its untrusted fields. Without a site, the output itself. */
  readonly data: unknown;
  /**
   * The output for the structured content. A declared field is absent. Each text of another
   * untrusted field is in its envelope, with the same shape: a text stays a text.
   */
  readonly structured: unknown;
  /** The untrusted fields: the declared fields first, in the order of the tool. */
  readonly sites: readonly UntrustedSite[];
}

/** A function that gives one text in its envelope. It gets the text and the label of its field. */
export type Enclose = (text: UntrustedText, label: string) => string;

/** True for an object of the JSON shape: its prototype is `Object.prototype` or null. */
function isPlain(value: object): boolean {
  const prototype = Object.getPrototypeOf(value) as unknown;
  return prototype === Object.prototype || prototype === null;
}

/** The text with the path of its field as an attribute of its envelope. */
function labelled(text: UntrustedText, label: string): UntrustedText {
  return { text: text.text, source: { ...text.source, field: label } };
}

/** The largest length of a text that goes out with no envelope of its own. */
const MAX_WORD = 2048;

/**
 * True for a value that holds no sentence: a number, a boolean, or one word of ASCII characters
 * with no quote and no angle bracket. An id, a date and a URL are such words. Thus a field whose
 * schema asks for a URL or a date keeps its value.
 */
function isWord(value: unknown): boolean {
  if (typeof value === "string") return value.length <= MAX_WORD && /^[!#-;=?-~]*$/.test(value);
  return typeof value === "number" || typeof value === "boolean";
}

/** The JSON text of a value, with each bigint as a text. Undefined for a value that JSON leaves out. */
function jsonOf(value: unknown): string | undefined {
  return JSON.stringify(value, (_key, item: unknown) => (typeof item === "bigint" ? String(item) : item)) as string | undefined;
}

/**
 * The texts of one item of an untrusted field. The first one is the text of the item. Its source
 * and the words beside it (an id, a score) are the attributes of its envelope. The second one is
 * the JSON of the fields that no attribute can show. An item without a text gives only its JSON.
 */
function itemTexts(item: unknown, label: string): UntrustedText[] {
  if (item === null || item === undefined) return [];
  if (typeof item === "string") return [{ text: item }];
  const json = (value: unknown): UntrustedText[] => {
    const text = jsonOf(value);
    return text === undefined ? [] : [{ text, source: { content: "json", of: label } }];
  };
  const { text, source, ...others } = item as { text?: unknown; source?: unknown };
  if (typeof text !== "string") return json(item);
  // With no prototype, a field with the name `__proto__` is a field as each other one
  const attributes = Object.create(null) as Record<string, string | number | boolean>;
  const rest = Object.create(null) as Record<string, unknown>;
  const put = (from: string, name: string, value: string | number | boolean): void => {
    // The envelope owns `id` and `field`, and a name of the source stays the value of the source
    let free = name;
    while (free === "id" || free === "field" || Object.hasOwn(attributes, free)) free = `${from}-${free}`;
    attributes[free] = value;
  };
  if (source !== null && typeof source === "object" && !Array.isArray(source)) {
    const left = Object.create(null) as Record<string, unknown>;
    for (const [name, value] of Object.entries(source)) {
      if (value === null || value === undefined) continue;
      if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") put("source", name, value);
      else left[name] = value;
    }
    if (Object.keys(left).length > 0) rest["source"] = left;
  } else if (typeof source === "string") put("item", "source", source);
  else if (source !== null && source !== undefined) rest["source"] = source;
  for (const [name, value] of Object.entries(others)) {
    if (isWord(value)) put("item", name, value as string | number | boolean);
    else if (value !== null && value !== undefined) rest[name] = value;
  }
  const own: UntrustedText = Object.keys(attributes).length > 0 ? { text, source: attributes } : { text };
  return Object.keys(rest).length > 0 ? [own, ...json(rest)] : [own];
}

/** The texts of the value of an untrusted field, for its envelopes: no field of an item is lost. */
function fieldTexts(value: unknown, label: string): UntrustedText[] {
  return Array.isArray(value) ? value.flatMap((item, index) => itemTexts(item, `${label}.${String(index)}`)) : itemTexts(value, label);
}

/**
 * The value of an untrusted field with the same shape, and each text of it in an envelope. Only a
 * word beside the text of an item (`isWord`) keeps its value.
 */
function enclosedValue(value: unknown, label: string, enclose: Enclose): unknown {
  const seal = (text: UntrustedText): string => enclose(labelled(text, label), label);
  const inner = (node: unknown): unknown => {
    if (typeof node === "string") return isWord(node) ? node : seal({ text: node });
    if (Array.isArray(node)) return node.map(inner);
    if (node === null || typeof node !== "object") return node;
    const json = (node as { toJSON?: unknown }).toJSON;
    if (typeof json === "function") return inner(json.call(node, ""));
    return Object.fromEntries(Object.entries(node).map(([key, item]) => [key, inner(item)]));
  };
  const one = (item: unknown): unknown => {
    if (typeof item === "string") return seal({ text: item });
    if (item === null || typeof item !== "object" || typeof (item as { text?: unknown }).text !== "string") return inner(item);
    const [text] = itemTexts(item, label);
    return { ...(inner({ ...item, text: "" }) as object), text: seal(text!) };
  };
  return Array.isArray(value) ? value.map(one) : one(value);
}

/** The two copies of one part of an output. */
interface Part {
  readonly data: unknown;
  readonly structured: unknown;
}

/**
 * This function separates the untrusted fields of an output. It copies only the objects on the
 * path to an untrusted field, so an output without one stays the same object. A shared object
 * gets one copy, and its fields one site, with the path where the walk first finds it.
 */
export function separateUntrusted(value: unknown, declared: readonly string[], enclose: Enclose): SeparatedOutput {
  const sites: UntrustedSite[] = [];
  const parts = new Map<object, Part>();
  const walk = (node: unknown, path: readonly string[], top: boolean): Part => {
    if (node === null || typeof node !== "object") return { data: node, structured: node };
    const known = parts.get(node);
    if (known) return known;
    const same: Part = { data: node, structured: node };
    // A cycle meets the object itself, as the JSON text does
    parts.set(node, same);
    let part = same;
    if (Array.isArray(node)) {
      const data: unknown[] = [];
      const structured: unknown[] = [];
      let changed = false;
      node.forEach((item: unknown, index) => {
        const inner = walk(item, [...path, String(index)], false);
        data.push(inner.data);
        structured.push(inner.structured);
        if (inner.data !== item || inner.structured !== item) changed = true;
      });
      if (changed) part = { data, structured };
    } else {
      const marks = untrustedMarkOf(node);
      const fields = top ? [...new Set([...declared, ...marks])] : marks;
      if (fields.length > 0 || isPlain(node)) {
        const record = node as Record<string, unknown>;
        const data: Record<string, unknown> = { ...record };
        const structured: Record<string, unknown> = { ...record };
        let changed = false;
        for (const field of fields) {
          if (!Object.hasOwn(record, field)) continue;
          changed = true;
          // path-check: the label of a field path in the result (`items.0.text`), not a procedure path
          const label = [...path, field].join(".");
          const own = top && declared.includes(field);
          const texts = fieldTexts(record[field], label);
          sites.push({ label, declared: own, texts: own ? texts : texts.map((text) => labelled(text, label)) });
          delete data[field];
          const sealed = own ? undefined : enclosedValue(record[field], label, enclose);
          if (sealed === undefined) delete structured[field];
          else structured[field] = sealed;
        }
        for (const key of Object.keys(record)) {
          if (fields.includes(key)) continue;
          const inner = walk(record[key], [...path, key], false);
          if (inner.data === record[key] && inner.structured === record[key]) continue;
          changed = true;
          data[key] = inner.data;
          structured[key] = inner.structured;
        }
        if (changed) part = { data, structured };
      }
    }
    parts.set(node, part);
    return part;
  };
  const { data, structured } = walk(value, [], true);
  return { data, structured, sites };
}
