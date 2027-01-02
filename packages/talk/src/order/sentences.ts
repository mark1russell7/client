/**
 * The sentences of an order talk. This code writes each sentence from the menu and the order. A model writes none of them, so
 * each name and each price of a sentence is a name and a price of the menu.
 */

import { listOf } from "@mark1russell7/text/english";
import { pluralOf } from "@mark1russell7/text/plural";
import { priceText, priceWords, type Menu, type MenuItem } from "./menu.js";
import { itemOf, receiptOf, type Order, type OrderAct, type OrderLine, type OrderResult } from "./order.js";

const optionNames = (menu: Menu, ids: readonly string[]): string[] => ids.map((id) => menu.options.find((option) => option.id === id)?.name ?? id);
const or = (names: readonly string[]): string => listOf(names, { conjunction: "or" });

/** This function gives the words of a line with no price, for example `2 large Margherita pizzas with mushrooms and no basil`. */
export function lineWords(menu: Menu, line: OrderLine): string {
  const item = itemOf(menu, line.item);
  const size = item?.sizes?.find((each) => each.id === line.size)?.name;
  const name = item?.name ?? line.item;
  const changes = [...optionNames(menu, line.with), ...optionNames(menu, line.without).map((option) => `no ${option}`)];
  const words = [String(line.count), ...(size === undefined ? [] : [size]), line.count === 1 ? name : (item?.many ?? pluralOf(name))].join(" ");
  return changes.length === 0 ? words : `${words} with ${listOf(changes)}`;
}

/** One line of an order for a screen. */
export interface OrderViewLine {
  readonly line: number;
  readonly text: string;
  readonly total: string;
}

/** An order with its prices as text, for a screen. */
export interface OrderView {
  readonly lines: readonly OrderViewLine[];
  readonly total: string;
}

/** This function gives an order with its prices for a screen. */
export function orderView(menu: Menu, order: Order): OrderView {
  const receipt = receiptOf(menu, order);
  return {
    lines: order.lines.map((line, at) => ({ line: line.line, text: lineWords(menu, line), total: priceText(menu.money, receipt.lines[at]!.total) })),
    total: priceText(menu.money, receipt.total),
  };
}

const sentence = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** This function gives the sentence with the total price of an order. */
export const totalSentence = (menu: Menu, order: Order): string => `The total is ${priceWords(menu.money, receiptOf(menu, order).total)}.`;

/** This function gives the sentences that read an order back: each line with its price, then the total. */
export function readBack(menu: Menu, order: Order): string[] {
  const receipt = receiptOf(menu, order);
  return ["Your order is:", ...order.lines.map((line, at) => `${lineWords(menu, line)}, ${priceWords(menu.money, receipt.lines[at]!.total)}.`), totalSentence(menu, order)];
}

/** This function gives the question for the size of an item. */
export function sizeQuestion(menu: Menu, id: string): string {
  const item = itemOf(menu, id)!;
  return `Which size for the ${item.name}: ${or((item.sizes ?? []).map((size) => size.name))}?`;
}

/** This function gives the sentence for the result of an act, or `undefined` when a question comes in its place. */
export function resultSentence(menu: Menu, result: OrderResult): string | undefined {
  switch (result.type) {
    case "added":
    case "changed": {
      const total = receiptOf(menu, { lines: [result.line], next: result.line.line + 1 }).total;
      return `${result.type === "added" ? "I added" : "I changed that to"} ${lineWords(menu, result.line)}, ${priceWords(menu.money, total)}.`;
    }
    case "removed":
      return `I removed ${lineWords(menu, result.line)}.`;
    case "size":
      return undefined;
    case "refused":
      switch (result.reason) {
        case "no-item":
          return "That is not on the menu.";
        case "no-line": {
          const name = result.item === undefined ? undefined : itemOf(menu, result.item)?.name;
          return name === undefined ? "That is not in your order." : `There is no ${name} in your order.`;
        }
        case "no-size": {
          const item = itemOf(menu, result.item)!;
          return item.sizes === undefined ? `The ${item.name} has only one size.` : `The ${item.name} has the sizes ${listOf(item.sizes.map((size) => size.name))}.`;
        }
        case "no-option":
          return `The ${itemOf(menu, result.item)!.name} does not come with ${menu.options.find((option) => option.id === result.option)?.name ?? "that"}.`;
        case "no-more":
          return "That is more than I can take in one order.";
      }
  }
}

/** This function gives the words for the price or the prices of an item. */
function itemPrice(menu: Menu, item: MenuItem): string {
  if (item.sizes === undefined) return priceWords(menu.money, item.price ?? 0);
  return listOf(item.sizes.map((size) => `${priceWords(menu.money, size.price)} for ${size.name}`));
}

/** This function gives the answer to a question about the menu or the total. */
export function answerSentences(menu: Menu, order: Order, ask: Extract<OrderAct, { type: "ask" }>): string[] {
  if (!("id" in ask)) return [ask.about === "menu" ? `We have ${listOf(menu.items.map((item) => item.name))}.` : totalSentence(menu, order)];
  if (ask.about === "option") {
    const option = menu.options.find((each) => each.id === ask.id);
    return [option === undefined ? "That is not on the menu." : `${sentence(option.name)} costs ${priceWords(menu.money, option.price)}.`];
  }
  const item = itemOf(menu, ask.id);
  if (item === undefined) return ["That is not on the menu."];
  return [...(item.about === undefined ? [] : [item.about]), `The ${item.name} costs ${itemPrice(menu, item)}.`];
}
