/**
 * The tests of the rule of the download of a local model file, and of the procedures `llm.localModels` and `llm.fetchStep`.
 * The fixtures are the facts of the connection that real browsers give.
 */
import { seedOf } from "@mark1russell7/rigor-generators";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { llmModule } from "../module.js";
import { AUTO_FETCH_MAX_BYTES, fetchStep, megabytes, metered, needsTap, offline, type ConnectionFacts, type FetchStepKind } from "./fetch-step.js";
import { ANSWER_MODEL, LOCAL_MODELS, SEARCH_MODEL, localModel, type FetchRule } from "./models.js";

const RUNS = 300;
const params = <T>(name: string): fc.Parameters<T> => ({ seed: seedOf(`llm local fetch step: ${name}`), numRuns: RUNS });

/** The facts of the connection of real browsers. */
const FIXTURES: Readonly<Record<string, ConnectionFacts>> = {
  "Chrome on a laptop on Wi-Fi": { online: true, type: "wifi", saveData: false },
  "Chrome on a desktop on Ethernet": { online: true, type: "ethernet", saveData: false },
  "Chrome on Android on mobile data": { online: true, type: "cellular", saveData: false },
  "Chrome on Android on Wi-Fi with save-data": { online: true, type: "wifi", saveData: true },
  "Chrome on a laptop through a phone over Bluetooth": { online: true, type: "bluetooth", saveData: false },
  "Chrome on a WiMAX network": { online: true, type: "wimax", saveData: false },
  "Chrome with an unknown network type": { online: true, type: "unknown", saveData: false },
  "Chrome offline": { online: false, type: "none", saveData: false },
  "Chrome on Android with no network": { online: true, type: "none" },
  "Safari and Firefox: online, with no connection facts": { online: true },
  "Safari offline": { online: false },
  "A host with no navigator": {},
};

describe("the records of the local models", () => {
  it("give the search model with no tap and the answer model only after a tap", () => {
    expect(LOCAL_MODELS.map((model) => [model.id, model.role, model.fetch])).toEqual([
      ["all-minilm-l6-v2-q8_0", "embeddings", "auto"],
      ["qwen2.5-0.5b-instruct-q4_k_m", "chat", "tap"],
    ]);
    expect(SEARCH_MODEL.dims).toBe(384);
    expect(megabytes(SEARCH_MODEL.bytes)).toBe("25.0 MB");
    expect(megabytes(ANSWER_MODEL.bytes)).toBe("491.4 MB");
    // The unit stays the same for each size, so two files compare in one look
    expect(megabytes(1_250_000_000)).toBe("1,250.0 MB");
    expect(megabytes(40_000)).toBe("0.0 MB");
    for (const model of LOCAL_MODELS) {
      expect(model.sha256).toMatch(/^[0-9a-f]{64}$/u);
      expect(model.id).toBe(model.file.replace(/\.gguf$/u, "").toLowerCase());
      expect(localModel(model.id)).toBe(model);
    }
    expect(localModel("no-such-model")).toBeUndefined();
  });
});

describe("the step of the search model (no tap)", () => {
  const expected: Readonly<Record<string, FetchStepKind>> = {
    "Chrome on a laptop on Wi-Fi": "fetch",
    "Chrome on a desktop on Ethernet": "fetch",
    "Chrome on Android on mobile data": "wait-network",
    "Chrome on Android on Wi-Fi with save-data": "wait-network",
    "Chrome on a laptop through a phone over Bluetooth": "wait-network",
    "Chrome on a WiMAX network": "wait-network",
    "Chrome with an unknown network type": "fetch",
    "Chrome offline": "offline",
    "Chrome on Android with no network": "offline",
    "Safari and Firefox: online, with no connection facts": "fetch",
    "Safari offline": "offline",
    "A host with no navigator": "fetch",
  };
  for (const [name, facts] of Object.entries(FIXTURES)) {
    it(`is ${expected[name]} for ${name}`, () => {
      expect(fetchStep(SEARCH_MODEL, facts, { kept: false, tapped: false }).step).toBe(expected[name]);
    });
  }
});

describe("the step of the answer model (only after a tap)", () => {
  it("waits for a tap on Wi-Fi, and gets the file after the tap", () => {
    const wifi = FIXTURES["Chrome on a laptop on Wi-Fi"]!;
    expect(fetchStep(ANSWER_MODEL, wifi, { kept: false, tapped: false })).toEqual({ step: "wait-tap", reason: "The file is 491.4 MB. It comes only after a tap." });
    expect(fetchStep(ANSWER_MODEL, wifi, { kept: false, tapped: true }).step).toBe("fetch");
  });

  it("waits for a network with no data limit on mobile data and with save-data, also after a tap", () => {
    for (const name of ["Chrome on Android on mobile data", "Chrome on Android on Wi-Fi with save-data"]) {
      const step = fetchStep(ANSWER_MODEL, FIXTURES[name]!, { kept: false, tapped: true });
      expect(step.step).toBe("wait-network");
      expect(step.reason).toContain("491.4 MB");
    }
  });

  it("uses a kept file offline and on mobile data", () => {
    for (const facts of Object.values(FIXTURES)) expect(fetchStep(ANSWER_MODEL, facts, { kept: true, tapped: false }).step).toBe("use");
  });
});

describe("the parts of the rule", () => {
  it("call mobile data, a shared phone connection and the save-data wish metered", () => {
    expect(metered({ type: "cellular" })).toBe(true);
    expect(metered({ type: "bluetooth" })).toBe(true);
    expect(metered({ type: "wimax" })).toBe(true);
    expect(metered({ type: "wifi", saveData: true })).toBe(true);
    expect(metered({ type: "wifi", saveData: false })).toBe(false);
    expect(metered({ type: "ethernet" })).toBe(false);
    expect(metered({})).toBe(false);
  });

  it("call a browser offline only when it says so", () => {
    expect(offline({ online: false })).toBe(true);
    expect(offline({ type: "none" })).toBe(true);
    expect(offline({ online: true, type: "wifi" })).toBe(false);
    expect(offline({})).toBe(false);
  });

  it("make a large file wait for a tap, also with the rule auto", () => {
    expect(needsTap({ fetch: "auto", bytes: AUTO_FETCH_MAX_BYTES })).toBe(false);
    expect(needsTap({ fetch: "auto", bytes: AUTO_FETCH_MAX_BYTES + 1 })).toBe(true);
    expect(needsTap({ fetch: "tap", bytes: 1 })).toBe(true);
  });
});

/** The facts of a connection, with each field absent or present. */
const factsArbitrary: fc.Arbitrary<ConnectionFacts> = fc.record(
  {
    online: fc.boolean(),
    type: fc.constantFrom("wifi", "ethernet", "cellular", "bluetooth", "wimax", "none", "other", "unknown", "mixed"),
    saveData: fc.boolean(),
  },
  { requiredKeys: [] },
);

const modelArbitrary = fc.record({ fetch: fc.constantFrom<FetchRule>("auto", "tap"), bytes: fc.integer({ min: 0, max: 4_000_000_000 }) });

const stateArbitrary = fc.record({ kept: fc.boolean(), tapped: fc.boolean() });

describe("the properties of the rule", () => {
  it("uses a kept file in each case", () => {
    fc.assert(
      fc.property(modelArbitrary, factsArbitrary, fc.boolean(), (model, facts, tapped) => fetchStep(model, facts, { kept: true, tapped }).step === "use"),
      params("kept"),
    );
  });

  it("gets a file only online, with no data limit, and after a tap when the file needs one", () => {
    fc.assert(
      fc.property(modelArbitrary, factsArbitrary, stateArbitrary, (model, facts, state) => {
        const step = fetchStep(model, facts, state).step;
        if (step !== "fetch") return true;
        return !state.kept && !offline(facts) && !metered(facts) && (state.tapped || !needsTap(model));
      }),
      params("fetch"),
    );
  });

  it("never gets a file on a metered network", () => {
    fc.assert(
      fc.property(modelArbitrary, factsArbitrary, stateArbitrary, (model, facts, state) => !metered(facts) || fetchStep(model, facts, state).step !== "fetch"),
      params("metered"),
    );
  });

  it("gives the same step or a nearer step after a tap", () => {
    fc.assert(
      fc.property(modelArbitrary, factsArbitrary, fc.boolean(), (model, facts, kept) => {
        const before = fetchStep(model, facts, { kept, tapped: false }).step;
        const after = fetchStep(model, facts, { kept, tapped: true }).step;
        return before === after || (before === "wait-tap" && (after === "fetch" || after === "wait-network"));
      }),
      params("tap"),
    );
  });

  it("gives a reason with each step", () => {
    fc.assert(
      fc.property(modelArbitrary, factsArbitrary, stateArbitrary, (model, facts, state) => fetchStep(model, facts, state).reason.length > 0),
      params("reason"),
    );
  });
});

describe("the procedures of the local models", () => {
  const registry = createRegistry(llmModule);
  const call = async (name: string, input: unknown): Promise<unknown> => outputValue(await invokePath(["llm", name], input, { registry }), ["llm", name]);

  it("llm.localModels gives the records", async () => {
    expect(await call("localModels", {})).toEqual({ models: LOCAL_MODELS });
  });

  it("llm.fetchStep gives the step of a model from the facts", async () => {
    expect(await call("fetchStep", { model: ANSWER_MODEL.id, online: true, type: "wifi" })).toEqual({
      model: ANSWER_MODEL.id,
      bytes: ANSWER_MODEL.bytes,
      step: "wait-tap",
      reason: "The file is 491.4 MB. It comes only after a tap.",
    });
    expect(await call("fetchStep", { model: ANSWER_MODEL.id, type: "cellular", tapped: true })).toMatchObject({ step: "wait-network" });
    expect(await call("fetchStep", { model: SEARCH_MODEL.id, saveData: false })).toMatchObject({ step: "fetch" });
    expect(await call("fetchStep", { model: SEARCH_MODEL.id, online: false, kept: true })).toMatchObject({ step: "use" });
  });

  it("llm.fetchStep refuses an unknown model", async () => {
    await expect(call("fetchStep", { model: "no-such-model" })).rejects.toThrow();
    const procedure = llmModule.procedures.find((each) => each.path.join(".") === "llm.fetchStep")!;
    const handler = procedure.handler;
    expect(handler).toBeTypeOf("function");
    await expect(Promise.resolve(handler?.({ model: "no-such-model" } as never, {} as never))).rejects.toThrow(/no local model/u);
  });
});
