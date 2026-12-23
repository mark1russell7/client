// The stages of the first words of the copilot on a scripted engine: the child spans of `copilot.say`, the histogram of the stages, and
// the times in the event `end`. The calls go through the interceptor of the sample host. The people and the records are made up.
import { describe, expect, it } from "vitest";
import { PAT } from "../test/sample-app.js";
import { all, eventOf, sampleHost } from "../test/sample-host.js";
import { useTelemetry } from "../test/telemetry.js";
import { COPILOT_STAGE_NAMES as N, COPILOT_STAGES } from "./stages.js";
import { words } from "./testing.js";

const capture = useTelemetry();

/** The time that the scripted model waits before its first text, in milliseconds. */
const MODEL_MS = 60;

describe("the stages of the first words", () => {
  it("gives a child span of copilot.say for each stage, the histogram of the stages, and the times in the end event", async () => {
    const host = sampleHost({
      scopeMs: 0,
      answer: async function* () {
        await new Promise((resolve) => setTimeout(resolve, MODEL_MS));
        yield* words("The roof leaks.");
      },
    });
    const project = host.shop.addPlan({ name: "The shed", readers: ["pat"] });
    host.shop.addNote({ title: "The roof of the shed", text: "The roof leaks", readers: ["pat"], plan: project });
    try {
      const ends = [];
      for (const text of ["What is open?", "And next?"]) ends.push(eventOf(await all(await host.say({ project, text }, PAT)), "end"));
      // The event `end` has the time of each stage. The model stage holds the wait of the model.
      for (const end of ends) {
        expect(Object.keys(end.stages).sort()).toEqual([...COPILOT_STAGES].sort());
        expect(end.stages.model).toBeGreaterThanOrEqual(MODEL_MS - 5);
        expect(end.firstTextMs).toBeGreaterThanOrEqual(end.stages.model!);
      }
      const spans = await capture.spans();
      const says = spans.filter((span) => span.name === "copilot.say");
      expect(says).toHaveLength(2);
      for (const say of says) {
        const children = spans.filter((span) => span.parentSpanContext?.spanId === say.spanContext().spanId && span.name !== "copilot.procedure_call");
        expect(children.map((span) => span.name).sort()).toEqual(COPILOT_STAGES.map((stage) => `copilot.${stage}`).sort());
        for (const child of children) expect(child.spanContext().traceId).toBe(say.spanContext().traceId);
        const context = children.find((span) => span.name === "copilot.context")!;
        expect(context.attributes[N.messageChars]).toEqual(expect.any(Number));
      }
      const points = (await capture.points()).filter((point) => point.name === N.metric);
      const keys = points.map((point) => `${String(point.attributes[N.stage])}/${String(point.attributes[N.start])}`).sort();
      expect(keys).toEqual(COPILOT_STAGES.flatMap((stage) => [`${stage}/cold`, `${stage}/warm`]).sort());
      // No attribute of a point names a project or a person.
      expect(JSON.stringify(points.map((point) => point.attributes))).not.toContain(project);
    } finally {
      await host.copilot.stop();
    }
  });
});
