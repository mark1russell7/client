/** The menu and the order with made-up menus and made-up acts from seeds. */

import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { PIZZA_MENU } from "../../demo/pizza.ts";
import { changeOrder, createOrderTalk, EMPTY_ORDER, MOST_PIECES, orderView, priceText, priceWords, readMenu, receiptOf, type Menu, type Order, type OrderAct } from "../index.js";
import { fitsMenu } from "./order.js";

const { money } = PIZZA_MENU;
const OPTIONS = ["a", "b", "c"] as const;
const price = fc.integer({ min: 0, max: 100_000 });
const some = fc.uniqueArray(fc.constantFrom(...OPTIONS), { maxLength: 3 });
const item = fc.record({ sizes: fc.uniqueArray(fc.constantFrom("s", "m", "l"), { maxLength: 3 }), prices: fc.array(price, { minLength: 4, maxLength: 4 }), options: some, has: some });
const menu: fc.Arbitrary<Menu> = fc.record({ items: fc.array(item, { minLength: 1, maxLength: 4 }), prices: fc.array(price, { minLength: 3, maxLength: 3 }) }).map(({ items, prices }) =>
  readMenu({
    format: "talk-menu/1",
    name: "Made up",
    money,
    items: items.map((each, at) => ({ id: `i${at}`, name: `item ${at}`, options: each.options, has: each.has, ...(each.sizes.length === 0 ? { price: each.prices[3] } : { sizes: each.sizes.map((id, size) => ({ id, name: id, price: each.prices[size] })) }) })),
    options: OPTIONS.map((id, at) => ({ id, name: `option ${id}`, price: prices[at] })),
  }),
);
const id = fc.constantFrom("i0", "i1", "i2", "i3", "i9");
const size = fc.constantFrom("s", "m", "l", "x");
const optionIds = fc.uniqueArray(fc.constantFrom(...OPTIONS, "z"), { maxLength: 2 });
const count = fc.integer({ min: 1, max: MOST_PIECES });
const parts = fc.record({ item: id, size, count, with: optionIds, without: optionIds }, { requiredKeys: [] });
const of = fc.record({ line: fc.integer({ min: 1, max: 6 }), item: id, size }, { requiredKeys: [] });
const act: fc.Arbitrary<Extract<OrderAct, { type: "add" | "change" | "remove" }>> = fc.oneof(
  fc.tuple(parts, id).map(([rest, own]) => ({ ...rest, type: "add" as const, item: own })),
  fc.record({ type: fc.constant("change" as const), of, to: parts }),
  fc.record({ type: fc.constant("remove" as const), of, count }, { requiredKeys: ["type"] }),
);

describe("an order", () => {
  it("agrees with the menu after each act, and only the menu gives its prices", () => {
    fc.assert(
      fc.property(menu, fc.array(act, { maxLength: 12 }), (made, acts) => {
        const talk = createOrderTalk({ menu: made });
        let order: Order = EMPTY_ORDER;
        for (const each of acts) {
          const before = JSON.stringify(order);
          const result = changeOrder(made, order, each);
          expect(JSON.stringify(order)).toBe(before);
          if (result.type === "refused" || result.type === "size") expect(result.order).toBe(order);
          order = result.order;
          expect(fitsMenu(made, order)).toBe(true);
          const state = { format: "talk-order/1", order, phase: "open", waiting: [] };
          expect(talk.readState(JSON.parse(JSON.stringify(state)))).toEqual(state);
          // A second calculation, from the list of the menu
          const list = new Map(made.items.flatMap((one) => (one.sizes ?? [{ id: "", price: one.price! }]).map((own) => [`${one.id}/${own.id}`, own.price] as const)));
          const more = new Map(made.options.map((one) => [one.id, one.price]));
          const totals = order.lines.map((line) => (list.get(`${line.item}/${line.size ?? ""}`)! + line.with.reduce((sum, one) => sum + more.get(one)!, 0)) * line.count);
          const receipt = receiptOf(made, order);
          expect(receipt.lines.map((line) => line.total)).toEqual(totals);
          expect(receipt.total).toBe(totals.reduce((sum, one) => sum + one, 0));
          expect(orderView(made, order).lines).toHaveLength(order.lines.length);
        }
      }),
      { seed: 20270102, numRuns: 300 },
    );
  });

  it("gives an error for a line that the menu does not have", () => {
    const line = { line: 1, item: "cola", with: [], without: [], count: 1 };
    expect(() => receiptOf(PIZZA_MENU, { lines: [{ ...line, item: "gold" }], next: 2 })).toThrow(RangeError);
    expect(() => receiptOf(PIZZA_MENU, { lines: [{ ...line, with: ["gold"] }], next: 2 })).toThrow(RangeError);
  });

  const pizza = { line: 1, item: "margherita", size: "small", with: ["olives"], without: ["basil"], count: 2 };
  const stateOf = (line: object, next = 2): unknown => ({ format: "talk-order/1", order: { lines: [{ ...pizza, ...line }], next }, phase: "open", waiting: [] });

  it("reads a state from a caller only when each line agrees with the menu", () => {
    const talk = createOrderTalk({ menu: PIZZA_MENU });
    expect(talk.readState(stateOf({}))).toEqual(stateOf({}));
    expect(talk.readState(stateOf({ item: "cola", size: undefined, with: [], without: [] }))).toBeDefined();
  });

  it.each<[what: string, line: object, next?: number]>([
    ["an item that the menu does not have", { item: "gold" }],
    ["a size that the item does not have", { size: "giant" }],
    ["no size for an item with sizes", { size: undefined }],
    ["a size for an item with one price", { item: "cola", with: [], without: [] }],
    ["an option that the menu does not have", { with: ["gold"] }],
    ["an option of a different item", { item: "salad", size: undefined, with: ["pepperoni"], without: [] }],
    ["an option two times", { with: ["olives", "olives"] }],
    ["an option on an item with no options", { item: "cola", size: undefined, without: [] }],
    ["a part to leave out that the item does not have", { without: ["onions"] }],
    ["a part to leave out two times", { without: ["basil", "basil"] }],
    ["the number of the next line", {}, 1],
    ["a price of its own", { price: 1 }],
  ])("refuses a state with %s", (_what, line, next) => {
    expect(createOrderTalk({ menu: PIZZA_MENU }).readState(stateOf(line, next))).toBeUndefined();
  });

  it("keeps the size and drops the options when a line changes to a different item", () => {
    const order: Order = { lines: [pizza], next: 2 };
    const change = (to: Extract<OrderAct, { type: "change" }>["to"]) => changeOrder(PIZZA_MENU, order, { type: "change", to });
    expect(change({ item: "veggie" })).toMatchObject({ type: "changed", line: { line: 1, item: "veggie", size: "small", with: [], without: [], count: 2 } });
    expect(change({ item: "margherita", size: "large" })).toMatchObject({ type: "changed", line: { ...pizza, size: "large" } });
    expect(change({ count: 3 })).toMatchObject({ type: "changed", line: { ...pizza, count: 3 } });
    expect(change({ with: ["basil"] })).toMatchObject({ type: "changed", line: { ...pizza, without: [] } });
    const drink = change({ item: "cola" });
    expect(drink).toMatchObject({ type: "changed", line: { item: "cola", with: [], without: [], count: 2 } });
    expect(drink.order.lines[0]).not.toHaveProperty("size");
    expect(changeOrder(PIZZA_MENU, drink.order, { type: "change", to: { item: "veggie" } })).toMatchObject({ type: "size", item: "veggie" });
  });

  it("removes some pieces of a line, or all of them", () => {
    const order: Order = { lines: [pizza], next: 2 };
    expect(changeOrder(PIZZA_MENU, order, { type: "remove", count: 1 })).toMatchObject({ type: "changed", line: { ...pizza, count: 1 } });
    expect(changeOrder(PIZZA_MENU, order, { type: "remove", count: 2 })).toMatchObject({ type: "removed", order: { lines: [], next: 2 } });
    expect(changeOrder(PIZZA_MENU, order, { type: "remove" })).toMatchObject({ type: "removed", order: { lines: [] } });
    expect(changeOrder(PIZZA_MENU, order, { type: "remove", of: { size: "large" } })).toMatchObject({ type: "refused", reason: "no-line" });
  });

  it("has a limit for its lines", () => {
    let order: Order = EMPTY_ORDER;
    for (let at = 0; at < MOST_PIECES; at += 1) order = changeOrder(PIZZA_MENU, order, { type: "add", item: "cola" }).order;
    expect(changeOrder(PIZZA_MENU, order, { type: "add", item: "cola" })).toMatchObject({ type: "refused", reason: "no-more" });
  });
});

describe("a menu", () => {
  it("says the same price as the screen", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 99_999_999 }), (cents) => {
        const [, whole, part] = /^(?:(\d+) dollars?)?(?: and )?(?:(\d+) cents?)?$/.exec(priceWords(money, cents))!;
        expect(Number(whole ?? 0) * 100 + Number(part ?? 0)).toBe(cents);
        expect(priceText(money, cents).replace(/[$,]/g, "")).toBe((cents / 100).toFixed(2));
      }),
      { seed: 20270102, numRuns: 500 },
    );
    expect([0, 1, 100, 101, 1850].map((cents) => priceWords(money, cents))).toEqual(["0 dollars", "1 cent", "1 dollar", "1 dollar and 1 cent", "18 dollars and 50 cents"]);
  });

  it.each<[problem: string, change: (menu: Menu) => unknown]>([
    ["has a price or sizes", (menu) => ({ ...menu, items: [{ id: "x", name: "x" }] })],
    ["the item cola is in the menu two times", (menu) => ({ ...menu, items: [...menu.items, menu.items.find((each) => each.id === "cola")] })],
    ["names the option gold", (menu) => ({ ...menu, items: [{ id: "x", name: "x", price: 1, options: ["gold"] }] })],
    ["price", (menu) => ({ ...menu, items: [{ id: "x", name: "x", price: 1.5 }] })],
    ["ZZZ", (menu) => ({ ...menu, money: { ...menu.money, unit: "ZZZ" } })],
  ])("gives an error: %s", (problem, change) => {
    expect(() => readMenu(change(PIZZA_MENU))).toThrow(new RegExp(problem, "i"));
  });
});
