/** The rules on sentences of an order, one at a time. Each row starts from the same order. */

import { describe, expect, it } from "vitest";
import { PIZZA_MENU } from "../../demo/pizza.ts";
import { hostOf } from "../../test/host.js";
import { createOrderTalk, type OrderTalkState, type Talk } from "../index.js";

const host = hostOf({ talks: { pizza: createOrderTalk({ menu: PIZZA_MENU }) as Talk } });
const MARGHERITA = "1 medium Margherita pizza";
const COLAS = "2 colas";

/** The state after the person ordered a margherita and two colas. */
async function ordered(): Promise<OrderTalkState> {
  return (await host.talk("pizza", ["A medium margherita and two colas"])).at(-1)!.state;
}

describe("the rules", () => {
  it.each<[text: string, lines: readonly string[]]>([
    ["Add a garlic bread", [MARGHERITA, COLAS, "1 garlic bread"]],
    ["I'll take a green salad with onions and olives, and three waters", [MARGHERITA, COLAS, "1 green salad with onions and olives", "3 bottles of water"]],
    ["Could I have a big pepperoni", [MARGHERITA, COLAS, "1 large pepperoni pizza"]],
    ["Another margherita, large", [MARGHERITA, COLAS, "1 large Margherita pizza"]],
    ["Make the margherita a large", ["1 large Margherita pizza", COLAS]],
    ["Make the margherita large and the colas three", ["1 large Margherita pizza", "3 colas"]],
    ["Change the medium margherita to a small veggie", ["1 small veggie pizza", COLAS]],
    ["Switch the colas to water", [MARGHERITA, "2 bottles of water"]],
    ["Make that two margheritas", ["2 medium Margherita pizzas", COLAS]],
    ["Put pepperoni on the margherita", ["1 medium Margherita pizza with pepperoni slices", COLAS]],
    ["Add extra cheese to the margherita", ["1 medium Margherita pizza with extra cheese", COLAS]],
    ["The margherita without basil", ["1 medium Margherita pizza with no basil", COLAS]],
    ["Take the basil off", ["1 medium Margherita pizza with no basil", COLAS]],
    ["I don't want the colas", [MARGHERITA]],
    ["Cancel that", [MARGHERITA]],
    ["Get rid of the margherita", [COLAS]],
    ["Take off one cola", [MARGHERITA, "1 cola"]],
    ["That's all, and a garlic bread", [MARGHERITA, COLAS, "1 garlic bread"]],
    ["Margheritas, two large", [MARGHERITA, COLAS, "2 large Margherita pizzas"]],
    ["Add garlic bread, and make the margherita small", ["1 small Margherita pizza", COLAS, "1 garlic bread"]],
    ["Three waters instead of the colas", [MARGHERITA, "3 bottles of water"]],
    ["Cancel the water", [MARGHERITA, COLAS]],
    ["Add mushrooms", ["1 medium Margherita pizza with mushrooms", COLAS]],
    // Words that change nothing
    ["What is on the veggie pizza?", [MARGHERITA, COLAS]],
    ["How much are the mushrooms?", [MARGHERITA, COLAS]],
    ["I would like a hamburger", [MARGHERITA, COLAS]],
    ["It rains a lot today", [MARGHERITA, COLAS]],
    ["", [MARGHERITA, COLAS]],
  ])("%s", async (text, lines) => {
    const answer = await host.turn("pizza", await ordered(), text);
    expect(answer.view.lines.map((line) => line.text)).toEqual(lines);
  });

  it.each<[text: string, say: readonly string[]]>([
    ["What do you have?", ["We have Margherita pizza, pepperoni pizza, veggie pizza, green salad, garlic bread, cola and bottle of water.", "Anything else?"]],
    ["How much is the garlic bread?", ["The garlic bread costs 4 dollars and 75 cents.", "Anything else?"]],
    ["What is on the veggie pizza?", ["It has mushrooms, peppers and onions, and no meat.", "The veggie pizza costs 10 dollars for small, 13 dollars and 75 cents for medium and 17 dollars and 50 cents for large.", "Anything else?"]],
    ["How much are the onions?", ["Onions costs 80 cents.", "Anything else?"]],
    ["What's the total?", ["The total is 17 dollars.", "Anything else?"]],
    ["Can you read that back?", ["Your order is:", "1 medium Margherita pizza, 12 dollars and 50 cents.", "2 colas, 4 dollars and 50 cents.", "The total is 17 dollars.", "Anything else?"]],
    ["I would like a hamburger", ["I did not understand that.", "Anything else?"]],
    ["Remove the salad", ["There is no green salad in your order.", "Anything else?"]],
    ["Make the cola large", ["The cola has only one size.", "Anything else?"]],
    ["Add olives to the cola", ["The cola does not come with olives.", "Anything else?"]],
    ["60 waters", ["That is more than I can take in one order.", "Anything else?"]],
    ["Hold the basil", ["I changed that to 1 medium Margherita pizza with no basil, 12 dollars and 50 cents.", "Anything else?"]],
    ["No", ["Your order is:", "1 medium Margherita pizza, 12 dollars and 50 cents.", "2 colas, 4 dollars and 50 cents.", "The total is 17 dollars.", "Is that correct?"]],
    ["Nothing else", ["Your order is:", "1 medium Margherita pizza, 12 dollars and 50 cents.", "2 colas, 4 dollars and 50 cents.", "The total is 17 dollars.", "Is that correct?"]],
  ])("answers: %s", async (text, say) => {
    expect((await host.turn("pizza", await ordered(), text)).say).toEqual(say);
  });

  it("asks for each size, and a no drops the question", async () => {
    const [, asked, second, dropped] = await host.talk("pizza", ["A margherita and a veggie pizza", "large", "No"]);
    expect(asked!.say).toEqual(["Which size for the Margherita pizza: small, medium or large?"]);
    expect(second!.say).toEqual(["I added 1 large Margherita pizza, 16 dollars.", "Which size for the veggie pizza: small, medium or large?"]);
    expect(dropped!.view.lines.map((line) => line.text)).toEqual(["1 large Margherita pizza"]);
  });

  it("takes a size or a topping alone for the last line", async () => {
    const answers = await host.talk("pizza", ["A small margherita", "Large", "Add mushrooms", "Huge"]);
    expect(answers.map((answer) => answer.view.lines[0]?.text)).toEqual([undefined, "1 small Margherita pizza", "1 large Margherita pizza", "1 large Margherita pizza with mushrooms", "1 large Margherita pizza with mushrooms"]);
  });

  it("opens the order again after a no to the read-back", async () => {
    const answers = await host.talk("pizza", ["A cola", "That's all", "No", "Remove the cola", "Yes", "A water", "That's all", "Yes"]);
    expect(answers[3]!.say).toEqual(["What can I change?"]);
    expect(answers[4]!.say).toEqual(["I removed 1 cola.", "What can I get you?"]);
    expect(answers.map((answer) => answer.done)).toEqual([false, false, false, false, false, false, false, false, true]);
    expect(answers.at(-1)!.say).toEqual(["The total is 1 dollar and 50 cents.", "Your order is complete. Thank you."]);
  });

  it("drops a change that waits for a size when its line goes away", async () => {
    const answers = await host.talk("pizza", ["A cola", "Change the cola to a margherita", "Cancel the cola"]);
    expect(answers[2]!.say).toEqual(["Which size for the Margherita pizza: small, medium or large?"]);
    expect(answers[3]!).toMatchObject({ say: ["I removed 1 cola.", "What can I get you?"], state: { waiting: [] } });
  });

  it("asks again after a size that the item does not have", async () => {
    const [, , wrong] = await hostOf({ talks: { pizza: createOrderTalk({ menu: PIZZA_MENU, understand: (text) => (text === "x" ? [{ type: "size", size: "huge" }] : [{ type: "add", item: "veggie" }]) }) as Talk } }).talk("pizza", ["a", "x"]);
    expect(wrong!.say).toEqual(["The veggie pizza has the sizes small, medium and large.", "Which size for the veggie pizza: small, medium or large?"]);
  });

  it("does not complete an order with no line, or with a change after the read-back", async () => {
    const empty = (await host.talk("pizza", ["That's all"])).at(-1)!;
    expect(empty).toMatchObject({ done: false, say: ["Your order is empty.", "What can I get you?"] });
    const [, , , changed, done] = await host.talk("pizza", ["A cola", "That's all", "Yes, and add a garlic bread", "Yes"]);
    expect(changed!.done).toBe(false);
    expect(changed!.say).toContain("1 garlic bread, 4 dollars and 75 cents.");
    expect(done).toMatchObject({ done: true, view: { total: "$7.00" } });
    expect((await host.turn("pizza", done!.state, "One more cola")).view.total).toBe("$7.00");
  });

  it("refuses a state that a caller changed", async () => {
    const state = await ordered();
    const [line] = state.order.lines;
    const wrong: readonly unknown[] = [
      null,
      { ...state, format: "talk-order/2" },
      { ...state, total: 1 },
      { ...state, order: { ...state.order, lines: [{ ...line, price: 1 }] } },
      { ...state, order: { ...state.order, lines: [{ ...line, item: "gold-pizza" }] } },
      { ...state, order: { ...state.order, lines: [{ ...line, count: -3 }] } },
      { ...state, order: { ...state.order, lines: [line, line] } },
      { ...state, waiting: [{ type: "remove" }] },
      { ...state, waiting: [{ type: "add", item: "cola" }] },
    ];
    for (const each of wrong) await expect(host.turn("pizza", each, "A cola")).rejects.toThrow("Start the talk again");
    await expect(host.start("sushi")).rejects.toThrow("no talk with that name");
  });
});
