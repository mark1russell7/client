/** The talks of the demo host: the order of the pizza shop, and the helper of a sales meeting. */

import { createNotesTalk, createOrderTalk, understandWithModel, type Talk, type TalkHostOptions } from "@procedures/talk";
import { MEETING } from "./meeting.ts";
import { PIZZA_MENU } from "./pizza.ts";

/** This function gives the talks. With `model`, the language model of the host reads the order. Without it, rules read it. */
export function demoTalks(model: boolean): TalkHostOptions {
  return {
    talks: {
      pizza: createOrderTalk({ menu: PIZZA_MENU, ...(model && { understand: understandWithModel({ constrained: false }) }) }) as Talk,
      meeting: createNotesTalk(MEETING) as Talk,
    },
    ...(model && { calls: ["llm.structured"] }),
  };
}
