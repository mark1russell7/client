// The root registers nothing: give createTalkModule() to createRegistry()
export * from "./module.js";
export type { Talk, TalkContext, TalkTurn } from "./talk.js";
export { TALK_ENDS, TALK_INTERRUPTIONS, TALK_KIND, TALK_OPERATION, TALK_OUTCOME, TALK_RETRIES, TALK_TURNS, TALK_WAIT } from "./telemetry.js";
export { createNotesTalk, type NotesTalkOptions, type NotesTalkState, type TalkNote } from "./notes.js";
export { priceText, priceWords, readMenu, type Menu, type MenuItem, type MenuMoney, type MenuOption, type MenuSize } from "./order/menu.js";
export { changeOrder, EMPTY_ORDER, MOST_PIECES, receiptOf, type LineChoice, type LineParts, type Order, type OrderAct, type OrderLine, type OrderResult, type Receipt, type ReceiptLine, type Refusal } from "./order/order.js";
export { lineWords, orderView, readBack, type OrderView, type OrderViewLine } from "./order/sentences.js";
export { createOrderTalk, type OrderScene, type OrderTalkOptions, type OrderTalkState, type UnderstandOrder, type WaitingAct } from "./order/talk.js";
export { understandOrder } from "./order/rules.js";
export { actsInstruction, actsSchema, MODEL_FAILED, understandWithModel, type OrderModelOptions } from "./order/model.js";
