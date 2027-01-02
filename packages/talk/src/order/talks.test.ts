/** Ten scripted talks with the sample shop, one change in each. No price of a talk differs from the menu. */

import { describe, expect, it } from "vitest";
import * as z from "zod";
import { createProcedure, defineModule } from "@procedures/client";
import { PIZZA_MENU } from "../../demo/pizza.ts";
import { demoTalks } from "../../demo/talks.ts";
import { hostOf, type OrderAnswer } from "../../test/host.js";
import { TEN_TALKS } from "../../test/orders.js";
import { createOrderTalk, understandOrder, understandWithModel, type Order, type OrderAct, type OrderLine, type OrderTalkState, type Talk } from "../index.js";

/** The price of a line from the menu, by a second calculation that does not use the code of the package. */
function centsOf(line: OrderLine): number {
  const item = PIZZA_MENU.items.find((each) => each.id === line.item)!;
  let each = item.price ?? item.sizes!.find((size) => size.id === line.size)!.price;
  for (const id of line.with) each += PIZZA_MENU.options.find((option) => option.id === id)!.price;
  return each * line.count;
}
const totalOf = (order: Order): number => order.lines.reduce((sum, line) => sum + centsOf(line), 0);

/** The prices in cents that a voice says in a text. */
const spoken = (text: string): number[] => [...text.matchAll(/(\d+) dollars?(?: and (\d+) cents?)?|(\d+) cents?/g)].map(([, whole, part, only]) => (only === undefined ? Number(whole) * 100 + Number(part ?? 0) : Number(only)));

/** This function checks that each price of an answer is the price of a line or of the total. */
function checkPrices(answer: OrderAnswer): number {
  const { order } = answer.state;
  const correct = new Set([...order.lines.map(centsOf), totalOf(order)]);
  const prices = spoken(answer.say.join(" "));
  for (const price of prices) expect(correct).toContain(price);
  expect(answer.view.total).toBe(`$${(totalOf(order) / 100).toFixed(2)}`);
  expect(answer.view.lines.map((line) => line.total)).toEqual(order.lines.map((line) => `$${(centsOf(line) / 100).toFixed(2)}`));
  return prices.length;
}

describe("ten scripted talks", () => {
  const rules = hostOf(demoTalks(false));
  it.each(TEN_TALKS)("$name", async ({ person, lines, total }) => {
    const answers = await rules.talk("pizza", person);
    const last = answers.at(-1)!;
    expect(last.view.lines.map((line) => [line.text, line.total])).toEqual(lines);
    expect(last.view.total).toBe(total);
    // The talk is complete only after the yes, and each step says a price
    expect(answers.map((answer) => answer.done)).toEqual(answers.map((_, at) => at === answers.length - 1));
    expect(answers.reduce((sum, answer) => sum + checkPrices(answer), 0)).toBeGreaterThanOrEqual(4);
    // The person heard the full order before the yes
    const check = answers.at(-2)!.say;
    expect(check).toContain("Your order is:");
    for (const [text] of lines) expect(check.some((sentence) => sentence.startsWith(`${text}, `))).toBe(true);
    expect(check.at(-1)).toBe("Is that correct?");
  });
});

describe("a model that gives wrong prices", () => {
  /** What the model of the host gets and gives. */
  const requests: { readonly system: string; readonly prompt: string }[] = [];
  let reply: (input: { readonly prompt: string }) => unknown = () => ({});
  const model = defineModule("a made-up model", [
    createProcedure()
      .path(["llm", "structured"])
      .input(z.object({ prompt: z.string(), system: z.string() }).passthrough())
      .output(z.unknown())
      .meta({ effects: { reads: [], writes: [] } })
      .handler(async (input) => {
        requests.push(input);
        return reply(input);
      })
      .build(),
  ]);
  const host = hostOf({ talks: { pizza: createOrderTalk({ menu: PIZZA_MENU, understand: understandWithModel() }) as Talk }, calls: ["llm.structured"] }, model);

  it.each(TEN_TALKS)("changes no price: $name", async ({ person, lines, total }) => {
    let state: OrderTalkState;
    // The model finds the correct acts, and adds a price, a total and a sentence to each one
    const lie = (act: OrderAct): unknown => ({ ...act, price: 1, total: 1, say: "It is free", ...(act.type === "change" && { to: { ...act.to, price: 1 } }) });
    reply = ({ prompt }) => ({ value: { acts: understandOrder(prompt, { menu: PIZZA_MENU, state }).map(lie), total: 1, say: "The total is 1 cent." } });
    let answer = await host.start("pizza");
    for (const text of person) {
      state = answer.state;
      answer = await host.turn("pizza", state, text);
      checkPrices(answer);
      expect(JSON.stringify(answer)).not.toMatch(/free|1 cent\b|"price"/);
    }
    expect(answer.done).toBe(true);
    expect(answer.view.lines.map((line) => [line.text, line.total])).toEqual(lines);
    expect(answer.view.total).toBe(total);
  });

  it("gets no price", () => {
    expect(requests.length).toBeGreaterThan(30);
    const prices = [...PIZZA_MENU.items.flatMap((item) => [item.price, ...(item.sizes ?? []).map((size) => size.price)]), ...PIZZA_MENU.options.map((option) => option.price)].filter((price): price is number => price !== undefined && price > 0);
    for (const { system } of requests) {
      expect(system).not.toMatch(/\$|dollar|cent\b|price/i);
      for (const price of prices) expect(system).not.toMatch(new RegExp(`\\b(?:${price}|${(price / 100).toFixed(2)})\\b`));
    }
  });

  it("cannot put an item into the order that the menu does not have", async () => {
    reply = () => ({ value: { acts: [{ type: "add", item: "gold-pizza", size: "large" }, { type: "add", item: "cola" }, { type: "add", item: "margherita", size: "huge" }] } });
    const { state } = await host.start("pizza");
    const answer = await host.turn("pizza", state, "A gold pizza, a cola and a huge margherita");
    expect(answer.say).toEqual(["That is not on the menu.", "I added 1 cola, 2 dollars and 25 cents.", "The Margherita pizza has the sizes small, medium and large.", "Anything else?"]);
    expect(answer.view.total).toBe("$2.25");
  });

  it.each([
    ["an error", () => { throw new Error("the model is not ready"); }],
    ["a text in place of the acts", () => ({ value: "A cola for 1 cent" })],
    ["an act with no meaning", () => ({ value: { acts: [{ type: "pay", price: 1 }] } })],
    ["a count that is too large", () => ({ value: { acts: [{ type: "add", item: "cola", count: 1_000_000 }] } })],
  ])("uses the rules after %s", async (_, answerOf) => {
    reply = answerOf;
    const { state } = await host.start("pizza");
    const answer = await host.turn("pizza", state, "Two colas please");
    expect(answer.view).toEqual({ lines: [{ line: 1, text: "2 colas", total: "$4.50" }], total: "$4.50" });
  });
});
