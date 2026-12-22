import { describe, expect, it } from "vitest";
import { WriteFlight, type FlightStep } from "./write-flight.js";

type Doc = { id: string; title: string };

const set = (id: string, title: string, run: () => unknown = () => 1): FlightStep<Doc> => ({ change: { type: "set", id, value: { id, title } }, item: { id, title }, run });

describe("WriteFlight", () => {
  it("knows the event of each step one time, by its content", () => {
    const flight = new WriteFlight<Doc>([set("a", "Sync"), { change: { type: "delete", id: "b" }, run: () => 1 }]);
    expect(flight.owns("set", { id: "a", title: "App" })).toBe(false);
    expect(flight.owns("set", { title: "Sync", id: "a" })).toBe(true);
    expect(flight.owns("set", { id: "a", title: "Sync" })).toBe(false);
    expect(flight.owns("delete", { id: "a" })).toBe(false);
    expect(flight.owns("delete", { id: "b", title: "any" })).toBe(true);
    expect(flight.owns("set", 7)).toBe(false);
  });

  it("keeps a change of the app that came after the write on the same id, and no other change", () => {
    const flight = new WriteFlight<Doc>([set("a", "Sync"), set("b", "Sync")]);
    const change = (id: string) => ({ type: "set" as const, id, value: { id, title: "App" } });
    // Before the event of the step, the change of the app is the older one
    expect(flight.hold(change("a"))).toBe(false);
    flight.owns("set", { id: "a", title: "Sync" });
    expect(flight.hold(change("a"))).toBe(true);
    expect(flight.hold(change("b"))).toBe(false);
    expect(flight.held).toEqual([change("a")]);
  });

  it("gives the changes of the steps that ended well, and the first error", async () => {
    const error = new Error("the persistence is full");
    const flight = new WriteFlight<Doc>([set("a", "A", async () => 1), set("b", "B", async () => Promise.reject(error)), set("c", "C", async () => 0), set("d", "D", async () => "d")]);
    await flight.start();
    expect(flight.waits).toBe(true);
    expect(flight.changes().map((change) => (change.type === "clear" ? "" : change.id))).toEqual(["a", "d"]);
    expect(() => flight.check()).toThrow(error);
  });

  it("a step that throws stops the next steps, and start() does not throw", () => {
    const calls: string[] = [];
    const flight = new WriteFlight<Doc>([
      set("a", "A", () => {
        throw new Error("refused");
      }),
      set("b", "B", () => calls.push("b")),
    ]);
    expect(flight.start()).toBeUndefined();
    expect(calls).toEqual([]);
    expect(flight.changes()).toEqual([]);
    expect(() => flight.check()).toThrow("refused");
  });
});
