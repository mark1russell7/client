/**
 * An edit of a JSON text that keeps the rest of the text as it is. The spaces, the order of the keys, the form of the
 * numbers, the line ends and the byte order mark stay. `JSON.stringify` of the whole value changes the layout of lines that
 * the edit does not concern, and a format check of a repository then fails.
 *
 * `JSON.parse` examines the text first. The functions that find the members thus read only valid JSON.
 */
import { assertJson, isPlainObject, parseJsonOrUndefined } from "./value.js";

/** One member of an object in a text: its key, the place of the key, and the places of its value. */
interface Member {
  readonly key: string;
  readonly start: number;
  readonly valueStart: number;
  readonly valueEnd: number;
}

/** This function gives the first place at or after `at` that is not white space of JSON. */
function skipSpace(text: string, at: number): number {
  let i = at;
  while (" \t\r\n".includes(text.charAt(i)) && i < text.length) i += 1;
  return i;
}

/** This function gives the place after the string that starts at `at`. */
function stringEnd(text: string, at: number): number {
  let i = at + 1;
  while (text[i] !== '"') i += text[i] === "\\" ? 2 : 1;
  return i + 1;
}

/** This function gives the place after the value that starts at `at`. */
function valueEnd(text: string, at: number): number {
  let depth = 0;
  let i = at;
  do {
    const char = text.charAt(i);
    if (char === '"') i = stringEnd(text, i);
    else {
      if (char === "{" || char === "[") depth += 1;
      else if (char === "}" || char === "]") depth -= 1;
      i += 1;
    }
    // A number and a literal end before a separator, a bracket or white space
  } while (depth > 0 || (/[\w.+-]/.test(text.charAt(at)) && /[\w.+-]/.test(text.charAt(i))));
  return i;
}

/** This function gives the members of the object that starts at `at`, in the order of the text. */
function membersOf(text: string, at: number): Member[] {
  const members: Member[] = [];
  let i = skipSpace(text, at + 1);
  while (text[i] !== "}") {
    const end = stringEnd(text, i);
    const start = skipSpace(text, skipSpace(text, end) + 1);
    const member = { key: JSON.parse(text.slice(i, end)) as string, start: i, valueStart: start, valueEnd: valueEnd(text, start) };
    members.push(member);
    i = skipSpace(text, member.valueEnd);
    if (text[i] === ",") i = skipSpace(text, i + 1);
  }
  return members;
}

/** This function gives the white space at the start of the line of the place `at`. */
const indentAt = (text: string, at: number): string => /^[ \t]*/.exec(text.slice(text.lastIndexOf("\n", at - 1) + 1))![0];

/**
 * This function gives the JSON text with `value` at the end of `path`, a list of keys. It replaces a value that is there.
 * It adds a member that is not there after the last member of its object, with the indent of the text. It gives
 * `undefined` for a text that is not a JSON object, and for a path through a value that is not an object.
 *
 * When an object has a key two times, the function edits the last one, because `JSON.parse` reads that one. The function
 * makes no object from the text, so a key `__proto__` stays data.
 *
 * @throws JsonError `NOT_JSON` when `value` is not a JSON value.
 */
export function withJsonValue(text: string, path: readonly [string, ...string[]], value: unknown): string | undefined {
  assertJson(value, "json.edit: value");
  const mark = text.startsWith("\uFEFF") ? 1 : 0;
  if (!isPlainObject(parseJsonOrUndefined(text.slice(mark)))) return undefined;
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  // The first line with an indent is a member of the outer object, so it has one step of the indent
  const step = /\n([ \t]+)\S/.exec(text)?.[1] ?? "  ";

  let open = skipSpace(text, mark);
  let members = membersOf(text, open);
  let depth = 0;
  let member = members.findLast((item) => item.key === path[0]);
  while (member !== undefined && depth < path.length - 1) {
    if (text[member.valueStart] !== "{") return undefined;
    open = member.valueStart;
    members = membersOf(text, open);
    depth += 1;
    member = members.findLast((item) => item.key === path[depth]);
  }

  const last = members.at(-1);
  // An object on one line stays on one line
  const flat = last !== undefined && !text.slice(open, last.start).includes("\n");
  const outer = indentAt(text, open);
  const own = last === undefined || flat ? `${outer}${step}` : indentAt(text, last.start);
  const unit = own.startsWith(outer) && own.length > outer.length ? own.slice(outer.length) : step;
  const print = (item: unknown): string => (flat ? JSON.stringify(item) : JSON.stringify(item, null, unit).replaceAll("\n", `${eol}${own}`));

  if (member !== undefined) return `${text.slice(0, member.valueStart)}${print(value)}${text.slice(member.valueEnd)}`;
  const inner = path.slice(depth + 1).reduceRight<unknown>((item, key) => ({ [key]: item }), value);
  const added = `${JSON.stringify(path[depth])}: ${print(inner)}`;
  if (last === undefined) return `${text.slice(0, open)}{${eol}${own}${added}${eol}${outer}}${text.slice(valueEnd(text, open))}`;
  return `${text.slice(0, last.valueEnd)},${flat ? " " : `${eol}${own}`}${added}${text.slice(last.valueEnd)}`;
}
