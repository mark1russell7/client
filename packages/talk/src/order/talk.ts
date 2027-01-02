/**
 * The talk that takes an order: the greeting, the changes of the order, the read-back and the yes of the person.
 *
 * - An understander changes a text into acts. This file does the acts and chooses the sentences.
 * - The order is complete only after the person heard all of it with its total, and said yes.
 * - A person can speak before the total. The talk then reads the order again, also after a yes.
 */

import * as z from "zod";
import type { Talk, TalkContext, TalkTurn } from "../talk.js";
import { understandOrder } from "./rules.js";
import type { Menu } from "./menu.js";
import { changeOrder, EMPTY_ORDER, fitsMenu, OrderActSchema, OrderSchema, type Order, type OrderAct } from "./order.js";
import { answerSentences, orderView, readBack, resultSentence, sizeQuestion, totalSentence, type OrderView } from "./sentences.js";

/** An act that waits for a size. */
export type WaitingAct = Extract<OrderAct, { type: "add" | "change" }>;

/** The state of an order talk. */
export interface OrderTalkState {
  readonly format: "talk-order/1";
  readonly order: Order;
  /** `open`: the person can add and change. `check`: the person hears the order and says yes or no. `done`: the order is complete. */
  readonly phase: "open" | "check" | "done";
  /** The acts that wait for a size, in sequence. */
  readonly waiting: readonly WaitingAct[];
}

/** What an understander knows about the talk. */
export interface OrderScene {
  readonly menu: Menu;
  readonly state: OrderTalkState;
}

/** A function that changes a text of the person into acts. An empty list tells that the text has no act. */
export type UnderstandOrder = (text: string, scene: OrderScene, ctx: TalkContext) => readonly OrderAct[] | Promise<readonly OrderAct[]>;

/** The settings of an order talk. */
export interface OrderTalkOptions {
  readonly menu: Menu;
  /** The default is `understandOrder`: rules with the words of the menu, and no model. */
  readonly understand?: UnderstandOrder | undefined;
}

const MOST_WAITING = 10;
const StateSchema = z
  .object({ format: z.literal("talk-order/1"), order: OrderSchema, phase: z.enum(["open", "check", "done"]), waiting: z.array(OrderActSchema.refine((act) => act.type === "add" || act.type === "change")).max(MOST_WAITING) })
  .strict();

const MORE = "Anything else?";
const CORRECT = "Is that correct?";

/** This function gives the item of an act that waits for a size, or `undefined` when the line went away. */
function waitingItem(order: Order, act: WaitingAct, menu: Menu): string | undefined {
  const result = changeOrder(menu, order, act);
  return result.type === "size" ? result.item : undefined;
}

/** This function gives the talk that takes an order from a menu. */
export function createOrderTalk({ menu, understand = understandOrder }: OrderTalkOptions): Talk<OrderTalkState> {
  const turnOf = (state: OrderTalkState, say: readonly string[]): TalkTurn<OrderTalkState> & { readonly view: OrderView } => ({ state, say, done: state.phase === "done", view: orderView(menu, state.order) });
  return {
    kind: "order",
    missed: ["I did not hear that. Please say it again."],
    start: () => turnOf({ format: "talk-order/1", order: EMPTY_ORDER, phase: "open", waiting: [] }, [`Hello, this is ${menu.name}.`, "What can I get you?"]),
    readState(value) {
      const state = StateSchema.safeParse(value);
      if (!state.success || !fitsMenu(menu, state.data.order)) return undefined;
      // The refine above lets only these two types through
      const waiting = state.data.waiting as WaitingAct[];
      return waiting.every((act) => waitingItem(state.data.order, act, menu) !== undefined) ? { ...state.data, waiting } : undefined;
    },
    async turn(state, text, ctx) {
      if (state.phase === "done") return turnOf(state, ["Your order is complete. Thank you."]);
      const acts = await understand(text, { menu, state }, ctx);
      const say: string[] = [];
      let { order } = state;
      let phase: OrderTalkState["phase"] = state.phase;
      let waiting = [...state.waiting];
      let changed = false;
      /** True when the person did not hear the total of the read-back: only the question after it can stay unheard. */
      const cut = state.phase === "check" && (ctx.unheard ?? 0) > 1;
      /** The order that this turn read back. */
      let read: Order | undefined;
      const change = (act: WaitingAct | Extract<OrderAct, { type: "remove" }>): void => {
        const result = changeOrder(menu, order, act);
        const full = waiting.length === MOST_WAITING;
        if (result.type === "size" && act.type !== "remove" && !full) waiting = [...waiting, act];
        changed ||= result.order !== order;
        order = result.order;
        const sentence = resultSentence(menu, result.type === "size" && full ? { type: "refused", order, reason: "no-more" } : result);
        if (sentence !== undefined) say.push(sentence);
      };
      for (const act of acts) {
        switch (act.type) {
          case "add":
          case "change":
          case "remove":
            change(act);
            break;
          case "size": {
            const first = act.item === undefined ? waiting[0] : waiting.find((each) => waitingItem(order, each, menu) === act.item);
            if (first === undefined) {
              change({ type: "change", of: { item: act.item }, to: { size: act.size } });
              break;
            }
            const sized: WaitingAct = first.type === "add" ? { ...first, size: act.size } : { ...first, to: { ...first.to, size: act.size } };
            const result = changeOrder(menu, order, sized);
            // With a wrong size, the question comes again
            if (result.type !== "refused") waiting = waiting.filter((each) => each !== first);
            change(sized);
            break;
          }
          case "ask":
            say.push(...answerSentences(menu, order, act));
            break;
          case "read":
            read = order;
            say.push(...(order.lines.length === 0 ? ["Your order is empty."] : readBack(menu, order)));
            break;
          case "yes":
            break;
          case "no":
            // "No" to the question for a size drops the act that waits
            if (waiting.length > 0) waiting = waiting.slice(1);
            else if (phase === "check") {
              phase = "open";
              say.push("What can I change?");
            } else phase = "check";
            break;
          case "done":
            phase = "check";
            break;
        }
      }
      // A yes completes only the order that the person heard: a wish in the same text comes first, also a refused one
      if (state.phase === "check" && !cut && acts.some((act) => act.type === "yes") && acts.every((act) => act.type === "yes" || act.type === "done")) phase = "done";
      // A removed line takes its waiting change with it
      waiting = waiting.filter((act) => waitingItem(order, act, menu) !== undefined);
      if (phase === "done") return turnOf({ ...state, order, phase, waiting }, [totalSentence(menu, order), "Your order is complete. Thank you."]);
      if (acts.length === 0) say.push("I did not understand that.");
      if (waiting.length > 0) {
        say.push(sizeQuestion(menu, waitingItem(order, waiting[0]!, menu)!));
        return turnOf({ ...state, order, phase: "open", waiting }, say);
      }
      if (phase === "check" && order.lines.length === 0) {
        phase = "open";
        say.push("Your order is empty.", "What can I get you?");
      } else if (phase === "check") {
        // The person hears the full order again after each change, and after the last "that is all"
        if ((changed || cut || state.phase !== "check") && read !== order) say.push(...readBack(menu, order));
        say.push(CORRECT);
      } else if (!say.includes("What can I change?")) say.push(order.lines.length === 0 ? "What can I get you?" : MORE);
      return turnOf({ ...state, order, phase, waiting }, say);
    },
  };
}
