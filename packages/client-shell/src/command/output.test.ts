import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { OutputCollector } from "./output.js";
import { runCommand } from "./run.js";

/** This function gives the bytes to a collector in parts of `size` bytes. */
function collect(data: Buffer, size: number, limit: number, keep: "head" | "tail", maxTextLength?: number): OutputCollector {
  const collector = new OutputCollector(limit, keep, { maxTextLength });
  for (let at = 0; at < data.length; at += size) collector.add(data.subarray(at, at + size));
  return collector;
}

describe("OutputCollector", () => {
  it("keeps the exact first or last bytes, for each size of the parts", () => {
    fc.assert(
      fc.property(
        fc.uint8Array({ maxLength: 5000 }),
        fc.integer({ min: 1, max: 700 }),
        fc.integer({ min: 0, max: 6000 }),
        fc.constantFrom("head" as const, "tail" as const),
        (bytes, size, limit, keep) => {
          const data = Buffer.from(bytes);
          const collector = collect(data, size, limit, keep);
          const want = keep === "head" ? data.subarray(0, limit) : data.subarray(Math.max(0, data.length - limit));
          expect(collector.buffer().equals(want)).toBe(true);
          expect(collector.truncated).toBe(data.length > limit);
        },
      ),
      { seed: 20_270_101 },
    );
  });

  it("keeps the order of large and small parts", () => {
    const parts = [Buffer.from("a"), Buffer.alloc(70_000, "b"), Buffer.from("c"), Buffer.alloc(64 * 1024, "d"), Buffer.from("e")];
    const collector = new OutputCollector();
    for (const part of parts) collector.add(part);
    expect(collector.buffer().equals(Buffer.concat(parts))).toBe(true);
    expect(collector.truncated).toBe(false);
  });

  it("does not hold the memory of a part that the caller uses again", () => {
    const shared = Buffer.from("one");
    const collector = new OutputCollector();
    collector.add(shared);
    shared.write("two");
    expect(collector.text()).toBe("one");
  });

  it.each(["head", "tail"] as const)("makes few buffers from many small parts (%s)", (keep) => {
    const collector = new OutputCollector(100_000, keep);
    for (let i = 0; i < 300_000; i++) collector.add(Buffer.from("x"));
    const { chunks } = collector as unknown as { chunks: Buffer[] };
    expect(chunks.length).toBeLessThan(20);
    expect(collector.buffer().length).toBe(100_000);
  });

  it("gives no part of a UTF-8 character at a cut", () => {
    const data = Buffer.from("é€😀");
    for (let limit = 0; limit <= data.length; limit++) {
      expect("é€😀".startsWith(collect(data, 1, limit, "head").text()), `head ${limit}`).toBe(true);
      expect("é€😀".endsWith(collect(data, 1, limit, "tail").text()), `tail ${limit}`).toBe(true);
    }
  });

  it("removes no byte at the start of a tail in another encoding", () => {
    const data = Buffer.from([1, 2, 0x80, 0x81, 0x82, 3]);
    expect(collect(data, 6, 4, "tail").text("hex")).toBe("80818203");
    expect(collect(data, 6, 4, "tail").text("latin1")).toBe("\x80\x81\x82\x03");
    expect(collect(data, 6, 4, "tail").buffer()).toEqual(Buffer.from([0x80, 0x81, 0x82, 3]));
  });

  it("gives the part that fits when the text is longer than a string can be", () => {
    const head = collect(Buffer.from("abcdefgh"), 3, 100, "head", 5);
    expect([head.text(), head.truncated]).toEqual(["abcde", true]);
    const tail = collect(Buffer.from("abcdefgh"), 3, 100, "tail", 5);
    expect([tail.text(), tail.truncated]).toEqual(["defgh", true]);
    expect(collect(Buffer.from("abcd"), 3, 100, "head", 5).text("hex")).toBe("6162");
    expect(collect(Buffer.from("abcdefgh"), 3, 100, "head", 5).text("base64")).toBe("YWJj");
  });

  it("refuses a limit that is not a number or is negative", () => {
    expect(() => new OutputCollector(Number.NaN)).toThrow(RangeError);
    expect(() => new OutputCollector(-1)).toThrow("The option limit is -1. Use a number of 0 or more.");
    expect(collect(Buffer.from("abc"), 1, Number.POSITIVE_INFINITY, "tail").text()).toBe("abc");
  });
});

describe("the output limits of runCommand", () => {
  it.each([
    [{ maxOutputBytes: Number.NaN }, "The option maxOutputBytes is NaN. Use a number of 0 or more."],
    [{ maxStdoutBytes: -5 }, "The option maxStdoutBytes is -5. Use a number of 0 or more."],
  ])("%j starts nothing and gives the fault", async (options, error) => {
    const result = await runCommand(process.execPath, { args: ["-e", "console.log(1)"], ...options });
    expect(result).toMatchObject({ success: false, stdout: "", error });
  });
});
