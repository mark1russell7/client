import { describe, expect, it } from "vitest";
import { fakeClock } from "@mark1russell7/algebra/clock";
import { CALL_LIMIT_MAX_MS, CALL_LIMIT_MS, CALL_LIMIT_OTHER_MS, limitCalls, MediaCallTimeout, type CallLimitOptions } from "./call-limit.js";
import { isRetryableUploadError, type MediaUploadSignal } from "./upload.js";

const CHUNK = ["media", "chunk"];
const STATUS = ["media", "status"];
const LARGE = { base64: "a".repeat(1000) };
const SMALL = { base64: "a".repeat(10) };

/** This function makes a limit on a test clock. A call gets its answer after `answerMs`, or no answer when it is `undefined`. */
function limits(options: CallLimitOptions = {}) {
  const clock = fakeClock();
  let answerMs: number | undefined;
  let signal: MediaUploadSignal | undefined;
  const call = limitCalls((_path, _input, given) => {
    signal = given;
    return new Promise((done) => void (answerMs !== undefined && clock.after(answerMs, () => done("answer"))));
  }, { ...options, clock });
  /** This function makes calls at one time that get no answer, and gives the time and the error of each one. */
  const lose = async (path: readonly string[], count = 1, input: unknown = LARGE): Promise<{ readonly ms: number; readonly error: unknown; readonly signal: MediaUploadSignal }[]> => {
    answerMs = undefined;
    const start = clock.now();
    const calls = Array.from({ length: count }, async () => {
      const answer = call(path, input);
      const own = signal!;
      const error: unknown = await answer.then(() => undefined, (reason: unknown) => reason);
      return { ms: clock.now() - start, error, signal: own };
    });
    await clock.advance(60 * 60_000);
    return Promise.all(calls);
  };
  const lostMs = async (path: readonly string[], count = 1): Promise<number> => (await lose(path, count))[0]!.ms;
  const answerIn = async (ms: number, path: readonly string[], input: unknown): Promise<void> => {
    answerMs = ms;
    const answer = call(path, input);
    await clock.advance(ms);
    expect(await answer).toBe("answer");
  };
  return { clock, lose, lostMs, answerIn };
}

describe("limitCalls", () => {
  it("ends a call with no answer with an error that gets a new try, and doubles the next limit up to the longest one", async () => {
    const { lose, lostMs } = limits();
    const [first] = await lose(CHUNK);
    expect(first!.ms).toBe(CALL_LIMIT_MS);
    expect(first!.error).toBeInstanceOf(MediaCallTimeout);
    expect(first!.error).toMatchObject({ code: "unavailable", retryable: true, network: true, limitMs: CALL_LIMIT_MS });
    expect(isRetryableUploadError(first!.error)).toBe(true);
    expect(first!.signal.aborted).toBe(true);
    expect(first!.signal.reason).toBe(first!.error);
    expect([await lostMs(CHUNK), await lostMs(CHUNK), await lostMs(CHUNK)]).toEqual([2 * CALL_LIMIT_MS, CALL_LIMIT_MAX_MS, CALL_LIMIT_MAX_MS]);
  });

  it("gives a status the first limit, and a lost status doubles the next one", async () => {
    const { lostMs } = limits();
    expect([await lostMs(STATUS), await lostMs(CHUNK), await lostMs(STATUS), await lostMs(STATUS)]).toEqual([CALL_LIMIT_MS, 2 * CALL_LIMIT_MS, CALL_LIMIT_MAX_MS, CALL_LIMIT_MAX_MS]);
  });

  it("three open chunks double the limit one time, and have three times the longest limit, because they share the network", async () => {
    const { lostMs } = limits();
    const waits: number[] = [];
    for (let round = 0; round < 6; round += 1) waits.push(await lostMs(CHUNK, 3));
    expect(waits).toEqual([1, 2, 4, 8, 12, 12].map((times) => times * CALL_LIMIT_MS));
  });

  it.each([
    ["a quick chunk of the same size", CHUNK, LARGE, 1000, CALL_LIMIT_MS],
    ["a quick chunk that is smaller than the lost one", CHUNK, SMALL, 1000, CALL_LIMIT_MAX_MS],
    ["a quick status", STATUS, {}, 1000, CALL_LIMIT_MAX_MS],
    ["a slow chunk", CHUNK, LARGE, CALL_LIMIT_MS + 1000, CALL_LIMIT_MAX_MS],
  ])("after two lost chunks, %s gives the right next limit", async (_name, path, input, ms, next) => {
    const { lostMs, answerIn } = limits();
    await lostMs(CHUNK);
    await lostMs(CHUNK);
    await answerIn(ms, path, input);
    expect(await lostMs(CHUNK)).toBe(next);
  });

  it("a quick status does not put the first limit back after a lost status", async () => {
    const { lostMs, answerIn } = limits();
    await lostMs(STATUS);
    await answerIn(1000, STATUS, {});
    expect(await lostMs(CHUNK)).toBe(2 * CALL_LIMIT_MS);
  });

  it("forgets the size of a lost chunk after the first limit is back", async () => {
    const { lose, lostMs, answerIn } = limits();
    await lostMs(CHUNK);
    await answerIn(1000, CHUNK, LARGE);
    await lose(CHUNK, 1, SMALL);
    await answerIn(1000, CHUNK, SMALL);
    expect(await lostMs(CHUNK)).toBe(CALL_LIMIT_MS);
  });

  it("gives each other call more time, and such a call does not change the limit of a chunk", async () => {
    const { lostMs } = limits();
    for (const path of [["media", "put"], ["files", "finish"], ["library", "media", "chunk"]]) expect(await lostMs(path)).toBe(CALL_LIMIT_OTHER_MS);
    expect(await lostMs(CHUNK)).toBe(CALL_LIMIT_MS);
  });

  it("gives the path and the input to the function of the host, and gives its answer or its error as it is", async () => {
    const clock = fakeClock();
    const refusal = new Error("no");
    const call = limitCalls(async (path, input) => {
      if (path === STATUS) throw refusal;
      return [path, input];
    }, { clock });
    expect(await call(CHUNK, LARGE)).toEqual([CHUNK, LARGE]);
    await expect(call(STATUS, undefined)).rejects.toBe(refusal);
    expect(clock.pending).toBe(0);
  });

  it("ends the call and its request at the signal of the upload", async () => {
    const clock = fakeClock();
    const reasons: unknown[] = [];
    const call = limitCalls((_path, _input, signal: AbortSignal) => {
      if (signal.aborted) reasons.push(signal.reason);
      signal.addEventListener("abort", () => reasons.push(signal.reason));
      return new Promise(() => undefined);
    }, { clock });
    const controller = new AbortController();
    const stop = new Error("stop");
    const open = call(CHUNK, LARGE, controller.signal);
    controller.abort(stop);
    await expect(open).rejects.toBe(stop);
    await expect(call(CHUNK, LARGE, controller.signal)).rejects.toBe(stop);
    expect(reasons).toEqual([stop, stop]);
    expect(clock.pending).toBe(0);
  });

  it("takes other limits, and refuses a limit that is not above 0", async () => {
    const { lostMs } = limits({ firstMs: 10, maxMs: 15, otherMs: 5 });
    expect([await lostMs(CHUNK), await lostMs(CHUNK), await lostMs(["media", "put"])]).toEqual([10, 15, 15]);
    for (const bad of [0, -1, Number.NaN, Infinity]) expect(() => limitCalls(() => Promise.resolve(), { firstMs: bad })).toThrow(RangeError);
  });
});
