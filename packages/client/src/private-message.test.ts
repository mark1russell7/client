/** An error whose message holds data of the caller: the caller gets the message, and the telemetry gets the code. */

import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { hasPrivateMessage, PRIVATE_MESSAGE_METADATA_KEY, privateMessageMetadata, telemetryErrorOf, withPrivateMessage } from "./private-message.js";

/** A text of the caller that no telemetry can hold */
const SECRET = "zq-private";

/** All that the telemetry reads from an error */
const telemetryText = (error: unknown): string => {
  const { name, message, stack, code } = error as Error & { code?: unknown };
  return JSON.stringify({ name, message, stack, code });
};

describe("withPrivateMessage", () => {
  it("gives the same error with the same message, and adds no field that a log or a comparison sees", () => {
    const error = Object.assign(new Error(SECRET), { code: "ENOENT" });
    expect(withPrivateMessage(error)).toBe(error);
    expect(withPrivateMessage(error)).toBe(error);
    expect(error.message).toBe(SECRET);
    expect(Object.keys(error)).toEqual(["code"]);
    expect(hasPrivateMessage(error)).toBe(true);
    expect(privateMessageMetadata(error)).toEqual({ [PRIVATE_MESSAGE_METADATA_KEY]: true });
  });

  it.each([
    ["a text", SECRET, undefined],
    ["a frozen error", Object.freeze(Object.assign(new RangeError(SECRET), { code: "ENOENT" })), "ENOENT"],
    ["nothing", undefined, undefined],
  ])("gives a new marked error for %s, which cannot have the mark", (_name, thrown, code) => {
    const marked = withPrivateMessage(thrown) as Error & { code?: unknown };
    expect(marked).toBeInstanceOf(Error);
    expect(marked).not.toBe(thrown);
    expect(hasPrivateMessage(marked)).toBe(true);
    expect(marked.code).toBe(code);
    if (thrown instanceof RangeError) expect(marked).toBeInstanceOf(RangeError);
    if (thrown !== undefined) expect(marked.message).toBe(SECRET);
  });
});

describe("hasPrivateMessage", () => {
  it("is false for each error with no mark, and for a value that is no error", () => {
    for (const value of [new Error(SECRET), { metadata: {} }, { metadata: null }, { metadata: { [PRIVATE_MESSAGE_METADATA_KEY]: "true" } }, null, undefined, 7, "text"]) {
      expect(hasPrivateMessage(value)).toBe(false);
      expect(privateMessageMetadata(value)).toEqual({});
      expect(telemetryErrorOf(value)).toBe(value);
    }
  });

  it("is true for an error that has a marked error as its cause, and ends with a cycle of causes", () => {
    const cause = withPrivateMessage(new Error(SECRET));
    expect(hasPrivateMessage(new Error(`The copy failed: ${SECRET}`, { cause: new Error("step", { cause }) }))).toBe(true);
    const cycle = new Error("a") as Error & { cause?: unknown };
    cycle.cause = cycle;
    expect(hasPrivateMessage(cycle)).toBe(false);
  });
});

describe("telemetryErrorOf", () => {
  it("keeps the name, the code and the calls of the stack, and drops the message", () => {
    const shown = telemetryErrorOf(withPrivateMessage(Object.assign(new TypeError(SECRET), { code: "ENOENT" }))) as Error & { code?: unknown };
    expect(shown).toMatchObject({ name: "TypeError", message: "ENOENT", code: "ENOENT" });
    expect(shown.stack).toMatch(/^TypeError: ENOENT\n {4}at .*private-message\.test\.ts/);
    expect(telemetryText(shown)).not.toContain(SECRET);
  });

  it("gives the name when there is no code, and _OTHER for a value of a remote call that is no error", () => {
    expect(telemetryErrorOf(withPrivateMessage(new RangeError(SECRET)))).toMatchObject({ name: "RangeError", message: "RangeError" });
    expect(telemetryErrorOf({ message: SECRET, metadata: { [PRIVATE_MESSAGE_METADATA_KEY]: true } })).toMatchObject({ name: "Error", message: "_OTHER" });
  });

  it("holds no part of a message, also when the message changed after the stack or looks like a stack", () => {
    fc.assert(
      fc.property(fc.array(fc.constantFrom("x", "\n", "    at ", "\n    at f (", ")", "Error: ", " "), { maxLength: 8 }), fc.boolean(), (parts, changes) => {
        const error = Object.assign(new Error(`${parts.join("")}${SECRET}${parts.join("")}`), { code: "ENOENT" });
        if (changes) error.message = error.message.slice(0, parts.join("").length);
        expect(telemetryText(telemetryErrorOf(withPrivateMessage(error)))).not.toContain(SECRET);
      }),
    );
  });
});
