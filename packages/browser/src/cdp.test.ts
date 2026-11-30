import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { CdpConnection, CdpError, pipeLauncher, type CdpTransport } from "./cdp.js";

/** The fake browser program: Node.js starts it with the pipe of the protocol on the descriptors 3 and 4. */
const FIXTURE = fileURLToPath(new URL("../test/fixtures/fake-browser.ts", import.meta.url));

function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

describe("pipeLauncher with a fake browser program", () => {
  it("sends and gets messages, also a message in two parts and two messages in one part", async () => {
    const connection = new CdpConnection(pipeLauncher(process.execPath, [FIXTURE]));
    try {
      await expect(connection.send("Echo", { text: "héllo" })).resolves.toEqual({ text: "héllo" });
      await expect(connection.send("Split")).resolves.toEqual({ split: true });
      const events: unknown[] = [];
      connection.on("Fake.event", (params) => events.push(params));
      await expect(connection.send("Pair")).resolves.toEqual({ pair: true });
      expect(events).toEqual([{ n: 1 }]);
      await expect(connection.send("Missing")).rejects.toThrow(CdpError);
    } finally {
      const started = Date.now();
      // The program stops at the end of its pipe, so the close does not wait for the grace time
      await connection.transport.close(10_000);
      expect(Date.now() - started).toBeLessThan(5_000);
    }
  }, 30_000);

  it("gives the exit code and the end of the standard error to the pending calls", async () => {
    const connection = new CdpConnection(pipeLauncher(process.execPath, [FIXTURE]));
    try {
      const lines = Array.from({ length: 20 }, (_, index) => `line ${index + 1}`).join("\n");
      await expect(connection.send("Exit", { stderr: `${lines}\n`, code: 3 })).rejects.toThrow("The browser stopped (exit code 3): line 16\nline 17\nline 18\nline 19\nline 20");
      expect(connection.closed?.message).not.toContain("line 15");
      // A call after the end gets the same error, and the transport sends nothing
      connection.transport.send("{}");
      await expect(connection.send("Echo")).rejects.toThrow("The browser stopped (exit code 3)");
    } finally {
      await connection.transport.close(1_000);
    }
  }, 30_000);

  it("gives a clear error when the program does not start", async () => {
    const missing = process.platform === "win32" ? "C:\\no-such-folder\\no-such-browser.exe" : "/no-such-folder/no-such-browser";
    const connection = new CdpConnection(pipeLauncher(missing, []));
    await expect(connection.send("Browser.getVersion")).rejects.toThrow(/The browser did not start: .*ENOENT/);
    await connection.transport.close(100);
  });

  it("stops the process tree after the grace time when the program does not stop by itself", async () => {
    const connection = new CdpConnection(pipeLauncher(process.execPath, [FIXTURE, "--stay"]));
    const { pid } = (await connection.send("Pid")) as { pid: number };
    expect(alive(pid)).toBe(true);
    const started = Date.now();
    await connection.transport.close(300);
    expect(Date.now() - started).toBeGreaterThanOrEqual(250);
    // The kill of the tree is asynchronous on Windows (taskkill), so the test waits for the end at most 10 s. The pid can
    // be gone before Node gives the exit event, and the end comes EXIT_DRAIN_MS after it, so the test waits for both
    for (let tries = 0; tries < 100 && (alive(pid) || connection.closed === undefined); tries += 1) await new Promise((resolve) => setTimeout(resolve, 100));
    expect(alive(pid)).toBe(false);
    expect(connection.closed?.message).toMatch(/The browser stopped \(exit code/);
  }, 30_000);
});

/** A transport in memory: the test gives each message of the browser. */
function memoryTransport(): { transport: CdpTransport; sent: string[]; receive(message: string): void; end(reason: Error): void } {
  const sent: string[] = [];
  let receive: (message: string) => void = () => {};
  let end: (reason: Error) => void = () => {};
  const transport: CdpTransport = {
    send: (message) => sent.push(message),
    onMessage: (listener) => (receive = listener),
    onClose: (listener) => (end = listener),
    close: async () => {},
  };
  return { transport, sent, receive: (message) => receive(message), end: (reason) => end(reason) };
}

describe("CdpConnection", () => {
  it("reads the answers, the errors and the events, and ignores a message that it cannot read", async () => {
    const memory = memoryTransport();
    const connection = new CdpConnection(memory.transport);
    await memory.transport.close(0);
    const first = connection.send("A.one");
    const second = connection.send("A.two", { x: 1 }, "session-1");
    expect(memory.sent.map((text) => JSON.parse(text) as unknown)).toEqual([
      { id: 1, method: "A.one", params: {} },
      { id: 2, method: "A.two", params: { x: 1 }, sessionId: "session-1" },
    ]);
    const events: unknown[] = [];
    const off = connection.on("A.event", (params, sessionId) => events.push([params, sessionId]));
    memory.receive("not json");
    memory.receive(JSON.stringify({ id: 99, result: {} }));
    memory.receive(JSON.stringify({ params: {} }));
    memory.receive(JSON.stringify({ method: "A.event" }));
    memory.receive(JSON.stringify({ method: "A.event", params: { y: 2 }, sessionId: "session-1" }));
    off();
    memory.receive(JSON.stringify({ method: "A.event", params: { y: 3 } }));
    expect(events).toEqual([
      [{}, undefined],
      [{ y: 2 }, "session-1"],
    ]);
    memory.receive(JSON.stringify({ id: 1 }));
    await expect(first).resolves.toEqual({});
    memory.receive(JSON.stringify({ id: 2, error: {} }));
    const error = await second.catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(CdpError);
    expect(error).toMatchObject({ method: "A.two", code: 0, message: "A.two: unknown error (0)" });
  });

  it("rejects the calls of a target that closed, and only those calls", async () => {
    const memory = memoryTransport();
    const connection = new CdpConnection(memory.transport);
    const page = connection.send("Page.navigate", {}, "session-1");
    const other = connection.send("Page.navigate", {}, "session-2");
    const browser = connection.send("Browser.getVersion");
    memory.receive(JSON.stringify({ method: "Target.detachedFromTarget", params: { sessionId: "session-1" } }));
    await expect(page).rejects.toThrow("Page.navigate: the page closed");
    memory.receive(JSON.stringify({ id: 2, result: { ok: 2 } }));
    memory.receive(JSON.stringify({ id: 3, result: { ok: 3 } }));
    await expect(other).resolves.toEqual({ ok: 2 });
    await expect(browser).resolves.toEqual({ ok: 3 });
  });

  it("gives the end of the connection to each pending call and each close listener, one time", async () => {
    const memory = memoryTransport();
    const connection = new CdpConnection(memory.transport);
    const pending = connection.send("Browser.getVersion");
    const reasons: string[] = [];
    connection.onClosed((reason) => reasons.push(`a: ${reason.message}`));
    const remove = connection.onClosed((reason) => reasons.push(`b: ${reason.message}`));
    remove();
    memory.end(new Error("crash"));
    connection.fail(new Error("second"));
    await expect(pending).rejects.toThrow("crash");
    expect(connection.closed?.message).toBe("crash");
    // A listener after the end gets the error at once
    const late = connection.onClosed((reason) => reasons.push(`c: ${reason.message}`));
    late();
    expect(reasons).toEqual(["a: crash", "c: crash"]);
    await expect(connection.send("Browser.getVersion")).rejects.toThrow("crash");
    expect(memory.sent).toHaveLength(1);
  });
});
