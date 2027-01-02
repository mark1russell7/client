/** The telemetry of the talks. No signal holds a text of the person, a name of the talk or a state. */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as z from "zod";
import { context } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createProcedure, createRegistry, defineModule } from "@procedures/client";
import { captureCall, describeCallTelemetry } from "@procedures/client/testing";
import { PIZZA_MENU } from "../demo/pizza.ts";
import { createOrderTalk, createTalkModule, MODEL_FAILED, TALK_KIND, TALK_OUTCOME, TALK_TURNS, understandWithModel, type Talk } from "./index.js";

const SECRET = "zq-private";
const registerContext = (): void => void context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
const broken = defineModule("a made-up model", [
  createProcedure()
    .path(["llm", "structured"])
    .input(z.object({}).passthrough())
    .output(z.unknown())
    .meta({ effects: { reads: [], writes: [] } })
    .handler(async () => {
      throw new Error(`The model did not read ${SECRET}`);
    })
    .build(),
]);
const pizza = createOrderTalk({ menu: PIZZA_MENU, understand: understandWithModel() }) as Talk;
const registry = createRegistry(broken, createTalkModule({ talks: { [SECRET]: pizza }, calls: ["llm.structured"] }));
const { state } = pizza.start();

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "@procedures/talk",
    registry,
    capture: captureTelemetry(),
    registerContext,
    cases: [
      { path: ["talk", "start"], input: { talk: SECRET }, secret: SECRET },
      { path: ["talk", "turn"], input: { talk: SECRET, state: { secret: SECRET }, text: SECRET }, error: "VALIDATION_ERROR", secret: SECRET },
    ],
  },
);

describe("the counters of the talks", () => {
  const capture = captureTelemetry();
  let unregister: () => void = () => undefined;
  beforeAll(() => {
    registerContext();
    unregister = capture.register();
  });
  afterAll(async () => {
    unregister();
    await capture.shutdown();
    context.disable();
  });

  it("count each turn by its kind and outcome, and each text that the model did not read", async () => {
    const { points, spans, exported } = await captureCall(capture, registry, ["talk", "turn"], { talk: SECRET, state, text: `A cola for ${SECRET}` });
    const own = points.filter(({ name }) => name === TALK_TURNS || name === MODEL_FAILED).map(({ name, attributes }) => [name, attributes]);
    expect(own).toEqual(expect.arrayContaining([[TALK_TURNS, { [TALK_KIND]: "order", [TALK_OUTCOME]: "said" }], [MODEL_FAILED, { "error.type": expect.any(String) }]]));
    const [failed, ...others] = (await capture.logRecords()).filter((record) => (record as { eventName?: string }).eventName === MODEL_FAILED);
    expect(others).toEqual([]);
    // The record is in the trace of the turn
    const turn = spans.find(({ name }) => name === "talk.turn")!;
    expect((failed as { spanContext?: { traceId: string } }).spanContext?.traceId).toBe(turn.spanContext().traceId);
    expect(exported).not.toContain(SECRET);
  });
});
