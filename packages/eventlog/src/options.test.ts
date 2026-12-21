import { checkSpace, enumerateSpace } from "@mark1russell7/strategy-space";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { decodeCatalogEntry } from "./index.js";
import {
  OPTIONS_SPACE,
  SWITCHES,
  SWITCH_NAMES,
  SWITCH_RULES,
  compactOptions,
  decodeEventOptions,
  entryOptions,
  optionsConfig,
  optionsId,
  optionsProblems,
  optionsSettings,
  previewOptions,
  promisesOf,
  settingsOf,
  type EventOptions,
} from "./options.js";
import { entryInput, errorOf, valueOf } from "../test/samples.js";

/** A good set of switches of the space, from its sample. */
const goodOptions: fc.Arbitrary<EventOptions> = fc
  .integer({ min: 0, max: 100_000 })
  .map((seed) => enumerateSpace(OPTIONS_SPACE, { mode: "sample", n: 1, seed, draw: "walk" })[0]!.stages as EventOptions)
  .filter((options) => optionsProblems(options).length === 0);

describe("the space of the switches", () => {
  it("is a good space, and its defaults are the log with no switch", () => {
    expect(checkSpace(OPTIONS_SPACE)).toEqual([]);
    expect(optionsProblems({})).toEqual([]);
    expect(optionsSettings()).toEqual({
      delivery: "at-least-once",
      order: "workspace",
      durability: "sync",
      receive: { mode: "doorbell", ms: 5_000 },
      backpressure: { mode: "credit", items: 64 },
      retention: { mode: "keep" },
      leaseMs: undefined,
      retry: { tries: 5, baseMs: 100, capMs: 5_000 },
      failure: "dead-letter",
      delayMs: 0,
      expiryMs: undefined,
      lane: 5,
      batch: { events: 1, waitMs: 0 },
      versions: "accepts",
    });
  });

  it("gives a stable id for the defaults, so an old record of an id stays correct", () => {
    expect(optionsId()).toBe("39df18c58f51c405");
  });

  it("refuses the pair of each rule with its reason", () => {
    for (const { constraint, reason } of SWITCH_RULES) {
      const { not: other } = constraint.then as { not: { stage: string; option: string } };
      const pair = { [constraint.if.stage]: { option: constraint.if.option }, [other.stage]: { option: other.option } } as EventOptions;
      expect(optionsProblems(pair).some((one) => one.text.endsWith(reason) && one.switches.includes(other.stage as never))).toBe(true);
    }
  });

  it("lets each value of each switch occur in a good set", () => {
    for (const one of SWITCHES) {
      for (const value of one.values) {
        const [config] = enumerateSpace(OPTIONS_SPACE, { mode: "sample", n: 1, seed: 1, draw: "walk", fixed: { [one.name]: value.id } });
        expect(config!.stages[one.name]!.option).toBe(value.id);
      }
    }
  });

  it("refuses a time that cannot be, an unknown switch and a param out of its range", () => {
    expect(optionsProblems({ retry: { option: "backoff", params: { baseMs: 100, capMs: 50 } } })).toEqual([{ switches: ["retry"], text: "retry backoff: capMs is less than baseMs." }]);
    expect(optionsProblems({ delay: { option: "after", params: { ms: 500 } }, expiry: { option: "after", params: { ms: 500 } } })).toMatchObject([{ switches: ["expiry", "delay"] }]);
    expect(optionsProblems({ color: { option: "red" } } as never)).toEqual([{ switches: [], text: "There is no switch color." }]);
    expect(optionsProblems({ backpressure: { option: "credit", params: { items: 0 } } })).toMatchObject([{ switches: ["backpressure"] }]);
    expect(optionsProblems({ order: { option: "sideways" } })).toMatchObject([{ switches: ["order"] }]);
  });

  it("throws for the settings, the id and the short form of a set with a problem", () => {
    const bad: EventOptions = { delivery: { option: "at-most-once" } };
    expect(() => optionsSettings(bad)).toThrow(RangeError);
    expect(() => optionsId(bad)).toThrow(RangeError);
    expect(() => compactOptions(bad)).toThrow(RangeError);
  });

  it("gives one id for two spellings, and the short form keeps the id and the settings", () => {
    fc.assert(
      fc.property(goodOptions, (options) => {
        const short = compactOptions(options);
        expect(optionsId(short)).toBe(optionsId(options));
        expect(optionsSettings(short)).toEqual(optionsSettings(options));
        expect(valueOf(decodeEventOptions(JSON.parse(JSON.stringify(short))))).toEqual(short);
        expect(Object.keys(optionsConfig(short).stages)).toEqual(SWITCH_NAMES);
      }),
      { numRuns: 60 },
    );
    expect(compactOptions({ retry: { option: "backoff", params: { tries: 5 } } })).toEqual({});
  });
});

describe("the switches of a catalog file", () => {
  it("reads a text or a record, and names the bad switch", () => {
    expect(valueOf(decodeEventOptions({ order: "key", retention: { option: "age", params: { days: 3 } }, fanout: { option: "queue" } }))).toEqual({
      order: { option: "key" },
      retention: { option: "age", params: { days: 3 } },
      fanout: { option: "queue" },
    });
    expect(errorOf(decodeEventOptions("key")).path).toEqual([]);
    expect(errorOf(decodeEventOptions({ color: "red" })).path).toEqual(["color"]);
    expect(errorOf(decodeEventOptions({ order: "sideways" }))).toMatchObject({ path: ["order"], expected: "one of workspace, none, key, total" });
    expect(errorOf(decodeEventOptions({ order: 4 })).path).toEqual(["order"]);
    expect(errorOf(decodeEventOptions({ retention: { option: "age", params: 3 } })).path).toEqual(["retention", "params"]);
    expect(errorOf(decodeEventOptions({ retention: { option: "age", params: { days: "3" } } })).path).toEqual(["retention"]);
    // The rule names the value that the file has, not the default of the other switch.
    expect(errorOf(decodeEventOptions({ failure: "skip" })).path).toEqual(["failure"]);
    expect(errorOf(decodeEventOptions({ delivery: "at-most-once", retry: "none" }))).toMatchObject({ path: ["delivery"] });
  });

  it("is a part of the catalog entry, and refuses two rules of the retention", () => {
    expect(valueOf(decodeCatalogEntry(entryInput())).options).toBeUndefined();
    const entry = valueOf(decodeCatalogEntry({ ...entryInput(), options: { order: "key" } }));
    expect(entry.options).toEqual({ order: { option: "key" } });
    expect(settingsOf(entry).order).toBe("key");
    expect(errorOf(decodeCatalogEntry({ ...entryInput(), options: { delivery: "at-least-once", failure: "skip" } })).path).toEqual(["options", "delivery"]);
    expect(errorOf(decodeCatalogEntry({ ...entryInput(), retention: { maxAgeDays: 3 }, options: { retention: "latest" } })).path).toEqual(["options", "retention"]);
    expect(errorOf(decodeCatalogEntry({ ...entryInput(), retention: "keep", options: { retention: "latest" } })).path).toEqual(["options", "retention"]);
  });

  it("reads the field retention of the entry as its switch", () => {
    expect(entryOptions({ retention: { maxAgeDays: 7 }, options: { order: { option: "none" } } })).toEqual({ order: { option: "none" }, retention: { option: "age", params: { days: 7 } } });
    expect(settingsOf({ retention: { maxAgeDays: 7 } }).retention).toEqual({ mode: "age", days: 7 });
    expect(settingsOf({ retention: "keep" }).retention).toEqual({ mode: "keep" });
  });
});

describe("the preview of a set of switches", () => {
  it("gives the promises of the defaults as data and as sentences", () => {
    const preview = previewOptions({});
    expect(preview).toMatchObject({ kind: "good", options: {}, promises: { loss: ["host-loss"], duplicates: "delivery", order: "workspace", notBeforeMs: 0, notAfterMs: undefined, findMs: 5_000 } });
    expect(preview.kind === "good" && preview.text).toEqual([
      "These causes can lose an event: the loss of the host.",
      "The work of an event can start again after a stop or a failure, so make the work idempotent.",
      "The events of one workspace come in the order of the log.",
      "With no ring, a consumer finds a new event in 5000 ms.",
    ]);
  });

  it("names each cause of a loss, and the times", () => {
    const lossy = optionsSettings({
      delivery: { option: "at-most-once" },
      durability: { option: "memory" },
      retry: { option: "none" },
      failure: { option: "skip" },
      backpressure: { option: "drop-oldest" },
      retention: { option: "count" },
      expiry: { option: "after", params: { ms: 9 } },
      delay: { option: "after", params: { ms: 4 } },
    });
    expect(promisesOf(lossy)).toMatchObject({ loss: ["process-stop", "power-cut", "host-loss", "consumer-stop", "failure", "overflow", "expiry", "retention"], duplicates: "none", notBeforeMs: 4, notAfterMs: 9 });
    const strong = previewOptions({ delivery: { option: "effectively-once" }, durability: { option: "replica" }, delay: { option: "after", params: { ms: 4 } }, expiry: { option: "after", params: { ms: 9 } } });
    expect(strong.kind === "good" && strong.text).toEqual([
      "These causes can lose an event: a delivery after the expiry.",
      "The writes of the work stay one time, also when the event comes again.",
      "The events of one workspace come in the order of the log.",
      "An event comes 4 ms or more after its append.",
      "No work starts 9 ms or more after the append.",
      "With no ring, a consumer finds a new event in 5000 ms.",
    ]);
    const safe = previewOptions({ durability: { option: "replica" } });
    expect(safe.kind === "good" && safe.text[0]).toBe("No one fault loses an event.");
  });

  it("gives the reasons of a contradiction", () => {
    expect(previewOptions({ delivery: { option: "at-most-once" }, retry: { option: "none" } })).toEqual({
      kind: "refused",
      problems: [{ switches: ["delivery", "failure"], text: "delivery at-most-once with failure dead-letter: A dead letter asks for one more delivery, and the event comes at most one time." }],
    });
  });
});
