/**
 * The texts of a page as one reader gets them.
 *
 * - A text names a workspace when the id of the workspace is a word of the text. The case of the letters does not count.
 *   A word ends at each character that is not a letter or a digit, so `acme-notes` names the workspace `acme`.
 * - `pages.read` replaces each part of a page whose texts name a hidden workspace with a marker. The part keeps its place.
 * - The keys of the blocks, the bindings and the state fields, the ids of the actions, the views and the procedure names
 *   stay. They are the structure of the page.
 * - `pages.change` refuses a change that holds a marker, so an editor cannot save a marker over the stored part.
 */

import type { PageAction, PageValue } from "@mark1russell7/render-page";
import { isRecord } from "@mark1russell7/optional/read";
import { HIDDEN_ARGUMENTS, type JsonValue } from "./page-actions.js";

/** The marker of a hidden JSON value: props, rows, the initial value and the schema of a state field. */
export const HIDDEN_VALUE: { readonly $hidden: true } = HIDDEN_ARGUMENTS.value;

/** The marker of a hidden text: a title, a note, a label, an icon and the words of a proposal. */
export const HIDDEN_TEXT = "[hidden]";

/** The words of each hidden text. They name no workspace. */
export const HIDDEN_TEXT_WORDS = "this text names a workspace that you or this page cannot read";

/** A text of a page that the reader does not get: its JSON Pointer in the value of the page. */
export interface HiddenText {
  readonly pointer: string;
  readonly action?: string;
}

/** This function tells if a character is a letter or a digit of a word. */
const isWordCharacter = (character: string | undefined): boolean => character !== undefined && /[\p{L}\p{N}]/u.test(character);

/** This function tells if a text names one of the workspaces. Each id has small letters only (`ID_PATTERN`). */
export function namesWorkspace(text: string, ids: readonly string[]): boolean {
  const lower = text.toLowerCase();
  for (const id of ids) {
    if (id.length === 0) continue;
    for (let at = lower.indexOf(id); at >= 0; at = lower.indexOf(id, at + 1)) {
      if (!isWordCharacter(lower[at - 1]) && !isWordCharacter(lower[at + id.length])) return true;
    }
  }
  return false;
}

/** This function tells if a value holds a text that names one of the workspaces: a text, a number or a key of a record. */
export function holdsWorkspace(value: unknown, ids: readonly string[]): boolean {
  if (ids.length === 0) return false;
  if (typeof value === "string") return namesWorkspace(value, ids);
  if (typeof value === "number") return namesWorkspace(String(value), ids);
  if (Array.isArray(value)) return value.some((item) => holdsWorkspace(item, ids));
  return isRecord(value) && Object.entries(value).some(([key, item]) => namesWorkspace(key, ids) || holdsWorkspace(item, ids));
}

/** This function gives a step of a JSON Pointer (RFC 6901). */
const step = (key: string | number): string => `/${String(key).replaceAll("~", "~0").replaceAll("/", "~1")}`;

/** The value of a page with its hidden texts, and the pointer of each one. */
export interface HiddenTexts {
  readonly value: PageValue;
  readonly hidden: readonly HiddenText[];
}

/** This function gives the layout with each tab label that names a workspace hidden. */
function hideLayout(node: PageValue["layout"], ids: readonly string[], at: string, hidden: HiddenText[]): PageValue["layout"] {
  if ("row" in node) return { row: node.row.map((item, index) => hideLayout(item, ids, `${at}/row/${index}`, hidden)) };
  if ("column" in node) return { column: node.column.map((item, index) => hideLayout(item, ids, `${at}/column/${index}`, hidden)) };
  if ("tabs" in node) {
    return {
      tabs: node.tabs.map((tab, index) => {
        const label = namesWorkspace(tab.label, ids) ? (hidden.push({ pointer: `${at}/tabs/${index}/label` }), HIDDEN_TEXT) : tab.label;
        return { label, node: hideLayout(tab.node, ids, `${at}/tabs/${index}/node`, hidden) };
      }),
    };
  }
  return node;
}

/** This function gives the record with each named field hidden by its marker. A field that is absent stays absent. */
function hideFields<T extends object>(record: T, fields: readonly (keyof T & string)[], marker: (field: keyof T & string) => unknown, ids: readonly string[], at: string, hidden: HiddenText[], action?: string): T {
  let out = record;
  for (const field of fields) {
    if (!Object.hasOwn(record, field) || !holdsWorkspace(record[field], ids)) continue;
    out = { ...out, [field]: marker(field) };
    hidden.push({ pointer: `${at}${step(field)}`, ...(action === undefined ? {} : { action }) });
  }
  return out;
}

/** This function gives an action with each text that names a workspace hidden: its label, its icon and its arguments. */
function hideAction(action: PageAction, ids: readonly string[], at: string, hidden: HiddenText[]): PageAction {
  const texts = hideFields(action as PageAction & { icon?: string }, ["label", "icon"], () => HIDDEN_TEXT, ids, at, hidden, action.id);
  const { command } = texts;
  if ("call" in command) {
    const call = hideFields(command.call, ["value"], () => HIDDEN_ARGUMENTS, ids, `${at}/command/call`, hidden, action.id);
    return call === command.call ? texts : { ...texts, command: { ...command, call } };
  }
  const set = hideFields(command, ["value"], () => HIDDEN_ARGUMENTS, ids, `${at}/command`, hidden, action.id);
  return set === command ? texts : { ...texts, command: set };
}

/**
 * This function hides each text of a page that names one of the workspaces. It examines the title and the tab labels.
 * It examines the props, rows, title and note of each block. It examines the label, icon and arguments of each action.
 * It examines the initial value and schema of each state field. The bindings stay, because the read rule of the sources
 * gives them. With no workspace, the value stays the same.
 */
export function hideTexts(value: PageValue, ids: readonly string[]): HiddenTexts {
  if (ids.length === 0) return { value, hidden: [] };
  const hidden: HiddenText[] = [];
  const title = namesWorkspace(value.title, ids) ? (hidden.push({ pointer: "/title" }), HIDDEN_TEXT) : value.title;
  const layout = hideLayout(value.layout, ids, "/layout", hidden);
  const blocks = Object.fromEntries(
    Object.entries(value.blocks).map(([key, block]) => [key, hideFields(block, ["props", "rows", "title", "note"], (field) => (field === "props" || field === "rows" ? HIDDEN_VALUE : HIDDEN_TEXT), ids, `/blocks${step(key)}`, hidden)]),
  );
  const actions = value.actions.map((action, index) => hideAction(action, ids, `/actions/${index}`, hidden));
  const state = Object.fromEntries(Object.entries(value.state).map(([key, field]) => [key, hideFields(field, ["initial", "schema"], () => HIDDEN_VALUE, ids, `/state${step(key)}`, hidden)]));
  return { value: { ...value, title, layout, blocks, actions, state: state as PageValue["state"] }, hidden };
}

/** This function tells if a value is the hidden JSON value. */
const isHiddenValue = (value: unknown): boolean => isRecord(value) && Object.keys(value).length === 1 && value["$hidden"] === true;

/** This function tells if a value is a marker: the hidden arguments, the hidden JSON value, or the hidden text. */
const isMarker = (value: unknown): boolean =>
  value === HIDDEN_TEXT || isHiddenValue(value) || (isRecord(value) && Object.keys(value).length === 2 && value["type"] === "lit" && isHiddenValue(value["value"]));

/**
 * This function gives the JSON Pointer of each marker in a value, under `at`. `pages.change` refuses a change with a
 * marker in any place, so a part that a reader did not get stays as the store has it.
 */
export function markerPointers(value: unknown, at: string): string[] {
  if (isMarker(value)) return [at];
  if (Array.isArray(value)) return value.flatMap((item: JsonValue, index) => markerPointers(item, `${at}/${index}`));
  return isRecord(value) ? Object.entries(value).flatMap(([key, item]) => markerPointers(item, `${at}${step(key)}`)) : [];
}
