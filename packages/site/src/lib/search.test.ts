import { describe, it, expect } from "vitest";
import { fuzzyScore, search } from "./search";

describe("fuzzyScore", () => {
  it("matches the characters in order, and nothing else", () => {
    expect(fuzzyScore("gst", "git.status")).not.toBeNull();
    expect(fuzzyScore("tsg", "git.status")).toBeNull();
    expect(fuzzyScore("", "anything")).toBe(0);
  });

  it("prefers a contained text, at the start of a word", () => {
    const start = fuzzyScore("status", "git.status")!;
    const inside = fuzzyScore("tatus", "git.status")!;
    const scattered = fuzzyScore("gsts", "git.status")!;
    expect(start).toBeGreaterThan(inside);
    expect(inside).toBeGreaterThan(scattered);
  });
});

describe("the ranks", () => {
  it("puts the starts of words before a text that has the query inside a word", () => {
    // `configStamp` has the letters g, s and t in a row
    const names = ["bench.stampGate.configStamp", "git.status", "gate.list.items"].map((text) => ({ text }));
    expect(search(names, "gst").map((item) => item.text)).toEqual(["git.status", "bench.stampGate.configStamp", "gate.list.items"]);
    expect(search([...names].reverse(), "gst")[0]!.text).toBe("git.status");
  });

  it("puts the query at the start of a word before the starts of words", () => {
    expect(search([{ text: "sort.time.at" }, { text: "bench.stats" }], "stat")[0]!.text).toBe("bench.stats");
    // The second place of the query starts a word, and the first one does not
    expect(fuzzyScore("log", "catalog.log")!).toBeGreaterThan(fuzzyScore("log", "list.of.games")!);
  });

  it("tries each length of the start of a word", () => {
    // The first word can take `st`, but then the second word cannot give `t`
    expect(fuzzyScore("sta", "store.tag.a")!).toBeGreaterThan(400);
    expect(fuzzyScore("sta", "st.tag")!).toBeGreaterThan(400);
    expect(fuzzyScore("git st", "git.status")!).toBeGreaterThan(400);
  });

  it("keeps the ranks apart for a long text", () => {
    const far = "x".repeat(900);
    expect(fuzzyScore("gst", `${far} git.status`)!).toBeGreaterThan(fuzzyScore("gst", "configstamp")!);
  });
});

describe("search", () => {
  const items = [{ text: "client.add" }, { text: "client.chain" }, { text: "git.status" }, { text: "docker.ps" }];

  it("gives the best match first", () => {
    expect(search(items, "chain")[0]!.text).toBe("client.chain");
    expect(search(items, "gst").map((item) => item.text)).toEqual(["git.status"]);
  });

  it("keeps the order for an empty query, up to the limit", () => {
    expect(search(items, "", 2).map((item) => item.text)).toEqual(["client.add", "client.chain"]);
  });
});
