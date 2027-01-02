import { fileURLToPath } from "node:url";
import { basename } from "node:path";
import { context, SpanStatusCode, trace } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { BrowserExitError, CdpConnection, CdpError, pipeLauncher, type CdpTransport } from "./cdp.js";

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

  it("keeps only the end of a large error output", async () => {
    const connection = new CdpConnection(pipeLauncher(process.execPath, [FIXTURE]));
    try {
      await expect(connection.send("Noise", { first: "the early words\n", bytes: 1_000_000 })).resolves.toEqual({ bytes: 1_000_000 });
      const error = await connection.send("Exit", { stderr: "\nthe last words", code: 4 }).catch((caught: unknown) => caught);
      expect(error).toBeInstanceOf(BrowserExitError);
      expect(error).toMatchObject({ code: "EXITED", exitCode: 4 });
      expect((error as Error).message).toMatch(/the last words$/);
      // The connection keeps only the tail of the error output, so the early words are gone
      expect((error as Error).message).not.toContain("the early words");
      expect((error as Error).message.length).toBeLessThan(10_000);
    } finally {
      await connection.transport.close(1_000);
    }
  }, 30_000);

  // Windows has no process groups: taskkill stops the tree there
  it.skipIf(process.platform === "win32")("leaves no child process after the close, and after a browser that ended by itself", async () => {
    const gone = async (pid: number): Promise<boolean> => {
      for (let tries = 0; tries < 100 && alive(pid); tries += 1) await new Promise((resolve) => setTimeout(resolve, 50));
      const left = alive(pid);
      if (left) process.kill(pid, "SIGKILL");
      return !left;
    };
    const stays = new CdpConnection(pipeLauncher(process.execPath, [FIXTURE, "--stay"]));
    const first = ((await stays.send("Child")) as { pid: number }).pid;
    expect(alive(first)).toBe(true);
    await stays.transport.close(100);
    expect(await gone(first)).toBe(true);
    const crashes = new CdpConnection(pipeLauncher(process.execPath, [FIXTURE]));
    const second = ((await crashes.send("Child")) as { pid: number }).pid;
    await expect(crashes.send("Exit", { code: 1 })).rejects.toThrow("exit code 1");
    expect(await gone(second)).toBe(true);
    await crashes.transport.close(100);
  }, 30_000);

  it("gives a clear error when the program does not start", async () => {
    const missing = process.platform === "win32" ? "C:\\no-such-folder\\no-such-browser.exe" : "/no-such-folder/no-such-browser";
    const connection = new CdpConnection(pipeLauncher(missing, []));
    await expect(connection.send("Browser.getVersion")).rejects.toThrow(/The browser did not start: .*ENOENT/);
    await connection.transport.close(100);
  });

  // Windows has no SIGTERM, so a program cannot ignore the first end there
  it.skipIf(process.platform === "win32")("ends a browser that ignores SIGTERM before the close settles", async () => {
    const connection = new CdpConnection(pipeLauncher(process.execPath, [FIXTURE, "--deaf"]));
    const { pid } = (await connection.send("Pid")) as { pid: number };
    await connection.transport.close(100);
    const left = alive(pid);
    if (left) process.kill(pid, "SIGKILL");
    expect(left).toBe(false);
  }, 30_000);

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

describe("the command span of a browser", () => {
  const capture = captureTelemetry();
  let unregister: () => void = () => undefined;
  beforeAll(() => {
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
    unregister = capture.register();
  });
  afterEach(() => capture.reset());
  afterAll(async () => {
    unregister();
    await capture.shutdown();
    context.disable();
  });

  it("is one child of the active span, with the name, the process id and the exit code, and no argument", async () => {
    const parent = trace.getTracer("test").startSpan("render");
    const connection = context.with(trace.setSpan(context.active(), parent), () => new CdpConnection(pipeLauncher(process.execPath, [FIXTURE, "--token=secret-value"])));
    const { pid } = (await connection.send("Pid")) as { pid: number };
    const { traceparent } = (await connection.send("Trace")) as { traceparent: string };
    await connection.transport.close(10_000);
    parent.end();
    const [span, ...others] = (await capture.spans()).filter((each) => each.instrumentationScope.name === "@procedures/shell");
    expect(others).toEqual([]);
    expect(span!.name).toBe(basename(process.execPath));
    expect(span!.parentSpanContext?.spanId).toBe(parent.spanContext().spanId);
    expect(span!.attributes).toMatchObject({ "process.pid": pid, "process.exit.code": 0 });
    expect(JSON.stringify(span!.attributes)).not.toContain("secret-value");
    expect(traceparent).toBe(`00-${span!.spanContext().traceId}-${span!.spanContext().spanId}-01`);
  }, 30_000);

  it("has the status of an error for a program that does not start and for a program that the transport stopped", async () => {
    const missing = new CdpConnection(pipeLauncher("/no-such-folder/no-such-browser", []));
    await expect(missing.send("Browser.getVersion")).rejects.toThrow(/ENOENT/);
    await missing.transport.close(100);
    const stays = new CdpConnection(pipeLauncher(process.execPath, [FIXTURE, "--stay"]));
    await stays.send("Pid");
    await stays.transport.close(200);
    for (let tries = 0; tries < 100 && stays.closed === undefined; tries += 1) await new Promise((resolve) => setTimeout(resolve, 100));
    const spans = await capture.spans();
    expect(spans.map((span) => [span.status.code, span.attributes["error.type"]])).toEqual([
      [SpanStatusCode.ERROR, "ENOENT"],
      [SpanStatusCode.ERROR, "aborted"],
    ]);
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

  it("gives an event to each listener when one throws, then ends the connection with the error of that listener as the cause", async () => {
    const memory = memoryTransport();
    const connection = new CdpConnection(memory.transport);
    const pending = connection.send("Browser.getVersion");
    const fault = new Error("a broken listener");
    const seen: string[] = [];
    connection.on("A.event", () => {
      throw fault;
    });
    connection.on("A.event", () => seen.push("second"));
    connection.onClosed(() => {
      throw new Error("a broken end listener");
    });
    connection.onClosed((reason) => seen.push(reason.message));
    expect(() => memory.receive(JSON.stringify({ method: "A.event" }))).not.toThrow();
    expect(seen).toEqual(["second", "A listener of A.event failed: a broken listener"]);
    const error = await pending.catch((caught: unknown) => caught);
    expect(error).toMatchObject({ code: "CLOSED", cause: fault });
    expect(connection.closed).toBe(error);
  });

  it("keeps no call that the transport did not send", async () => {
    const memory = memoryTransport();
    const connection = new CdpConnection({
      ...memory.transport,
      send: () => {
        throw new Error("the pipe is gone");
      },
    });
    // The list of the calls is private, so the test sees it at the one write to a map
    const write = vi.spyOn(Map.prototype, "set");
    const call = connection.send("A.one");
    const [pending] = write.mock.contexts as Map<unknown, unknown>[];
    write.mockRestore();
    await expect(call).rejects.toThrow("the pipe is gone");
    expect(pending?.size).toBe(0);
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
