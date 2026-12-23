// The tools `procedures` and `call`: the reads of the host with the rights of the person. The people and the records are made up.
import type { Principal } from "@procedures/client";
import { ROOT_CONTEXT } from "@opentelemetry/api";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { KIM, OWNER, PAT, SampleRefusal } from "../test/sample-app.js";
import { all, eventOf, results, sampleHost, toolAnswer, type SampleEvent } from "../test/sample-host.js";
import type { CopilotMemory } from "./broker.js";
import { isRuleError, PROOFS_MAX, recordKeys } from "./procedure-tools.js";
import { CopilotRefusal } from "./errors.js";

/** The sample host with one note for each person, and a function that calls a read as a person through the model. */
function fixture() {
  const host = sampleHost({ answer: toolAnswer, scopeMs: 0 });
  const { shop } = host;
  const note = shop.addNote({ title: "The PATNOTE", readers: ["pat"] });
  const secret = shop.addNote({ title: "The SECRETNOTE" });
  const ask = async (who: Principal, text: string): Promise<SampleEvent[]> => all(await host.say({ text }, who));
  const read = async (who: Principal, path: string, input: unknown = {}): Promise<Record<string, unknown>> => results(await ask(who, `call ${JSON.stringify({ path, input })}`))[0]!;
  const startOf = async (who: Principal, text: string): Promise<string> => eventOf(await ask(who, text), "start").start;
  return { ...host, note, secret, ask, read, startOf };
}

const newMemory = (): CopilotMemory => ({ seen: new Set(), places: new Map(), proofs: new Map(), full: false, turns: [], files: [] });

describe("the reads of the host with the rights of the person", () => {
  it("runs a read as the person, and refuses each other call with the words of no procedure", async () => {
    const { read, ask, note, secret } = fixture();
    expect(await read(PAT, "notes.list")).toEqual({ notes: [{ id: note, title: "The PATNOTE", area: "wood" }] });
    expect(JSON.stringify(await read(OWNER, "notes.list"))).toContain(secret);
    const problem = async (path: string): Promise<string> => JSON.stringify(await read(PAT, path)).replaceAll(path, "<path>");
    const none = await problem("no.such");
    expect(none).toContain("problem");
    // A write on the list, a write outside it, the copilot itself, and a read that the host refuses to the person give the same words.
    for (const path of ["notes.add", "plans.rename", "copilot.say", "costs.read"]) expect([path, await problem(path)]).toEqual([path, none]);
    expect(await read(OWNER, "costs.read")).toEqual({ total: "COSTWORD" });
    // The list has only the procedures that read.
    const listed = JSON.stringify(results(await ask(OWNER, "procedures {}")));
    expect(listed).toContain("notes.list");
    expect(listed).not.toMatch(/notes\.add|plans\.rename|copilot\./);
  });

  it("gives the schema of the input of a read, and the refusal words for the schema of another path", async () => {
    const { ask } = fixture();
    const [known, unknown] = results(await ask(PAT, 'procedures {"path":"notes.read"}\nprocedures {"path":"notes.add"}'));
    expect(known).toMatchObject({ path: "notes.read", description: "One note", input: { type: "object", properties: { id: { type: "string" } } } });
    expect(unknown).toEqual({ problem: expect.stringContaining('there is no read "notes.add"') });
  });

  it("gives the model the words of a rule, no words of a fault, and the problem of a wrong input", async () => {
    const { ask, read, secret } = fixture();
    expect(await read(PAT, "notes.read", { id: secret })).toEqual({ problem: `there is no note ${secret}` });
    expect(await read(PAT, "clock.break")).toEqual({ problem: "the call failed. Continue with no answer of it" });
    expect(await read(PAT, "notes.read", {})).toHaveProperty("problem");
    expect(results(await ask(PAT, 'call {"path":""}'))[0]).toHaveProperty("problem");
  });

  it("starts a new session when a call of the session no longer gives its records to the person", async () => {
    const { read, sessions, shop, note, startOf } = fixture();
    await read(PAT, "notes.list");
    expect(await startOf(PAT, "Next")).toBe("warm");
    shop.notes.get(note)!.readers = [];
    expect(await startOf(PAT, "Next")).toBe("cold");
    expect(sessions[1]!.asked.join()).not.toContain("PATNOTE");
  });

  it("keeps the session when a record left the host for all the readers", async () => {
    const { read, sessions, shop, note, startOf } = fixture();
    await read(PAT, "notes.list");
    shop.notes.delete(note);
    expect(await startOf(PAT, "Next")).toBe("warm");
    // A read of one record with no filter by the view cannot tell this, so its proof no longer holds.
    const other = shop.addNote({ title: "Another note", readers: ["pat"] });
    await read(PAT, "notes.read", { id: other });
    shop.notes.delete(other);
    // The new session has the turns that still have a proof, and no word of the lost read.
    expect(await startOf(PAT, "Next")).toBe("resumed");
    expect(sessions.at(-1)!.asked.join()).toContain("PATNOTE");
    expect(sessions.at(-1)!.asked.join()).not.toContain("Another note");
  });

  it("calls the read of a tool that the person connected, and refuses it after the grant ends", async () => {
    const { ask, read, shop, startOf } = fixture();
    shop.granted.add("pat");
    // The tool runs in the view of the person.
    expect(await read(PAT, "parts.search", { q: "oak" })).toEqual({ id: "part-1", name: "PARTWORD oak of pat" });
    expect(JSON.stringify(results(await ask(PAT, "procedures {}")))).toContain("parts.search");
    expect(JSON.stringify(await read(PAT, "parts.order"))).not.toContain("PARTWORD");
    expect(JSON.stringify(await read(KIM, "parts.search"))).not.toContain("PARTWORD");
    expect(await startOf(PAT, "Next")).toBe("warm");
    shop.granted.clear();
    expect(await startOf(PAT, "Next")).toBe("cold");
    expect(JSON.stringify(await read(PAT, "parts.search"))).not.toContain("PARTWORD");
  });

  it("checks no record of a person who reads each record", async () => {
    const { read, shop, note, startOf } = fixture();
    await read(OWNER, "notes.read", { id: note });
    shop.notes.delete(note);
    expect(await startOf(OWNER, "Next")).toBe("warm");
  });

  it("gives no more questions to a memory with too many different calls", async () => {
    const { reads, shop } = fixture();
    const memory = newMemory();
    const reader = { principal: PAT, active: ROOT_CONTEXT };
    for (let index = 0; index < PROOFS_MAX; index++) await reads.call("notes.read", { id: shop.addNote({ title: `Note ${index}`, readers: ["pat"] }) }, reader, memory);
    expect([memory.proofs.size, memory.full, await reads.permits(memory, reader)]).toEqual([PROOFS_MAX, false, true]);
    await reads.call("notes.read", { id: shop.addNote({ title: "One more", readers: ["pat"] }) }, reader, memory);
    expect([memory.proofs.size, memory.full, await reads.permits(memory, reader)]).toEqual([PROOFS_MAX, true, false]);
  });

  it("holds the records of the two answers when the same call runs again", async () => {
    const { reads, shop, note } = fixture();
    const memory = newMemory();
    const reader = { principal: PAT, active: ROOT_CONTEXT };
    await reads.call("notes.list", {}, reader, memory);
    shop.notes.get(note)!.readers = [];
    // The second answer has no note. The model still has the first one, so the memory is not for this reader now.
    await reads.call("notes.list", {}, reader, memory);
    expect(memory.proofs.size).toBe(1);
    expect(await reads.permits(memory, reader)).toBe(false);
  });

  it("runs a read of a host tool only with the surface of that call", async () => {
    const { reads, note } = fixture();
    const reader = { principal: PAT, active: ROOT_CONTEXT };
    expect(await reads.call("notes.read", { id: note }, reader, newMemory(), { surface: ["notes.read"] })).toMatchObject({ outcome: "ok", value: { title: "The PATNOTE" } });
    expect(await reads.call("notes.read", { id: note }, reader, newMemory(), { surface: [] })).toMatchObject({ outcome: "refused" });
    const memory = newMemory();
    await reads.call("notes.read", { id: note }, reader, memory, { keysOf: () => new Set(["id:changed"]) });
    expect(await reads.permits(memory, reader)).toBe(false);
  });

  it("runs the procedure of a Keep as the person, and refuses a path that the host does not have", async () => {
    const { reads, shop } = fixture();
    const made = (await reads.runAs("notes.add", { title: "New", text: "x" }, KIM)) as { id: string };
    expect(shop.notes.get(made.id)).toMatchObject({ by: "kim" });
    await expect(reads.runAs("no.such", {}, KIM)).rejects.toMatchObject({ code: "UNPROCESSABLE_ENTITY" });
  });
});

describe("the names of the records of an answer", () => {
  it("has each name at each depth, and each first field with a value", () => {
    expect([...recordKeys({ id: "a", list: [{ ref: "b", deep: { folder: "c" } }], none: null, title: "x" })].sort()).toEqual(["folder:c", "id:a", "ref:b", "top:id", "top:list", "top:title"]);
    expect([...recordKeys("text")]).toEqual([]);
  });

  it("does not lose a name when the answer gets more records", () => {
    const record = fc.record({ id: fc.string(), title: fc.string() });
    fc.assert(fc.property(fc.array(record), fc.array(record), (one, two) => {
      const all = recordKeys({ rows: [...one, ...two] });
      for (const key of recordKeys({ rows: one })) expect(all.has(key)).toBe(true);
    }));
  });
});

describe("the answer of a rule", () => {
  it("is a refusal of the copilot, of the host, or an error with the code of a rule, and not a fault", () => {
    expect(isRuleError(new CopilotRefusal("no"))).toBe(true);
    expect(isRuleError(Object.assign(new Error("no"), { code: "FORBIDDEN" }))).toBe(true);
    expect(isRuleError(new Error("a fault"))).toBe(false);
    expect(isRuleError(new SampleRefusal("no"))).toBe(false);
    expect(isRuleError(new SampleRefusal("no"), (error) => error instanceof SampleRefusal)).toBe(true);
  });
});
