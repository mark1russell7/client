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
import { changeOrder, itemOf, lineOf, type LineChoice, type LineParts, type Order, type OrderAct } from "./order.js";
import type { OrderScene } from "./talk.js";

const UNITS = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
const TEENS = ["ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
/** The words that also multiply the count before them: "two dozen". */
const GROUPS: ReadonlyMap<string, number> = new Map([["dozen", 12], ["hundred", 100]]);
const NUMBERS: ReadonlyMap<string, number> = new Map([["couple", 2], ...GROUPS, ...UNITS.map((word, at) => [word, at + 1] as const), ...TEENS.map((word, at) => [word, at + 10] as const), ...TENS.map((word, at) => [word, (at + 2) * 10] as const)]);
/** The words that count one piece in an order, and count nothing in a change: "make it a large". */
const ARTICLES: ReadonlySet<string> = new Set(["a", "an", "another"]);
/** The words that point at a line of the order. */
const POINTERS: ReadonlySet<string> = new Set(["the", "that", "my", "this", "those"]);
/** The words between the two parts of a change. */
const TO: ReadonlySet<string> = new Set(["to", "into", "onto", "on", "for"]);
const LESS: ReadonlySet<string> = new Set(["no", "without", "hold", "minus", "not"]);
const MORE: ReadonlySet<string> = new Set(["with", "add", "extra", "plus", "more"]);

/** The start of a clause, as words of a match key. A longer form comes before its short form. `spokenKey` gives one form to "do not" and "don't". */
const ADD = "add|give me|get me|ill have|ill take|i will have|i would like|id like|i want|can i have|can i get|could i have|could i get";
const CHANGE = "change|make|switch|swap|replace|turn";
const REMOVE_VERB = "remove|cancel|drop|delete|take off|take out|take away|get rid of|forget|leave off|leave out";
const REMOVE = `${REMOVE_VERB}|i dont want|we dont want|dont (?:want|need|like|add|bring|give me)`;
/** The words that keep the order as it is: "don't remove the cola", "no more colas". */
const KEEP = new RegExp(`\\b(?:no more|dont (?:(?:want|need) to )?(?:${REMOVE_VERB}|${CHANGE}|take|leave))\\b`);
/** "Take the onions off" removes, and "I will take a cola" adds. */
const TAKE_OFF = /^(?:take|leave)\b.*\b(?:off|out|away)\b/;
const CLAUSE = new RegExp(`\\b(?<!\\bdont (?:(?:want|need) to )?)(?=(?:${REMOVE}|${CHANGE}|${ADD}|take|leave)\\b)`);
const startsWith = (words: string): RegExp => new RegExp(`^(?:${words})\\b`);
const [IS_ADD, IS_CHANGE, IS_REMOVE] = [startsWith(ADD), startsWith(CHANGE), startsWith(REMOVE)];

const QUESTION = /\b(?:how much|how many|whats|what|which|do you have|have you got|is there|are there|tell me about)\b/;
const READ = /\b(?:(?:read|say|repeat)\b.*\b(?:back|again|order)|repeat that|(?:what|whats) (?:is )?(?:do i have|did i order|in my order|my order))\b/;
const TOTAL = /\b(?:total|altogether|in all|so far|how much is (?:it|that|everything)|how much do i)\b/;
const DONE = /\b(?:(?:thats|that is) (?:all|it|everything)|nothing else|nothing more|dont (?:want|need) anything|im done|no thanks|no thank you)\b/;
const YES = /^(?:yes|yeah|yep|yup|sure|correct|right|ok|okay|exactly|perfect|thats right|that is right|thats correct|that is correct)\b/;
const NO = /^(?:no|nope|nah|never mind|nevermind|not quite|thats wrong|that is wrong|wrong)\b/;

/** The words that ask for one more piece, also when the talk waits for the size of the same item. */
const AGAIN = /\b(?:another|also|one more)\b/;

/** The words that correct a line of the order: "I said three colas", "only one cola". */
const CORRECTS = /\b(?:only|just|i said|i wanted|i meant|i ordered|enough|wrong)\b/;
const MORE_PIECES = /\b(?:another|also|more|add|extra)\b/;
/** "The margherita should be small" changes a line, also after a "no". */
const SHOULD_BE = /\b(?:should|must|needs to|has to) be\b/;
/** "Cancel the order" and "remove everything" take each line away. */
const EVERYTHING = /\b(?:everything|all of (?:it|them)|(?:the|my) (?:whole |full )?order)\b/;
/** The words of a wish. With no word of the menu, the talk asks again: "right, and no ice" does not complete the order. */
const WISH = /\b(?:no|without|with|extra|but|except)\b (?!(?:changes?|problem|thanks?|thank|more|need|pleasure|worries)\b)/;
/** A count that the rules do not read. */
const TIMES = /\b(?:double|triple|twice) (?:the|my|that|those)\b/;

/** One word of a clause that has a meaning. */
type Mention =
  /** `less`: the person does not want the item, for example "no cola" */
  | { readonly type: "item"; readonly id: string; readonly pointed: boolean; readonly less: boolean }
  /** The last word of the names of some items, with no name of one of them: "a large pizza" */
  | { readonly type: "kind"; readonly pointed: boolean }
  | { readonly type: "option"; readonly id: string; readonly less: boolean }
  | { readonly type: "size"; readonly word: string }
  | { readonly type: "count"; readonly count: number; readonly article: boolean }
  /** The word between the old and the new part of a change: "change X to Y", "X instead of Y" */
  | { readonly type: "to" | "instead" };

type Entry = { readonly words: readonly string[] } & ({ readonly type: "item" | "option"; readonly id: string } | { readonly type: "size"; readonly word: string });

/** This function gives the words of a text with no punctuation. "Don't" gives `dont`. */
const keyOf = (text: string): string => matchKey(text.replace(/['’]/g, ""));

/** This function gives the key of a sentence, with one form for words with the same meaning. */
const spokenKey = (sentence: string): string =>
  keyOf(sentence)
    .replace(/\b(?:do|did) not\b|\bdidnt\b/g, "dont")
    .replace(/\bdont forget\b/g, "add")
    .replace(/\bhalf (?:a )?dozen\b/g, "6");

/** The words of a menu. */
interface Lexicon {
  /** The names, the longest one first. */
  readonly entries: readonly Entry[];
  /** The last words of the long names of items, for example `pizza`. */
  readonly kinds: ReadonlySet<string>;
}

/** Each menu makes its words one time. */
const lexicons = new WeakMap<Menu, Lexicon>();
function lexiconOf(menu: Menu): Lexicon {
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
  const lexicon = { entries, kinds: new Set(entries.flatMap(({ type, words }) => (type === "item" && words.length > 1 ? [words.at(-1)!] : []))) };
  lexicons.set(menu, lexicon);
  return lexicon;
}

/** This function reads a count at a place of the words: "12", "twelve", "twenty five" or "two dozen". */
function countAt(words: readonly string[], at: number): { readonly count: number; readonly length: number } | undefined {
  const word = words[at]!;
  let count = /^[1-9]\d{0,3}$/.test(word) ? Number(word) : NUMBERS.get(word);
  if (count === undefined) return undefined;
  let length = 1;
  const unit = UNITS.indexOf(words[at + 1] ?? "") + 1;
  if (TENS.includes(word) && unit > 0) [count, length] = [count + unit, 2];
  const group = GROUPS.get(words[at + length] ?? "");
  return group === undefined ? { count, length } : { count: count * group, length: length + 1 };
}

/** This function gives the mentions of a clause, in their sequence. */
function mentionsOf(menu: Menu, clause: string): Mention[] {
  const words = clause.split(" ");
  const { entries, kinds } = lexiconOf(menu);
  const entriesAt = (at: number): Entry[] => entries.filter((each) => each.words.every((part, offset) => words[at + offset] === part));
  const mentions: Mention[] = [];
  let less = false;
  /** True when only "the" or a count is between the word that takes away and this word: "no cola", and not "no onions and a cola". */
  let direct = false;
  let pointed = false;
  let joined = false;
  for (let at = 0; at < words.length; ) {
    const word = words[at]!;
    const before = words[at - 1] ?? "";
    const matches = entriesAt(at);
    const longest = matches.filter((each) => each.words.length === matches[0]!.words.length);
    // One word can be an item and an option: "a pepperoni", and "with pepperoni" or "add pepperoni to the margherita"
    const isPart = less || joined || TO.has(words[at + (longest[0]?.words.length ?? 0)] ?? "");
    const entry = (isPart ? longest.find((each) => each.type === "option") : undefined) ?? longest[0];
    if (entry !== undefined) {
      if (entry.type === "size") mentions.push({ type: "size", word: entry.word });
      else if (entry.type === "item") {
        mentions.push({ type: "item", id: entry.id, pointed, less: less && direct });
        [less, direct, pointed] = [false, false, false];
      } else {
        // "No basil and extra cheese" has the cheese, and "no basil or extra cheese" does not
        if (MORE.has(word) && !LESS.has(before) && before !== "or") less = false;
        mentions.push({ type: "option", id: entry.id, less });
        direct = false;
      }
      at += entry.words.length;
      continue;
    }
    // "A large one" and "that one" count nothing
    if (word === "one" && (POINTERS.has(before) || (mentions.at(-1)?.type === "size" && entriesAt(at + 1).every((each) => each.type === "option")))) {
      at += 1;
      continue;
    }
    const article = ARTICLES.has(word);
    const number = article ? { count: 1, length: 1 } : countAt(words, at);
    const count = number?.count;
    if (count !== undefined) {
      mentions.push({ type: "count", count, article });
      // "No, a cola" with no comma
      if (before === "no") less = false;
    } else if (kinds.has(word)) {
      mentions.push({ type: "kind", pointed });
      pointed = false;
    }
    if (LESS.has(word)) [less, direct] = [true, true];
    else if (count === undefined && !POINTERS.has(word)) direct = false;
    if (MORE.has(word)) less = false;
    // The words after "with" are options, up to the next count: "with olives and pepperoni, and a cola"
    joined = (joined || word === "with" || word === "extra") && count === undefined && !POINTERS.has(word);
    if (POINTERS.has(word)) pointed = true;
    else if (count !== undefined) pointed = false;
    if (TO.has(word)) mentions.push({ type: "to" });
    if (word === "instead") mentions.push({ type: "instead" });
    at += number?.length ?? 1;
  }
  return mentions;
}

/** This function tells if the words ask for a new piece of a kind, with no item of the menu: "two large pizzas". */
function asksForKind(mentions: readonly Mention[]): boolean {
  const kind = mentions.findIndex((mention) => mention.type === "kind" && !mention.pointed);
  return !mentions.some((mention) => mention.type === "item") && mentions.slice(0, Math.max(0, kind)).some((mention) => mention.type === "count" || mention.type === "size");
}

/** The parts of a piece of an order, with the size as its word. */
interface Group {
  item?: string;
  less?: boolean;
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
        groups.push({ ...next, item: mention.id, less: mention.less });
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

/** This function gives the items that wait for a size, in the sequence of the questions. */
const waitingItems = ({ menu, state: { order, waiting } }: OrderScene): string[] =>
  waiting.flatMap((act) => {
    const result = changeOrder(menu, order, act);
    return result.type === "size" ? [result.item] : [];
  });

/** This function gives the acts of an answer to the question for a size. The answer can have more: "a large one with olives". */
function answerOf(menu: Menu, group: Group, item: string): OrderAct[] {
  const { item: _, size = "", ...rest } = partsOf(menu, group, item);
  const known = itemOf(menu, item)?.sizes?.some((each) => each.id === size) === true;
  return [{ type: "size", size, item }, ...(isEmpty(rest) || !known ? [] : [{ type: "change" as const, of: { item, size }, to: rest }])];
}

/** This function gives the acts of a clause that changes a line. */
function changesOf(scene: OrderScene, all: readonly Mention[]): OrderAct[] {
  const { menu, state: { order } } = scene;
  // "Make it a cola, not a water" has one new item
  const mentions = all.filter((mention) => mention.type !== "item" || !mention.less);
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
  const open = waitingItems(scene);
  const answered = wanted?.item ?? open[0];
  if (wanted?.size !== undefined && target.item === undefined && answered !== undefined && open.includes(answered)) return [...answerOf(menu, wanted, answered), ...more];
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
function additionsOf(scene: OrderScene, mentions: readonly Mention[], clause: string): OrderAct[] {
  const { menu, state } = scene;
  const verb = IS_ADD.test(clause);
  const open = waitingItems(scene);
  // "Two large pizzas" names no item, so the person hears the menu
  if (open.length === 0 && asksForKind(mentions)) return [{ type: "ask", about: "menu" }];
  if (mentions.some((mention) => mention.type === "instead") && state.order.lines.length > 0) return changesOf(scene, mentions);
  // "The margherita without basil", when the order has one
  const named = mentions.find((mention) => mention.type === "item");
  if (!verb && mentions.length > 1 && named?.pointed === true && !named.less && lineOf(state.order, { item: named.id }) !== undefined && mentions.indexOf(named) === 0) return changesOf(scene, mentions);
  const groups = groupsOf(mentions, true);
  // The same groups, with no count from "a"
  const plain = groupsOf(mentions, false);
  const [only] = groups;
  if (only !== undefined && only.item === undefined) {
    if (open.length > 0 && only.size !== undefined) return answerOf(menu, plain[0]!, open[0]!);
    const parts = partsOf(menu, only, lineOf(state.order)?.item);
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
  return groups.flatMap((group, place): OrderAct[] => {
    const { item } = group;
    if (item === undefined) return [];
    const { count } = plain[place]!;
    if (group.less === true) return [{ type: "remove", of: choiceOf(menu, state.order, group), ...(count !== undefined && { count }) }];
    // "A large margherita" answers the question for the size of the margherita, and adds no second one
    const waits = group.size === undefined || AGAIN.test(clause) ? -1 : open.indexOf(item);
    if (waits < 0) return [{ type: "add", ...partsOf(menu, group, item), item }];
    open.splice(waits, 1);
    return answerOf(menu, plain[place]!, item);
  });
}

/** This function takes the old count away: "three colas, not two" and "not two colas, three" give three colas. */
function withoutOldCount(key: string): string | undefined {
  const words = key.split(" ");
  const not = words.findIndex((word, at) => word === "not" && at + 1 < words.length && countAt(words, at + 1) !== undefined);
  if (not < 0) return undefined;
  const rest = [...words.slice(0, not), ...words.slice(not + 1 + countAt(words, not + 1)!.length)];
  return rest.some((_, at) => countAt(rest, at) !== undefined) ? rest.join(" ") : undefined;
}

/** This function gives the change of a clause that corrects the one line of an item, or `undefined`: "I said three colas". */
function correctionOf(scene: OrderScene, mentions: readonly Mention[], clause: string): OrderAct | undefined {
  const { menu, state: { order } } = scene;
  const items = mentions.flatMap((mention) => (mention.type === "item" ? [mention] : []));
  const [item] = items;
  if (items.length !== 1 || item!.less || MORE_PIECES.test(clause) || waitingItems(scene).includes(item!.id)) return undefined;
  const lines = order.lines.filter((line) => line.item === item!.id);
  const [group] = groupsOf(mentions, false);
  const { item: _, ...to } = partsOf(menu, group!, item!.id);
  return lines.length !== 1 || isEmpty(to) ? undefined : { type: "change", of: { line: lines[0]!.line }, to };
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
  /** True after a "no" to the read-back: "No, two colas" corrects the colas. */
  let refused = false;
  /** True when a wish has no word of the menu. */
  let unclear = false;
  // "No, a cola" is a no and a cola, and "no cola" takes the cola away
  for (const sentence of text.replace(/(^|[.!?;]\s*)(no|nope|nah),\s+(?!thank)/gi, "$1$2. ").split(/[.!?;]+/)) {
    const spoken = spokenKey(sentence);
    const corrected = withoutOldCount(spoken);
    const key = corrected ?? spoken;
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
      const yes = YES.test(clause);
      // "Yes, that's all" says yes to the read-back, and ends the order before it
      const end = yes && scene.state.phase === "check" ? "yes" : DONE.test(clause) ? "done" : yes ? "yes" : NO.test(clause) ? "no" : undefined;
      if (end === "done") other = { type: "done" };
      const found = mentions.some((mention) => mention.type === "item" || mention.type === "option" || mention.type === "size");
      if (KEEP.test(clause)) continue;
      if (TIMES.test(clause) || (!found && (WISH.test(clause) || (IS_ADD.test(clause) && !/\b(?:that|it|this)$/.test(clause))))) unclear = true;
      if (TIMES.test(clause)) continue;
      const correction = corrected !== undefined || refused || CORRECTS.test(clause) ? correctionOf(scene, mentions, clause) : undefined;
      if (NO.test(clause) && scene.state.phase === "check") refused = true;
      if (found && SHOULD_BE.test(clause)) acts.push(...changesOf(scene, mentionsOf(scene.menu, clause.replace(/\bno (?=(?:the|my|that|this)\b)/, ""))));
      else if (!found && IS_REMOVE.test(clause) && EVERYTHING.test(clause)) acts.push(...scene.state.order.lines.map(({ line }) => ({ type: "remove" as const, of: { line } })));
      else if (correction !== undefined && !IS_REMOVE.test(clause) && !IS_CHANGE.test(clause)) acts.push(correction);
      else if (IS_REMOVE.test(clause) || TAKE_OFF.test(clause)) {
        // "I don't want that" needs a word that points at a line
        if (found || /\b(?:that|it|last)\b/.test(clause)) acts.push(...removalsOf(scene, mentions));
      } else if (IS_CHANGE.test(clause)) acts.push(...changesOf(scene, mentions));
      else if (found || asksForKind(mentions)) acts.push(...additionsOf(scene, mentions, clause));
      if (!found && end !== undefined) other ??= { type: end };
    }
  }
  // "Yes, and add a cola": the change is first, and the person hears the order again before the yes counts
  const changes = acts.some((act) => act.type !== "ask" && act.type !== "read");
  if (other !== undefined && (!changes || other.type === "done") && !(unclear && other.type === "yes")) acts.push(other);
  return acts;
}
