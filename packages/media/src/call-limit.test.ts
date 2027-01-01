import { describe, expect, it } from "vitest";
import { fakeClock } from "@mark1russell7/algebra/clock";
import { CALL_LIMIT_MAX_MS, CALL_LIMIT_MS, CALL_LIMIT_OTHER_MS, createCallLimit, MediaCallTimeout, type CallLimitOptions } from "./call-limit.js";
import { isRetryableUploadError, type MediaUploadSignal } from "./upload.js";

const CHUNK = ["media", "chunk"];
const STATUS = ["media", "status"];

/** This function makes a limit on a test clock, with a call that gets no answer. */
function limits(options: CallLimitOptions = {}) {
  const clock = fakeClock();
  const limited = createCallLimit({ ...options, clock });
  const quiet = async (path: readonly string[], count = 1): Promise<{ readonly ms: number; readonly error: unknown; readonly signal: MediaUploadSignal }[]> => {
    const start = clock.now();
    const calls = Array.from({ length: count }, async () => {
      let signal: MediaUploadSignal | undefined;
      try {
        await limited(path, (given) => ((signal = given), new Promise(() => undefined)));
      } catch (error) {
        return { ms: clock.now() - start, error, signal: signal! };
      }
      throw new Error("The call got an answer");
    });
    await clock.advance(10 * 60_000);
    return Promise.all(calls);
  };
  const quietMs = async (path: readonly string[]): Promise<number> => (await quiet(path))[0]!.ms;
  return { clock, limited, quiet, quietMs };
}

describe("createCallLimit", () => {
  it("ends a call with no answer with an error that gets a new try, and doubles the next limit up to the longest one", async () => {
    const { quiet, quietMs } = limits();
    const [first] = await quiet(CHUNK);
    expect(first!.ms).toBe(CALL_LIMIT_MS);
    expect(first!.error).toBeInstanceOf(MediaCallTimeout);
    expect(first!.error).toMatchObject({ code: "unavailable", retryable: true, network: true, limitMs: CALL_LIMIT_MS });
    expect(isRetryableUploadError(first!.error)).toBe(true);
    expect(first!.signal.aborted).toBe(true);
    expect(first!.signal.reason).toBe(first!.error);
    expect([await quietMs(CHUNK), await quietMs(CHUNK), await quietMs(CHUNK)]).toEqual([2 * CALL_LIMIT_MS, CALL_LIMIT_MAX_MS, CALL_LIMIT_MAX_MS]);
  });

  it("doubles the limit one time for three calls that lose the same network", async () => {
    const { quiet, quietMs } = limits();
    await quiet(CHUNK, 3);
    expect(await quietMs(CHUNK)).toBe(2 * CALL_LIMIT_MS);
  });

  it.each([
    ["a quick chunk", CHUNK, 1000, CALL_LIMIT_MS],
    ["a quick status", STATUS, 1000, CALL_LIMIT_MAX_MS],
    ["a slow chunk", CHUNK, CALL_LIMIT_MS + 1000, CALL_LIMIT_MAX_MS],
  ])("after two lost chunks, %s gives the right next limit", async (_name, path, ms, next) => {
    const { clock, limited, quiet, quietMs } = limits();
    await quiet(CHUNK);
    await quiet(CHUNK);
    const answer = limited(path, () => new Promise<void>((done) => void clock.after(ms, done)));
    await clock.advance(ms);
    await answer;
    expect(await quietMs(CHUNK)).toBe(next);
  });

  it("gives each other call more time, and such a call does not change the limit of a chunk", async () => {
    const { quietMs } = limits();
    for (const path of [["media", "put"], ["files", "finish"], ["library", "media", "chunk"]]) expect(await quietMs(path)).toBe(CALL_LIMIT_OTHER_MS);
    expect(await quietMs(CHUNK)).toBe(CALL_LIMIT_MS);
  });

  it("gives the answer or the error of a call as it is", async () => {
    const { clock, limited } = limits();
    expect(await limited(CHUNK, async () => 7)).toBe(7);
    const refusal = new Error("no");
    await expect(limited(CHUNK, () => Promise.reject(refusal))).rejects.toBe(refusal);
    expect(clock.pending).toBe(0);
  });

  it("takes other limits, and refuses a limit that is not above 0", async () => {
    const { quietMs } = limits({ firstMs: 10, maxMs: 15, otherMs: 5 });
    expect([await quietMs(CHUNK), await quietMs(CHUNK), await quietMs(["media", "put"])]).toEqual([10, 15, 15]);
    for (const bad of [0, -1, Number.NaN, Infinity]) expect(() => createCallLimit({ firstMs: bad })).toThrow(RangeError);
  });
});
