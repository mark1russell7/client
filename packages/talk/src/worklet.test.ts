/** The processor of the microphone and its samples. */

import { expect, it } from "vitest";
import { MICROPHONE_PROCESSOR } from "./browser.js";
import { joinSamples, pcmBytes } from "./pcm.js";

interface Processor {
  process(inputs: readonly (readonly Float32Array[])[]): boolean;
}

it("sends 100 ms in each message, with no sample less and no sample more", async () => {
  const sent: Float32Array[] = [];
  const made = new Map<string, new () => Processor>();
  Object.assign(globalThis, {
    AudioWorkletProcessor: class {
      readonly port = { postMessage: (data: Float32Array) => sent.push(data) };
    },
    registerProcessor: (name: string, processor: new () => Processor) => made.set(name, processor),
  });
  const { registerMicrophone } = await import("./worklet.js");
  // The import alone has no effect, so a bundler can drop it
  expect(made.size).toBe(0);
  registerMicrophone();
  const processor = new (made.get(MICROPHONE_PROCESSOR)!)();
  const samples = Float32Array.from({ length: 128 * 26 }, (_, at) => at);
  for (let at = 0; at < samples.length; at += 128) expect(processor.process([[samples.slice(at, at + 128)]])).toBe(true);
  // A microphone that is off has no channel
  expect(processor.process([[]])).toBe(true);
  expect(sent.map((each) => each.length)).toEqual([1600, 1600]);
  expect(joinSamples(sent)).toEqual(samples.slice(0, 3200));
});

it("gives 16-bit samples with a limit", () => {
  const view = new DataView(pcmBytes(Float32Array.from([0, 1, -1, 2, -2, 0.5])).buffer);
  expect([0, 1, 2, 3, 4, 5].map((at) => view.getInt16(at * 2, true))).toEqual([0, 32_767, -32_767, 32_767, -32_767, 16_384]);
});
