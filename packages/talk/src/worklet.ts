/**
 * The entry `/worklet`: the processor of the microphone for an `AudioWorklet`. Bundle it into one file, and give the address
 * of the file to `startVoiceTalk()`. It sends 100 ms of samples in each message.
 */

/** The samples in one message: 100 ms at 16 kHz. */
const SAMPLES = 1_600;

interface Port {
  postMessage(data: Float32Array, transfer: readonly ArrayBufferLike[]): void;
}

/** The names of the scope of an `AudioWorklet`. The package has no browser type. */
interface WorkletScope {
  readonly AudioWorkletProcessor: new () => { readonly port: Port };
  registerProcessor(name: string, processor: unknown): void;
}

const scope = globalThis as unknown as WorkletScope;

scope.registerProcessor(
  // The name of `MICROPHONE_PROCESSOR` in `browser.ts`. This file has no import, so its bundle stays small
  "procedures-talk-microphone",
  class extends scope.AudioWorkletProcessor {
    private samples = new Float32Array(SAMPLES);
    private filled = 0;

    process(inputs: readonly (readonly Float32Array[])[]): boolean {
      const channel = inputs[0]?.[0];
      if (channel === undefined) return true;
      for (const sample of channel) {
        this.samples[this.filled++] = sample;
        if (this.filled < SAMPLES) continue;
        this.port.postMessage(this.samples, [this.samples.buffer]);
        this.samples = new Float32Array(SAMPLES);
        this.filled = 0;
      }
      return true;
    }
  },
);
