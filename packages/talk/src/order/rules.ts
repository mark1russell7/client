/**
 * The understander with rules: it finds the words of the menu in a text and gives the acts. It needs no model and no network.
 *
 * - It reads short English sentences of an order, for example "make the margherita a large" or "no onions".
 * - It splits the text into clauses at the verbs of an order. Each clause has one intent.
 * - A text with no word that it knows gives no act. The talk then asks again, so a guess does not change an order.
 */

import { matchKey } from "@mark1russell7/text/search";
import { pluralOf } from "@mark1russell7/text/plural";
import type { Menu } from "./menu.js";
import { itemOf, lineOf, type LineChoice, type LineParts, type Order, type OrderAct } from "./order.js";
import type { OrderScene } from "./talk.js";

const NUMBERS: Readonly<Record<string, number>> = { one: 1, two: 2, couple: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };
/** The words that count one piece in an order, and count nothing in a change: "make it a large". */
const ARTICLES: ReadonlySet<string> = new Set(["a", "an", "another"]);
/** The words that point at a line of the order. */
const POINTERS: ReadonlySet<string> = new Set(["the", "that", "my", "this", "those"]);
/** The words between the two parts of a change. */
const TO: ReadonlySet<string> = new Set(["to", "into", "onto", "on", "for"]);
const LESS: ReadonlySet<string> = new Set(["no", "without", "hold", "minus", "not"]);
const MORE: ReadonlySet<string> = new Set(["with", "add", "extra", "plus", "more"]);

/** The start of a clause, as words of a match key. A longer form comes before its short form. */
const ADD = "add|give me|get me|ill have|ill take|i will have|i would like|id like|i want|can i have|can i get|could i have|could i get";
const CHANGE = "change|make|switch|swap|replace|turn";
const REMOVE = "remove|cancel|drop|delete|take off|take out|take away|get rid of|forget|leave off|leave out|i dont want|we dont want|dont want|dont need";
/** "Take the onions off" removes, and "I will take a cola" adds. */
const TAKE_OFF = /^(?:take|leave)\b.*\b(?:off|out|away)\b/;
const CLAUSE = new RegExp(`\\b(?=(?:${REMOVE}|${CHANGE}|${ADD}|take|leave)\\b)`);
const startsWith = (words: string): RegExp => new RegExp(`^(?:${words})\\b`);
const [IS_ADD, IS_CHANGE, IS_REMOVE] = [startsWith(ADD), startsWith(CHANGE), startsWith(REMOVE)];

const QUESTION = /\b(?:how much|how many|whats|what|which|do you have|have you got|is there|are there|tell me about)\b/;
const READ = /\b(?:(?:read|say|repeat)\b.*\b(?:back|again|order)|repeat that|(?:what|whats) (?:is )?(?:do i have|did i order|in my order|my order))\b/;
const TOTAL = /\b(?:total|altogether|in all|so far|how much is (?:it|that|everything)|how much do i)\b/;
const DONE = /\b(?:thats all|that is all|thats it|that is it|thats everything|nothing else|nothing more|im done|no thanks|no thank you)\b/;
const YES = /^(?:yes|yeah|yep|yup|sure|correct|right|ok|okay|exactly|perfect|thats right|that is right|thats correct|that is correct)\b/;
const NO = /^(?:no|nope|nah|never mind|nevermind|not quite|thats wrong|that is wrong|wrong)\b/;

/** One word of a clause that has a meaning. */
type Mention =
  | { readonly type: "item"; readonly id: string; readonly pointed: boolean }
  | { readonly type: "option"; readonly id: string; readonly less: boolean }
  | { readonly type: "size"; readonly word: string }
  | { readonly type: "count"; readonly count: number; readonly article: boolean }
  /** The word between the old and the new part of a change: "change X to Y", "X instead of Y" */
  | { readonly type: "to" | "instead" };

type Entry = { readonly words: readonly string[] } & ({ readonly type: "item" | "option"; readonly id: string } | { readonly type: "size"; readonly word: string });

/** This function gives the words of a text with no punctuation. "Don't" gives `dont`. */
const keyOf = (text: string): string => matchKey(text.replace(/['’]/g, ""));

/** The words of a menu, the longest name first. Each menu makes its list one time. */
const lexicons = new WeakMap<Menu, readonly Entry[]>();
function lexiconOf(menu: Menu): readonly Entry[] {
  const old = lexicons.get(menu);
  if (old !== undefined) return old;
  const entries: Entry[] = [];
  const names = (name: string, words: readonly string[] = []): string[] => [...new Set([name, ...words].flatMap((each) => [keyOf(each), keyOf(pluralOf(each))]))];
  for (const item of menu.items) {
    for (const key of [...names(item.name, item.words), ...(item.many === undefined ? [] : [keyOf(item.many)])]) entries.push({ type: "item", id: item.id, words: key.split(" ") });
    for (const size of item.sizes ?? []) for (const word of [size.name, ...(size.words ?? [])].map(keyOf)) entries.push({ type: "size", word, words: word.split(" ") });
  }
  for (const option of menu.options) for (const key of names(option.name, option.words)) entries.push({ type: "option", id: option.id, words: key.split(" ") });
  entries.sort((a, b) => b.words.length - a.words.length);
  lexicons.set(menu, entries);
  return entries;
}

/** This function gives the mentions of a clause, in their sequence. */
function mentionsOf(menu: Menu, clause: string): Mention[] {
  const words = clause.split(" ");
  const entries = lexiconOf(menu);
  const mentions: Mention[] = [];
  let less = false;
  let pointed = false;
  let joined = false;
  for (let at = 0; at < words.length; ) {
    const word = words[at]!;
    const matches = entries.filter((each) => each.words.every((part, offset) => words[at + offset] === part));
    const longest = matches.filter((each) => each.words.length === matches[0]!.words.length);
    // One word can be an item and an option: "a pepperoni", and "with pepperoni" or "add pepperoni to the margherita"
    const isPart = less || joined || TO.has(words[at + (longest[0]?.words.length ?? 0)] ?? "");
    const entry = (isPart ? longest.find((each) => each.type === "option") : undefined) ?? longest[0];
    if (entry !== undefined) {
      if (entry.type === "size") mentions.push({ type: "size", word: entry.word });
      else if (entry.type === "item") {
        mentions.push({ type: "item", id: entry.id, pointed });
        [less, pointed] = [false, false];
      } else mentions.push({ type: "option", id: entry.id, less });
      at += entry.words.length;
      continue;
    }
    const count = ARTICLES.has(word) ? 1 : /^[1-9]\d{0,3}$/.test(word) ? Number(word) : NUMBERS[word];
    if (count !== undefined) mentions.push({ type: "count", count, article: ARTICLES.has(word) });
    if (LESS.has(word)) less = true;
    if (MORE.has(word)) less = false;
    // The words after "with" are options, up to the next count: "with olives and pepperoni, and a cola"
    joined = (joined || word === "with" || word === "extra") && count === undefined && !POINTERS.has(word);
    if (POINTERS.has(word)) pointed = true;
    else if (count !== undefined) pointed = false;
    if (TO.has(word)) mentions.push({ type: "to" });
    if (word === "instead") mentions.push({ type: "instead" });
    at += 1;
  }
  return mentions;
}

/** The parts of a piece of an order, with the size as its word. */
interface Group {
  item?: string;
  size?: string;
  count?: number;
  with: string[];
  without: string[];
}

/** This function puts mentions into one group for each item. The last group has no item when the words name none. */
function groupsOf(mentions: readonly Mention[], articles: boolean): Group[] {
  const groups: Group[] = [];
  let next: Group = { with: [], without: [] };
  mentions.forEach((mention, at) => {
    const last = groups.at(-1);
    switch (mention.type) {
      case "item":
        groups.push({ ...next, item: mention.id });
        next = { with: [], without: [] };
        break;
      case "option":
        (last ?? next)[mention.less ? "without" : "with"].push(mention.id);
        break;
      case "count":
        if (articles || !mention.article) next.count = mention.count;
        break;
      case "size":
        // "A margherita, large" and "a margherita and a large cola": a size before an item is for that item
        if (last !== undefined && last.size === undefined && next.count === undefined && mentions[at + 1]?.type !== "item") last.size = mention.word;
        else next.size = mention.word;
        break;
      default:
    }
  });
  if (next.count !== undefined || next.size !== undefined || next.with.length + next.without.length > 0) {
    const last = groups.at(-1);
    if (last === undefined) groups.push(next);
    else {
      last.size ??= next.size!;
      last.count ??= next.count!;
    }
  }
  return groups;
}

/** This function gives the id of a size word for an item. A word that the item does not have stays, so the talk can tell it. */
function sizeId(menu: Menu, item: string | undefined, word: string): string {
  const sizes = (item === undefined ? menu.items.flatMap((each) => each.sizes ?? []) : itemOf(menu, item)?.sizes) ?? [];
  return sizes.find((size) => [size.name, ...(size.words ?? [])].some((name) => keyOf(name) === word))?.id ?? word;
}

/** This function gives the parts of an act from a group. */
function partsOf(menu: Menu, group: Group, item: string | undefined): LineParts {
  return {
    ...(group.item !== undefined && { item: group.item }),
    ...(group.size !== undefined && { size: sizeId(menu, item, group.size) }),
    ...(group.count !== undefined && { count: group.count }),
    ...(group.with.length > 0 && { with: group.with }),
    ...(group.without.length > 0 && { without: group.without }),
  };
}

const isEmpty = (parts: LineParts): boolean => Object.keys(parts).length === 0;

/** This function gives the line that a group points at. */
function choiceOf(menu: Menu, order: Order, group: Group): LineChoice {
  if (group.item === undefined) {
    const line = order.lines.findLast((each) => group.size !== undefined && each.size === sizeId(menu, each.item, group.size));
    return line === undefined ? {} : { line: line.line };
  }
  const size = group.size === undefined ? undefined : sizeId(menu, group.item, group.size);
  return size !== undefined && lineOf(order, { item: group.item, size }) !== undefined ? { item: group.item, size } : { item: group.item };
}

/** This function gives the last line whose item can have one of the options. With no such line, it gives the last line. */
function holderOf(menu: Menu, order: Order, options: readonly string[]): LineChoice {
  const holder = order.lines.findLast((line) => {
    const item = itemOf(menu, line.item);
    return options.some((id) => item?.options?.includes(id) === true || item?.has?.includes(id) === true);
  });
  return holder === undefined ? {} : { line: holder.line };
}

/** This function gives the acts of a clause that changes a line. */
function changesOf(scene: OrderScene, mentions: readonly Mention[]): OrderAct[] {
  const { menu, state: { order, waiting } } = scene;
  const split = (at: number): [Mention[], Mention[]] => [mentions.slice(0, at), mentions.slice(at + 1)];
  const instead = mentions.findIndex((mention) => mention.type === "instead");
  const to = mentions.findIndex((mention) => mention.type === "to");
  const first = mentions.findIndex((mention) => mention.type === "item");
  const inOrder = first >= 0 && lineOf(order, { item: (mentions[first] as { id: string }).id }) !== undefined;
  let [from, into]: [readonly Mention[], readonly Mention[]] = [[], mentions];
  if (instead >= 0 && instead < mentions.length - 1) [into, from] = split(instead);
  else if (to > first && first >= 0) [from, into] = split(to);
  else if (inOrder) [from, into] = [mentions.slice(0, first + 1), mentions.slice(first + 1)];
  // "Make the margherita large and the cola small" has two changes
  const second = into.findIndex((mention) => mention.type === "item" && mention.pointed);
  const rest = second > 0 && instead < 0 && to < 0 ? into.slice(second - (into[second - 1]!.type === "size" && second > 1 ? 1 : 0)) : [];
  if (rest.length > 0) into = into.slice(0, into.length - rest.length);

  const target = groupsOf(from, false).at(-1) ?? { with: [], without: [] };
  const wanted = groupsOf(into, false).at(-1);
  const of = choiceOf(menu, order, target);
  const item = wanted?.item ?? of.item ?? lineOf(order)?.item;
  const parts = wanted === undefined ? {} : partsOf(menu, wanted, item);
  const more = rest.length > 0 ? changesOf(scene, rest) : [];
  // "Make it large" is the answer when the talk asks for a size
  if (waiting.length > 0 && target.item === undefined && parts.size !== undefined && Object.keys(parts).length === 1) return [{ type: "size", size: parts.size }, ...more];
  if (!isEmpty(parts)) return [{ type: "change", of, to: parts }, ...more];
  // "Make that two margheritas": the words before the item tell the change
  const { item: _, ...own } = partsOf(menu, target, of.item);
  return isEmpty(own) ? more : [{ type: "change", of: of.item === undefined ? {} : { item: of.item }, to: own }, ...more];
}

/** This function gives the acts of a clause that removes a line, or an option of a line. */
function removalsOf({ menu, state: { order } }: OrderScene, mentions: readonly Mention[]): OrderAct[] {
  const options = mentions.flatMap((mention) => (mention.type === "option" ? [mention.id] : []));
  const groups = groupsOf(mentions.filter((mention) => mention.type !== "option"), false);
  if (options.length > 0) {
    const named = groups.find((group) => group.item !== undefined);
    // With no item, it is the last line that has the option
    const holder = order.lines.findLast((line) => options.some((id) => line.with.includes(id) || (itemOf(menu, line.item)?.has ?? []).includes(id)));
    return [{ type: "change", of: named !== undefined ? choiceOf(menu, order, named) : holder === undefined ? holderOf(menu, order, options) : { line: holder.line }, to: { without: options } }];
  }
  if (groups.length === 0) return [{ type: "remove", of: {} }];
  return groups.map((group) => ({ type: "remove", of: choiceOf(menu, order, group), ...(group.count !== undefined && { count: group.count }) }));
}

/** This function gives the acts of a clause with no verb of a change. */
function additionsOf(scene: OrderScene, mentions: readonly Mention[], verb: boolean): OrderAct[] {
  const { menu, state } = scene;
  if (mentions.some((mention) => mention.type === "instead") && state.order.lines.length > 0) return changesOf(scene, mentions);
  // "The margherita without basil", when the order has one
  const named = mentions.find((mention) => mention.type === "item");
  if (!verb && mentions.length > 1 && named?.pointed === true && lineOf(state.order, { item: named.id }) !== undefined && mentions.indexOf(named) === 0) return changesOf(scene, mentions);
  const groups = groupsOf(mentions, true);
  const [only] = groups;
  if (only !== undefined && only.item === undefined) {
    const parts = partsOf(menu, only, state.waiting.length > 0 ? undefined : lineOf(state.order)?.item);
    if (only.with.length + only.without.length > 0) {
      // "Add mushrooms" is a change of the last line that can have them
      const { count: _, ...change } = parts;
      return [{ type: "change", of: holderOf(menu, state.order, [...only.with, ...only.without]), to: change }];
    }
    return parts.size !== undefined && !verb ? [{ type: "size", size: parts.size }] : [];
  }
  // "Add mushrooms to the margherita" and "no onions on the margherita"
  const at = mentions.findIndex((mention) => mention.type === "to");
  const target = mentions[mentions.length - 1];
  if (at > 0 && target?.type === "item" && (verb || target.pointed) && mentions.slice(0, at).some((mention) => mention.type === "option") && !mentions.slice(0, at).some((mention) => mention.type === "item")) {
    const [change, line] = [groupsOf(mentions.slice(0, at), false)[0]!, groupsOf(mentions.slice(at + 1), false)[0]!];
    return [{ type: "change", of: choiceOf(menu, state.order, line), to: { ...(change.with.length > 0 && { with: change.with }), ...(change.without.length > 0 && { without: change.without }) } }];
  }
  return groups.flatMap((group) => (group.item === undefined ? [] : [{ type: "add" as const, ...partsOf(menu, group, group.item), item: group.item }]));
}

/** This function gives the act of a question, or `undefined`. */
function questionOf(mentions: readonly Mention[], clause: string): OrderAct | undefined {
  const item = mentions.find((mention) => mention.type === "item");
  if (item !== undefined) return { type: "ask", about: "item", id: item.id };
  const option = mentions.find((mention) => mention.type === "option");
  if (option !== undefined) return { type: "ask", about: "option", id: option.id };
  return TOTAL.test(clause) ? { type: "ask", about: "total" } : /\b(?:menu|have|got|there|sell|offer)\b/.test(clause) ? { type: "ask", about: "menu" } : undefined;
}

/** This function gives the acts of a text, from the words of the menu and a small set of verbs. */
export function understandOrder(text: string, scene: OrderScene): OrderAct[] {
  const acts: OrderAct[] = [];
  let other: OrderAct | undefined;
  for (const sentence of text.split(/[.!?;]+/)) {
    const key = keyOf(sentence);
    if (key === "") continue;
    if (READ.test(key)) {
      acts.push({ type: "read" });
      continue;
    }
    const isQuestion = QUESTION.test(key) || TOTAL.test(key);
    const clauses = isQuestion ? [key] : key.split(CLAUSE).map((clause) => clause.trim());
    for (const clause of clauses) {
      const mentions = mentionsOf(scene.menu, clause);
      if (isQuestion) {
        const question = questionOf(mentions, clause);
        if (question !== undefined) acts.push(question);
        continue;
      }
      const end = DONE.test(clause) ? "done" : YES.test(clause) ? "yes" : NO.test(clause) ? "no" : undefined;
      if (end === "done") other = { type: "done" };
      const found = mentions.some((mention) => mention.type !== "count" && mention.type !== "to" && mention.type !== "instead");
      if (IS_REMOVE.test(clause) || TAKE_OFF.test(clause)) {
        // "I don't want that" needs a word that points at a line
        if (found || /\b(?:that|it|last)\b/.test(clause)) acts.push(...removalsOf(scene, mentions));
      } else if (IS_CHANGE.test(clause)) acts.push(...changesOf(scene, mentions));
      else if (found) acts.push(...additionsOf(scene, mentions, IS_ADD.test(clause)));
      if (!found && end !== undefined) other ??= { type: end };
    }
  }
  // "Yes, and add a cola": the change is first, and the person hears the order again before the yes counts
  const changes = acts.some((act) => act.type !== "ask" && act.type !== "read");
  if (other !== undefined && (!changes || other.type === "done")) acts.push(other);
  return acts;
}
