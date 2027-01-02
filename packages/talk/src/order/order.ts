/**
 * An order as data, and its changes. An act is one step that the person wants, for example "add two large pizzas".
 *
 * - An act has only ids, counts and no price. Each price comes from the menu, in `receiptOf`.
 * - An order has no price too. So no text of a person and no answer of a model can change a price.
 * - An act that the menu does not permit changes nothing, and its result tells the reason.
 */

import * as z from "zod";
import { type Menu, type MenuItem } from "./menu.js";

/** The most pieces of one line, and the most lines of one order. */
export const MOST_PIECES = 50;

const Id = z.string().min(1).max(64);
const Ids = z.array(Id).max(20);
const Count = z.number().int().min(1).max(MOST_PIECES);

/** One line of an order. */
export interface OrderLine {
  /** The number of the line. It stays the same for the life of the order. */
  readonly line: number;
  readonly item: string;
  readonly size?: string | undefined;
  /** The options that the person added. */
  readonly with: readonly string[];
  /** The options of the item that the person left out. */
  readonly without: readonly string[];
  readonly count: number;
}

/** An order. */
export interface Order {
  readonly lines: readonly OrderLine[];
  /** The number of the next line. */
  readonly next: number;
}

/** The schema of an order that comes back from a caller. */
export const OrderSchema: z.ZodType<Order> = z
  .object({ lines: z.array(z.object({ line: z.number().int().min(1), item: Id, size: Id.optional(), with: Ids, without: Ids, count: Count }).strict()).max(MOST_PIECES), next: z.number().int().min(1) })
  .strict();

/** An order with no line. */
export const EMPTY_ORDER: Order = { lines: [], next: 1 };

/** The parts of a line that an act names. */
export interface LineParts {
  readonly item?: string | undefined;
  readonly size?: string | undefined;
  readonly count?: number | undefined;
  /** The options to add. */
  readonly with?: readonly string[] | undefined;
  /** The options to leave out. */
  readonly without?: readonly string[] | undefined;
}

/** The line that an act is about: its number, or the last line with this item and size. With no field, it is the last line. */
export interface LineChoice {
  readonly line?: number | undefined;
  readonly item?: string | undefined;
  readonly size?: string | undefined;
}

/** One step of the person in an order. */
export type OrderAct =
  | ({ readonly type: "add"; readonly item: string } & Omit<LineParts, "item">)
  | { readonly type: "change"; readonly of?: LineChoice | undefined; readonly to: LineParts }
  | { readonly type: "remove"; readonly of?: LineChoice | undefined; readonly count?: number | undefined }
  /** A size alone: the answer to a question, or a change of the last line. `item` tells which of the waiting items gets the size */
  | { readonly type: "size"; readonly size: string; readonly item?: string | undefined }
  | { readonly type: "ask"; readonly about: "menu" | "total" }
  | { readonly type: "ask"; readonly about: "item" | "option"; readonly id: string }
  /** The person wants to hear the order */
  | { readonly type: "read" }
  | { readonly type: "yes" }
  | { readonly type: "no" }
  /** The person wants nothing more */
  | { readonly type: "done" };

const Parts = { item: Id.optional(), size: Id.optional(), count: Count.optional(), with: Ids.optional(), without: Ids.optional() };
const Choice = z.object({ line: z.number().int().min(1).optional(), item: Id.optional(), size: Id.optional() });

/** The schema of an act, for example from a model. A field that the schema does not know, for example a price, goes away. */
export const OrderActSchema: z.ZodType<OrderAct> = z.union([
  z.object({ ...Parts, type: z.literal("add"), item: Id }),
  z.object({ type: z.literal("change"), of: Choice.optional(), to: z.object(Parts) }),
  z.object({ type: z.literal("remove"), of: Choice.optional(), count: Count.optional() }),
  z.object({ type: z.literal("size"), size: Id, item: Id.optional() }),
  z.object({ type: z.literal("ask"), about: z.enum(["menu", "total"]) }),
  z.object({ type: z.literal("ask"), about: z.enum(["item", "option"]), id: Id }),
  z.object({ type: z.enum(["read", "yes", "no", "done"]) }),
]);

/** The reason that an act changed nothing. */
export type Refusal =
  | { readonly reason: "no-item"; readonly id: string }
  | { readonly reason: "no-line"; readonly item?: string | undefined }
  | { readonly reason: "no-size"; readonly item: string }
  | { readonly reason: "no-option"; readonly item: string; readonly option: string }
  | { readonly reason: "no-more" };

/** The result of an act on an order. `size` tells that the act needs a size first. */
export type OrderResult =
  | { readonly type: "added" | "changed"; readonly order: Order; readonly line: OrderLine }
  | { readonly type: "removed"; readonly order: Order; readonly line: OrderLine }
  | { readonly type: "size"; readonly order: Order; readonly item: string }
  | ({ readonly type: "refused"; readonly order: Order } & Refusal);

/** This function gives the item with an id. */
export const itemOf = (menu: Menu, id: string): MenuItem | undefined => menu.items.find((item) => item.id === id);

/** This function gives the line that an act is about. */
export function lineOf(order: Order, of: LineChoice = {}): OrderLine | undefined {
  return order.lines.findLast((line) => (of.line === undefined || line.line === of.line) && (of.item === undefined || line.item === of.item) && (of.size === undefined || line.size === of.size));
}

/** The parts of a line before the check of the menu. */
interface Draft extends LineParts {
  readonly item: string;
  readonly count: number;
}

/** This function checks a line with the menu. It gives the line, the need for a size, or the reason of a refusal. */
function checked(menu: Menu, draft: Draft, start: Pick<OrderLine, "with" | "without">): Omit<OrderLine, "line"> | { readonly needs: "size" } | Refusal {
  const item = itemOf(menu, draft.item);
  if (item === undefined) return { reason: "no-item", id: draft.item };
  if (draft.count > MOST_PIECES) return { reason: "no-more" };
  const own = new Set(item.has);
  const can = new Set(item.options);
  const [more, less] = [new Set(start.with), new Set(start.without)];
  for (const option of draft.with ?? []) {
    if (own.has(option)) less.delete(option);
    if (can.has(option)) more.add(option);
    else if (!own.has(option)) return { reason: "no-option", item: item.id, option };
  }
  for (const option of draft.without ?? []) {
    more.delete(option);
    if (own.has(option)) less.add(option);
    else if (!can.has(option)) return { reason: "no-option", item: item.id, option };
  }
  const only = item.sizes?.length === 1 ? item.sizes[0]!.id : undefined;
  const size = draft.size ?? only;
  if (item.sizes !== undefined && size === undefined) return { needs: "size" };
  if (size !== undefined && !(item.sizes ?? []).some((each) => each.id === size)) return { reason: "no-size", item: item.id };
  return { item: item.id, ...(size !== undefined && { size }), with: [...more], without: [...less], count: draft.count };
}

/** This function does an act that changes an order. The order of the input stays the same. */
export function changeOrder(menu: Menu, order: Order, act: Extract<OrderAct, { type: "add" | "change" | "remove" }>): OrderResult {
  if (act.type === "add") {
    if (order.lines.length === MOST_PIECES) return { type: "refused", order, reason: "no-more" };
    const parts = checked(menu, { ...act, count: act.count ?? 1 }, { with: [], without: [] });
    if ("needs" in parts) return { type: "size", order, item: act.item };
    if ("reason" in parts) return { type: "refused", order, ...parts };
    const line: OrderLine = { line: order.next, ...parts };
    return { type: "added", order: { lines: [...order.lines, line], next: order.next + 1 }, line };
  }
  const old = lineOf(order, act.of);
  if (old === undefined) return { type: "refused", order, reason: "no-line", item: act.of?.item };
  if (act.type === "remove") {
    if (act.count !== undefined && act.count < old.count) return replaced(order, { ...old, count: old.count - act.count });
    return { type: "removed", order: { ...order, lines: order.lines.filter((line) => line !== old) }, line: old };
  }
  const { to } = act;
  const other = to.item !== undefined && to.item !== old.item;
  // A different item keeps the size when it has it, and no option: the options of the old item are not for the new one
  const sizes = itemOf(menu, to.item ?? old.item)?.sizes ?? [];
  const kept = sizes.some((size) => size.id === old.size) ? old.size : undefined;
  const parts = checked(menu, { item: to.item ?? old.item, size: to.size ?? kept, count: to.count ?? old.count, with: to.with, without: to.without }, other ? { with: [], without: [] } : old);
  if ("needs" in parts) return { type: "size", order, item: to.item ?? old.item };
  if ("reason" in parts) return { type: "refused", order, ...parts };
  return replaced(order, { line: old.line, ...parts });
}

/** This function puts a changed line into its place. */
function replaced(order: Order, line: OrderLine): OrderResult {
  return { type: "changed", order: { ...order, lines: order.lines.map((each) => (each.line === line.line ? line : each)) }, line };
}

/** The price of one line. Each number is a count of the smallest coin. */
export interface ReceiptLine {
  readonly line: number;
  readonly count: number;
  /** The price of one piece with its options. */
  readonly each: number;
  readonly total: number;
}

/** The prices of an order, from the menu. */
export interface Receipt {
  readonly lines: readonly ReceiptLine[];
  readonly total: number;
}

/** This function gives the price of one piece of a line, from the menu. */
export function piecePrice(menu: Menu, line: Pick<OrderLine, "item" | "size" | "with">): number {
  const item = itemOf(menu, line.item);
  const base = line.size === undefined ? item?.price : item?.sizes?.find((size) => size.id === line.size)?.price;
  if (base === undefined) throw new RangeError("The menu has no price for a line of the order.");
  return line.with.reduce((sum, id) => {
    const option = menu.options.find((each) => each.id === id);
    if (option === undefined) throw new RangeError("The menu has no price for an option of the order.");
    return sum + option.price;
  }, base);
}

/** This function gives the prices of an order. Only the menu gives a price. */
export function receiptOf(menu: Menu, order: Order): Receipt {
  const lines = order.lines.map((line) => {
    const each = piecePrice(menu, line);
    return { line: line.line, count: line.count, each, total: each * line.count };
  });
  return { lines, total: lines.reduce((sum, line) => sum + line.total, 0) };
}

/** This function tells if each line of an order from a caller agrees with the menu. */
export function fitsMenu(menu: Menu, order: Order): boolean {
  const numbers = new Set(order.lines.map((line) => line.line));
  return (
    numbers.size === order.lines.length &&
    order.lines.every((line) => {
      const item = itemOf(menu, line.item);
      return (
        line.line < order.next &&
        item !== undefined &&
        (item.sizes === undefined ? line.size === undefined : item.sizes.some((size) => size.id === line.size)) &&
        line.with.every((id, at) => (item.options ?? []).includes(id) && line.with.indexOf(id) === at) &&
        line.without.every((id, at) => (item.has ?? []).includes(id) && line.without.indexOf(id) === at)
      );
    })
  );
}
