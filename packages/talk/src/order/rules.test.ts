/** The rules on sentences of an order, one at a time. Each row starts from the same order. */

import { describe, expect, it } from "vitest";
import { PIZZA_MENU } from "../../demo/pizza.ts";
import { hostOf } from "../../test/host.js";
import { createOrderTalk, type OrderAct, type OrderTalkState, type Talk } from "../index.js";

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
    ["Uh, no the margherita should be small", ["1 small Margherita pizza", COLAS]],
    ["I said three colas, not two", [MARGHERITA, "3 colas"]],
    ["Not two colas, three", [MARGHERITA, "3 colas"]],
    ["Only one cola", [MARGHERITA, "1 cola"]],
    ["One cola is enough", [MARGHERITA, "1 cola"]],
    ["Just one more cola", [MARGHERITA, COLAS, "1 cola"]],
    ["Just two waters", [MARGHERITA, COLAS, "2 bottles of water"]],
    ["No that's wrong, I wanted a large margherita", ["1 large Margherita pizza", COLAS]],
    ["Double the colas", [MARGHERITA, COLAS]],
    ["Cancel the whole order", []],
    ["Remove everything", []],
    ["Add mushrooms", ["1 medium Margherita pizza with mushrooms", COLAS]],
    // A word that takes away
    ["No colas, please", [MARGHERITA]],
    ["I do not want the colas", [MARGHERITA]],
    ["I don't need a cola", [MARGHERITA]],
    ["No garlic bread, please", [MARGHERITA, COLAS]],
    ["No, a garlic bread", [MARGHERITA, COLAS, "1 garlic bread"]],
    ["A green salad, not a garlic bread", [MARGHERITA, COLAS, "1 green salad"]],
    ["Change the colas to water, not the salad", [MARGHERITA, "2 bottles of water"]],
    ["Don't forget the garlic bread", [MARGHERITA, COLAS, "1 garlic bread"]],
    ["A small margherita with no basil and extra cheese", [MARGHERITA, COLAS, "1 small Margherita pizza with extra cheese and no basil"]],
    ["A small margherita with no extra cheese", [MARGHERITA, COLAS, "1 small Margherita pizza"]],
    // Counts
    ["Twenty waters", [MARGHERITA, COLAS, "20 bottles of water"]],
    ["Twenty five waters", [MARGHERITA, COLAS, "25 bottles of water"]],
    ["Two dozen waters", [MARGHERITA, COLAS, "24 bottles of water"]],
    ["Half a dozen waters", [MARGHERITA, COLAS, "6 bottles of water"]],
    ["A dozen waters", [MARGHERITA, COLAS, "12 bottles of water"]],
    ["Cancel that one", [MARGHERITA]],
    ["A large margherita, one water", [MARGHERITA, COLAS, "1 large Margherita pizza", "1 bottle of water"]],
    // Words that change nothing
    ["Don't remove the colas", [MARGHERITA, COLAS]],
    ["I don't want to cancel the colas", [MARGHERITA, COLAS]],
    ["Don't make it large", [MARGHERITA, COLAS]],
    ["No more colas", [MARGHERITA, COLAS]],
    ["Two large pizzas", [MARGHERITA, COLAS]],
    ["A large pizza with olives", [MARGHERITA, COLAS]],
    ["The constructor has two colors", [MARGHERITA, COLAS]],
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
    ["Two large pizzas", ["We have Margherita pizza, pepperoni pizza, veggie pizza, green salad, garlic bread, cola and bottle of water.", "Anything else?"]],
    ["I want a pizza", ["We have Margherita pizza, pepperoni pizza, veggie pizza, green salad, garlic bread, cola and bottle of water.", "Anything else?"]],
    ["I don't want anything else", ["Your order is:", "1 medium Margherita pizza, 12 dollars and 50 cents.", "2 colas, 4 dollars and 50 cents.", "The total is 17 dollars.", "Is that correct?"]],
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

  it.each<[texts: readonly string[], lines: readonly string[]]>([
    [["A margherita", "A large margherita, please"], ["1 large Margherita pizza"]],
    [["A margherita", "I'd like a large one"], ["1 large Margherita pizza"]],
    [["A margherita", "Make it a large one"], ["1 large Margherita pizza"]],
    [["A margherita", "Make it a large margherita"], ["1 large Margherita pizza"]],
    [["Two margheritas", "Make it a large one"], ["2 large Margherita pizzas"]],
    [["Two margheritas", "The large margheritas"], ["2 large Margherita pizzas"]],
    [["A cola", "A margherita", "A large pizza"], ["1 cola", "1 large Margherita pizza"]],
    [["A margherita", "A large margherita with olives, and a cola"], ["1 large Margherita pizza with olives", "1 cola"]],
    [["A margherita", "Two large"], ["2 large Margherita pizzas"]],
    // The person chooses the second size first
    [["A margherita and a veggie", "A small veggie", "Large"], ["1 small veggie pizza", "1 large Margherita pizza"]],
    [["A margherita and a veggie", "A large margherita and a small veggie"], ["1 large Margherita pizza", "1 small veggie pizza"]],
    [["A margherita", "And another large margherita", "Small"], ["1 large Margherita pizza", "1 small Margherita pizza"]],
    // The pronoun "one" is not a count
    [["Two small margheritas", "Make it a large one"], ["2 large Margherita pizzas"]],
  ])("takes the answer to the question for a size one time: %j", async (texts, lines) => {
    const last = (await host.talk("pizza", texts)).at(-1)!;
    expect(last.view.lines.map((line) => line.text)).toEqual(lines);
    expect(last.state.waiting).toEqual([]);
  });

  it("completes an order with a usual yes, and not with a yes before the read-back", async () => {
    for (const yes of ["Yes, that's it", "Yes, that's all", "OK, that is everything"]) expect((await host.talk("pizza", ["A cola", "That's all", yes])).at(-1)!.done).toBe(true);
    const more = (await host.talk("pizza", ["A cola", "Yes, that's all"])).at(-1)!;
    expect(more).toMatchObject({ done: false, state: { phase: "check" } });
  });

  it.each<[what: string, acts: readonly OrderAct[], say: string]>([
    ["a change after the yes", [{ type: "yes" }, { type: "add", item: "water" }], "1 bottle of water, 1 dollar and 50 cents."],
    ["a change before the yes", [{ type: "add", item: "water" }, { type: "yes" }], "1 bottle of water, 1 dollar and 50 cents."],
    ["a wish that the menu does not have", [{ type: "yes" }, { type: "add", item: "gold" }], "That is not on the menu."],
    ["an item with no size", [{ type: "yes" }, { type: "add", item: "veggie" }], "Which size for the veggie pizza: small, medium or large?"],
  ])("does not complete an order with %s in one text", async (_what, acts, say) => {
    const model = hostOf({ talks: { pizza: createOrderTalk({ menu: PIZZA_MENU, understand: (text) => (text === "all" ? acts : text === "done" ? [{ type: "done" }] : [{ type: "add", item: "cola" }]) }) as Talk } });
    const last = (await model.talk("pizza", ["cola", "done", "all"])).at(-1)!;
    expect(last.done).toBe(false);
    expect(last.say).toContain(say);
  });

  it("corrects a line after a no to the read-back, and adds only what the order does not have", async () => {
    const heard = (await host.talk("pizza", ["A cola", "That's all"])).at(-1)!.state;
    const linesOf = async (text: string): Promise<readonly string[]> => (await host.turn("pizza", heard, text)).view.lines.map((line) => line.text);
    expect(await linesOf("No, two colas")).toEqual(["2 colas"]);
    expect(await linesOf("No, two waters")).toEqual(["1 cola", "2 bottles of water"]);
    expect(await linesOf("No, also two colas")).toEqual(["1 cola", "2 colas"]);
  });

  it("does not complete an order when the person spoke before the total", async () => {
    const heard = (await host.talk("pizza", ["A cola", "That's all"])).at(-1)!;
    expect(heard.say.slice(-2)).toEqual(["The total is 2 dollars and 25 cents.", "Is that correct?"]);
    const again = await host.turn("pizza", heard.state, "OK", heard.say.length);
    expect(again).toMatchObject({ done: false, say: heard.say });
    expect((await host.turn("pizza", heard.state, "OK", 2)).done).toBe(false);
    // Only the question stays unheard
    expect((await host.turn("pizza", again.state, "OK", 1)).done).toBe(true);
  });

  it("reads the new order back after a change in the same text", async () => {
    const heard = (await host.talk("pizza", ["A cola", "That's all"])).at(-1)!.state;
    const changed = await host.turn("pizza", heard, "Can you read that back? And add a garlic bread");
    expect(changed.say.slice(-3)).toEqual(["1 garlic bread, 4 dollars and 75 cents.", "The total is 7 dollars.", "Is that correct?"]);
    const same = await host.turn("pizza", heard, "Can you read that back?");
    expect(same.say.filter((sentence) => sentence.startsWith("The total"))).toHaveLength(1);
  });

  it("asks again when a yes comes with a wish that it does not know", async () => {
    const heard = (await host.talk("pizza", ["A cola", "That's all"])).at(-1)!.state;
    for (const text of ["Right, and no ice", "Yes, with a straw", "Yes, and add a beer", "Yes. But quickly"]) expect((await host.turn("pizza", heard, text)).done, text).toBe(false);
    for (const text of ["Yes, no changes", "Yes, no problem", "Yes, I want that", "Yes, thank you"]) expect((await host.turn("pizza", heard, text)).done, text).toBe(true);
  });

  it("does not complete an order that the person did not hear", async () => {
    const model = hostOf({ talks: { pizza: createOrderTalk({ menu: PIZZA_MENU, understand: () => [{ type: "add", item: "cola" }, { type: "done" }, { type: "yes" }] }) as Talk } });
    expect((await model.talk("pizza", ["x"])).at(-1)).toMatchObject({ done: false, state: { phase: "check" } });
  });

  it("tells that it does not take more questions for a size than its limit", async () => {
    const acts = Array.from({ length: 11 }, (): OrderAct => ({ type: "add", item: "veggie" }));
    const last = (await hostOf({ talks: { pizza: createOrderTalk({ menu: PIZZA_MENU, understand: () => acts }) as Talk } }).talk("pizza", ["x"])).at(-1)!;
    expect(last.state.waiting).toHaveLength(10);
    expect(last.say).toEqual(["That is more than I can take in one order.", "Which size for the veggie pizza: small, medium or large?"]);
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
