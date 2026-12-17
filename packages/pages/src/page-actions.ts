/**
 * The actions of a page as one reader gets them.
 *
 * - An action that can start no call here is not in the page: its kind or its procedure is refused.
 * - An action whose arguments name a workspace that the reader cannot read keeps its place. Its arguments are hidden.
 * - An input that needs the event has no full request before the event. The rule then runs on the fixed arguments only.
 *
 * `pages.draw` starts an action from the stored page, so a hidden argument changes no call.
 */

import { procedureName, resolveArg, type DrawFacts, type PageAction } from "@mark1russell7/render-page";
import { isRecord, type Fields } from "@mark1russell7/optional/read";
import { sourceRefusal, unreadable } from "./page-rights.js";
import { PROCEDURE_SOURCE } from "./expose.js";
import { kindRefusal, requestWorkspaces, type SourceHost } from "./page-sources.js";

/** A value of a page. render-page has no export of its JSON type. */
export type JsonValue = NonNullable<DrawFacts["state"]>[string];

/**
 * The arguments of an action that the reader does not get. It is a literal document of `page/1`, so the page stays
 * valid. `pages.change` refuses an action with this value, so an editor cannot save it over the stored arguments.
 */
export const HIDDEN_ARGUMENTS: { readonly type: "lit"; readonly value: { readonly $hidden: true } } = Object.freeze({ type: "lit", value: Object.freeze({ $hidden: true }) });

/** This function tells if an action has hidden arguments in place of its stored ones. */
export function hasHiddenArguments(action: unknown): boolean {
  if (!isRecord(action) || !isRecord(action["command"]) || !isRecord(action["command"]["call"])) return false;
  const { value } = action["command"]["call"];
  return isRecord(value) && value["type"] === "lit" && isRecord(value["value"]) && value["value"]["$hidden"] === true;
}

/** An action as a reader gets it, with the reason when a part of it is withheld. An absent action is refused. */
export interface ActionView {
  readonly action?: PageAction;
  readonly words?: string;
}

/**
 * This function gives the part of an argument that needs no event, or `undefined` when nothing stays. A record loses the
 * fields that need the event, and a list loses the items.
 */
function fixedPart(arg: JsonValue, state: Readonly<Record<string, JsonValue>>): JsonValue | undefined {
  const whole = resolveArg(arg, { state });
  if (whole.tag === "ok") return whole.value as JsonValue;
  if (Array.isArray(arg)) return arg.map((item: JsonValue) => fixedPart(item, state)).filter((item) => item !== undefined);
  // A document has the key `type`. One with no value needs the event, so it has no fixed part
  if (!isRecord(arg) || Object.hasOwn(arg, "type")) return undefined;
  const fields = Object.entries(arg).map(([key, item]) => [key, fixedPart(item as JsonValue, state)] as const);
  return Object.fromEntries(fields.filter(([, item]) => item !== undefined)) as JsonValue;
}

/** This function gives each text of a value: the texts, and the keys of the records. */
function textsOf(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(textsOf);
  return isRecord(value) ? Object.entries(value).flatMap(([key, item]) => [key, ...textsOf(item)]) : [];
}

/** This function gives an action with hidden arguments. */
function hidden(action: PageAction, words: string): ActionView {
  const command = action.command as Extract<PageAction["command"], { call: unknown }>;
  return { action: { ...action, command: { ...command, call: { ...command.call, value: HIDDEN_ARGUMENTS } } }, words };
}

/**
 * This function gives an action of a page as the reader of `host` gets it. The arguments are hidden when the reader or
 * the page cannot read a workspace of the request, and when nobody can tell its workspaces.
 *
 * With an input that needs the event, the host answers for the fixed arguments only. An empty answer then tells nothing,
 * and a name that is no workspace can come from the absent argument. These two keep the arguments.
 */
export async function actionView(action: PageAction, state: Readonly<Record<string, JsonValue>>, host: SourceHost): Promise<ActionView> {
  if (!("call" in action.command)) return { action };
  const { type, value } = action.command.call;
  const name = procedureName(type);
  if (name === undefined) return { action };
  const whole = resolveArg(value as JsonValue, { state }).tag === "ok";
  const input = fixedPart(value as JsonValue, state);
  const request = { kind: PROCEDURE_SOURCE, name, args: isRecord(input) ? (input as Fields) : {} };

  const closed = kindRefusal(request, host);
  if (closed !== undefined) return whole ? { words: closed } : hidden(action, closed);
  const workspaces = await requestWorkspaces(request, host);
  if (workspaces.tag === "err") return hidden(action, workspaces.error);

  const texts = textsOf(value);
  // The answer for a part of an input counts only when it is a workspace of the model or a text of the arguments
  const told = whole ? workspaces.value : workspaces.value.filter((id) => unreadable(host.rights, [id]).length > 0 || texts.includes(id));
  // The texts of the arguments count too, because the source of the host can overlook an argument
  const names = [...told, ...unreadable(host.rights, texts)];
  const reason = whole || names.length > 0 ? sourceRefusal(host.rights, names) : undefined;
  return reason === undefined ? { action } : hidden(action, reason);
}
