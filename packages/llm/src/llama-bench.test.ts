import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { LlmError } from "./errors.js";
import { parseLlamaBench } from "./llama-bench.js";

// A made-up output in the layout of the JSON printer of llama-bench (llama.cpp v1.1.0).
const output = readFileSync(new URL("../test/fixtures/llama-bench.json", import.meta.url), "utf8");

describe("parseLlamaBench", () => {
  it("reads a test of the prompt and a test of the answer", () => {
    const [prompt, decode] = parseLlamaBench(output);
    expect(prompt).toMatchObject({ promptTokens: 512, genTokens: 0, tokensPerSecond: 128.5, samples: [128, 129] });
    expect(decode).toEqual({
      build: "abc1234",
      buildNumber: 7000,
      cpu: "A test CPU",
      backends: "CPU",
      model: "qwen2 1B Q4_K - Medium",
      modelBytes: 1_000_000_000,
      params: 1_500_000_000,
      threads: 4,
      promptTokens: 0,
      genTokens: 128,
      depth: 0,
      time: "2026-11-20T10:00:10Z",
      tokensPerSecond: 11.03,
      stddev: 0.09,
      samples: [11.1, 10.96],
    });
  });

  it("gives the depth 0 when an older build has no n_depth", () => {
    const tests = JSON.parse(output) as Record<string, unknown>[];
    delete tests[0]?.["n_depth"];
    expect(parseLlamaBench(JSON.stringify(tests))[0]?.depth).toBe(0);
  });

  it("throws BAD_RESPONSE for a text that is not JSON, not an array, or a test with a bad field", () => {
    const code = (text: string): string | undefined => {
      try {
        parseLlamaBench(text);
        return undefined;
      } catch (error) {
        return error instanceof LlmError ? error.code : "other";
      }
    };
    const tests = JSON.parse(output) as Record<string, unknown>[];
    expect(code("| model | size |")).toBe("BAD_RESPONSE");
    expect(code("{}")).toBe("BAD_RESPONSE");
    expect(code("[1]")).toBe("BAD_RESPONSE");
    expect(code(JSON.stringify([{ ...tests[1], avg_ts: "11" }]))).toBe("BAD_RESPONSE");
    expect(code(JSON.stringify([{ ...tests[1], n_threads: -1 }]))).toBe("BAD_RESPONSE");
    expect(code(JSON.stringify([{ ...tests[1], samples_ts: undefined }]))).toBe("BAD_RESPONSE");
    expect(code("[]")).toBeUndefined();
  });
});
