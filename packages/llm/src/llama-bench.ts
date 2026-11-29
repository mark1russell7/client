/**
 * The parser of the output of `llama-bench -o json` of llama.cpp: one record for each test, with the speed in tokens per second.
 * A test of the prompt has `n_gen` 0. A test of the answer (the decode) has `n_prompt` 0.
 * The parser starts no process. A caller starts `llama-bench` with argv, for example with `@procedures/shell`.
 */

import { LlmError } from "./errors.js";

/** One test of `llama-bench`. */
export interface LlamaBenchTest {
  /** The commit of the build of llama.cpp (`build_commit`). */
  readonly build: string;
  readonly buildNumber: number;
  /** The model of the CPU (`cpu_info`). */
  readonly cpu: string;
  /** The backends of the build, for example `CPU` (`backends`). */
  readonly backends: string;
  /** The type of the model, for example `qwen2 1B Q4_K - Medium` (`model_type`). */
  readonly model: string;
  /** The size of the weights in bytes (`model_size`). */
  readonly modelBytes: number;
  /** The count of the parameters (`model_n_params`). */
  readonly params: number;
  readonly threads: number;
  /** The tokens of the prompt of the test (`n_prompt`). */
  readonly promptTokens: number;
  /** The tokens of the answer of the test (`n_gen`). */
  readonly genTokens: number;
  /** The tokens in the context before the test (`n_depth`). It is 0 when the build does not give it. */
  readonly depth: number;
  /** The time of the test, as the tool writes it (`test_time`). */
  readonly time: string;
  /** The mean speed in tokens per second (`avg_ts`). */
  readonly tokensPerSecond: number;
  /** The standard deviation of the speed (`stddev_ts`). */
  readonly stddev: number;
  /** The speed of each repeat, in tokens per second (`samples_ts`). */
  readonly samples: readonly number[];
}

function bad(index: number, message: string): LlmError {
  return new LlmError("BAD_RESPONSE", `llm: test ${index} of the llama-bench output ${message}`);
}

function text(record: Record<string, unknown>, field: string, index: number): string {
  const value = record[field];
  if (typeof value !== "string") throw bad(index, `has no text ${field}`);
  return value;
}

function count(record: Record<string, unknown>, field: string, index: number, fallback?: number): number {
  const value = record[field] ?? fallback;
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) throw bad(index, `has no count ${field}`);
  return value;
}

function speed(value: unknown, field: string, index: number): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) throw bad(index, `has no speed ${field}`);
  return value;
}

/**
 * This function reads the output of `llama-bench -o json`: a JSON array with one object for each test.
 * It throws `BAD_RESPONSE` for a text that is not that array, or for a test with a missing or bad field.
 */
export function parseLlamaBench(output: string): LlamaBenchTest[] {
  let data: unknown;
  try {
    data = JSON.parse(output);
  } catch {
    throw new LlmError("BAD_RESPONSE", "llm: the llama-bench output is not JSON. Start llama-bench with -o json.");
  }
  if (!Array.isArray(data)) throw new LlmError("BAD_RESPONSE", "llm: the llama-bench output is not a JSON array");
  return data.map((item: unknown, index): LlamaBenchTest => {
    if (typeof item !== "object" || item === null || Array.isArray(item)) throw bad(index, "is not an object");
    const record = item as Record<string, unknown>;
    const samples = record["samples_ts"];
    if (!Array.isArray(samples)) throw bad(index, "has no list samples_ts");
    return {
      build: text(record, "build_commit", index),
      buildNumber: count(record, "build_number", index),
      cpu: text(record, "cpu_info", index),
      backends: text(record, "backends", index),
      model: text(record, "model_type", index),
      modelBytes: count(record, "model_size", index),
      params: count(record, "model_n_params", index),
      threads: count(record, "n_threads", index),
      promptTokens: count(record, "n_prompt", index),
      genTokens: count(record, "n_gen", index),
      depth: count(record, "n_depth", index, 0),
      time: text(record, "test_time", index),
      tokensPerSecond: speed(record["avg_ts"], "avg_ts", index),
      stddev: speed(record["stddev_ts"], "stddev_ts", index),
      samples: samples.map((value: unknown) => speed(value, "samples_ts", index)),
    };
  });
}
