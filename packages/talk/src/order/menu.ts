/**
 * The menu of an order as data. Each price is a whole number of the smallest coin, for example 1850 for $18.50, so a sum is
 * exact. The menu names the coins too, because a voice says "18 dollars and 50 cents".
 */

import { format, quantity } from "@mark1russell7/quantity";
import * as z from "zod";

const Id = z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/);
const Name = z.string().trim().min(1).max(80);
const Words = z.array(Name).max(20).optional();
const Price = z.number().int().min(0).max(100_000_000);

/** The money of a menu. */
export interface MenuMoney {
  /** The unit of `@mark1russell7/quantity`, for example `USD`. */
  readonly unit: string;
  /** The decimal places of the unit: 2 for dollars with cents. */
  readonly digits: number;
  /** One coin and many coins of the unit, for example `["dollar", "dollars"]`. */
  readonly whole: readonly [one: string, many: string];
  /** One and many of the smallest coin, for example `["cent", "cents"]`. */
  readonly part: readonly [one: string, many: string];
}

/** One size of an item, with its price. */
export interface MenuSize {
  readonly id: string;
  readonly name: string;
  /** Other words for the size, for example `big`. */
  readonly words?: readonly string[] | undefined;
  readonly price: number;
}

/** One option of an item, for example more cheese. */
export interface MenuOption {
  readonly id: string;
  readonly name: string;
  readonly words?: readonly string[] | undefined;
  /** The price of the option for one piece of the item. */
  readonly price: number;
}

/** One item of a menu: it has a price, or a price for each size. */
export interface MenuItem {
  readonly id: string;
  /** The singular name, for example `Margherita pizza`. */
  readonly name: string;
  /** The plural name. The default is the English plural of the name, for example `Margherita pizzas`. */
  readonly many?: string | undefined;
  /** Other words for the item, for example `margherita`. */
  readonly words?: readonly string[] | undefined;
  /** One sentence about the item, for a question of the person. */
  readonly about?: string | undefined;
  readonly price?: number | undefined;
  readonly sizes?: readonly MenuSize[] | undefined;
  /** The ids of the options that the person can add. */
  readonly options?: readonly string[] | undefined;
  /** The ids of the options that the item has at the start, with no price of their own. The person can leave them out. */
  readonly has?: readonly string[] | undefined;
}

/** A menu. */
export interface Menu {
  readonly format: "talk-menu/1";
  /** The name of the place, for the greeting. */
  readonly name: string;
  readonly money: MenuMoney;
  readonly items: readonly MenuItem[];
  readonly options: readonly MenuOption[];
}

const MoneySchema = z.object({ unit: z.string(), digits: z.number().int().min(0).max(3), whole: z.tuple([Name, Name]), part: z.tuple([Name, Name]) }).strict();
const SizeSchema = z.object({ id: Id, name: Name, words: Words, price: Price }).strict();
const ItemSchema = z
  .object({ id: Id, name: Name, many: Name.optional(), words: Words, about: z.string().min(1).max(500).optional(), price: Price.optional(), sizes: z.array(SizeSchema).min(1).max(10).optional(), options: z.array(Id).max(100).optional(), has: z.array(Id).max(100).optional() })
  .strict()
  .refine((item) => (item.price === undefined) !== (item.sizes === undefined), { message: "An item has a price or sizes, and not the two." });

const MenuShape = z
  .object({ format: z.literal("talk-menu/1"), name: Name, money: MoneySchema, items: z.array(ItemSchema).min(1).max(500), options: z.array(SizeSchema).max(200) })
  .strict()
  .superRefine((menu, context) => {
    const problem = (message: string): void => context.addIssue({ code: "custom", message });
    const twice = (what: string, ids: readonly string[]): void => {
      for (const id of new Set(ids.filter((each, at) => ids.indexOf(each) !== at))) problem(`The ${what} ${id} is in the menu two times.`);
    };
    twice("item", menu.items.map((item) => item.id));
    twice("option", menu.options.map((option) => option.id));
    for (const item of menu.items) {
      twice(`size of ${item.id}`, (item.sizes ?? []).map((size) => size.id));
      for (const id of [...(item.options ?? []), ...(item.has ?? [])]) if (!menu.options.some((option) => option.id === id)) problem(`The item ${item.id} names the option ${id}, and the menu does not have it.`);
    }
  });

/** This function reads a menu from a value and checks it. A menu that is not correct gives an error with each problem. */
export function readMenu(value: unknown): Menu {
  const menu = MenuShape.parse(value);
  // A unit that is not money gives its error here, not in a talk
  format(quantity(0, menu.money.unit));
  return menu;
}

/** This function gives a price as text for a screen, for example `$18.50`. */
export function priceText(money: MenuMoney, price: number): string {
  return format(quantity(price / 10 ** money.digits, money.unit), { digits: money.digits });
}

/** This function gives a price in words for a voice, for example `18 dollars and 50 cents`. */
export function priceWords(money: MenuMoney, price: number): string {
  const base = 10 ** money.digits;
  const [whole, part] = [Math.floor(price / base), price % base];
  const coins = (count: number, [one, many]: readonly [string, string]): string => `${count} ${count === 1 ? one : many}`;
  if (part === 0) return coins(whole, money.whole);
  return whole === 0 ? coins(part, money.part) : `${coins(whole, money.whole)} and ${coins(part, money.part)}`;
}
