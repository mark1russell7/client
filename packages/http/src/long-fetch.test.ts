/**
 * The `fetch` with no time limit for the answer. It gives the same answers and errors as the global
 * `fetch`, which ends a request after 300 seconds without an answer.
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { createServer, type RequestListener } from "node:http";
import { Socket, type AddressInfo } from "node:net";
import { setFlagsFromString } from "node:v8";
import { runInNewContext } from "node:vm";
import { gzipSync } from "node:zlib";
import type { Fault, FaultAction, FaultPoint } from "@mark1russell7/rigor-chaos";
import { startFaultProxy } from "@mark1russell7/rigor-proxy";
import { longFetch } from "./long-fetch.js";

// The look-up of a name has no network here: each name is unknown
vi.mock("node:dns/promises", async (original) => ({
  ...(await original<typeof import("node:dns/promises")>()),
  lookup: (name: string) => Promise.reject(Object.assign(new Error(`getaddrinfo ENOTFOUND ${name}`), { code: "ENOTFOUND" })),
}));

let cleanups: Array<() => unknown> = [];

afterEach(async () => {
  for (const cleanup of cleanups.reverse()) await cleanup();
  cleanups = [];
});

/** This function starts a server on a free port, and gives its URL. */
async function serve(listener: RequestListener): Promise<string> {
  const server = createServer(listener);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  cleanups.push(() => {
    server.closeAllConnections();
    return new Promise((resolve) => server.close(resolve));
  });
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
}

/** This function gives the error of a promise that fails. */
const errorOf = (promise: Promise<unknown>): Promise<unknown> => promise.then(() => undefined, (error: unknown) => error);

describe("the fetch with no time limit for the answer", () => {
  it("gives the status, the headers and the body that the global fetch gives", async () => {
    const url = await serve((request, response) => {
      const chunks: Buffer[] = [];
      request.on("data", (chunk: Buffer) => chunks.push(chunk));
      request.on("end", () => {
        response.writeHead(request.method === "POST" ? 422 : 200, { "x-seen": String(request.headers["x-sent"]), "set-cookie": ["a=1", "b=2"] });
        response.end(`${request.method} ${Buffer.concat(chunks).toString("utf8")}`);
      });
    });
    const read = async (send: typeof fetch, init: RequestInit): Promise<unknown> => {
      const response = await send(url, init);
      return [response.status, response.statusText, response.headers.get("x-seen"), response.headers.getSetCookie(), await response.text()];
    };
    for (const init of [{ headers: { "x-sent": "1" } }, { method: "POST", headers: { "x-sent": "2" }, body: '{"name":"é"}' }]) {
      expect(await read(longFetch, init)).toEqual(await read(fetch, init));
    }
  });

  it("waits for an answer that comes after an hour: no timer and no socket limit ends the request", async () => {
    let answer = (): void => undefined;
    const arrived = new Promise<void>((resolve) => {
      void serve((_request, response) => {
        answer = () => void response.end("late");
        resolve();
      }).then((url) => (late = longFetch(url).then((response) => response.text())));
    });
    let late: Promise<string> | undefined;
    const socketLimit = vi.spyOn(Socket.prototype, "setTimeout");
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval"] });
    try {
      await arrived;
      await vi.advanceTimersByTimeAsync(3_600_000);
      answer();
      expect(await late).toBe("late");
      expect(socketLimit.mock.calls.filter(([ms]) => ms > 0)).toEqual([]);
    } finally {
      vi.useRealTimers();
      socketLimit.mockRestore();
    }
  });

  it("gives a response with no body for the status 204", async () => {
    const url = await serve((_request, response) => response.writeHead(204).end());
    const response = await longFetch(url);
    expect([response.status, response.body]).toEqual([204, null]);
  });

  it("fails as the global fetch does when no peer listens", async () => {
    const url = await serve(() => {});
    await cleanups.pop()!();
    const [own, global] = [await errorOf(longFetch(url)), await errorOf(fetch(url))] as Array<Error & { cause: { code: string } }>;
    expect([own!.name, own!.message, own!.cause.code]).toEqual([global!.name, global!.message, global!.cause.code]);
    expect(own!.cause.code).toBe("ECONNREFUSED");
  });

  it("gives the code of a name that does not exist at the place where the global fetch gives it", async () => {
    const error = (await errorOf(longFetch("http://no-such-host.invalid/"))) as Error & { cause: { code: string } };
    expect([error.name, error.message, error.cause.code]).toEqual(["TypeError", "fetch failed", "ENOTFOUND"]);
  });

  it("fails when the connection does not open in 10 seconds, and starts the keep-alive of the socket", async () => {
    const connect = vi.spyOn(Socket.prototype, "connect").mockImplementation(function (this: Socket) {
      // The state of a socket whose host drops each packet
      return Object.assign(this, { connecting: true });
    });
    const keepAlive = vi.spyOn(Socket.prototype, "setKeepAlive");
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      let ended = false;
      const failed = errorOf(longFetch("http://192.0.2.1/")).finally(() => (ended = true));
      await vi.waitFor(() => expect(keepAlive).toHaveBeenCalledWith(true, 30_000));
      await vi.advanceTimersByTimeAsync(9_000);
      expect(ended).toBe(false);
      await vi.advanceTimersByTimeAsync(1_000);
      expect(((await failed) as Error & { cause: { code: string } }).cause.code).toBe("ETIMEDOUT");
    } finally {
      vi.useRealTimers();
      connect.mockRestore();
      keepAlive.mockRestore();
    }
  });

  it("fails when the peer cuts its answer, and does not give a part of it", async () => {
    const url = await serve((_request, response) => {
      response.writeHead(200, { "content-length": "100" });
      response.write("a part", () => response.destroy());
    });
    expect(await errorOf(longFetch(url).then((response) => response.text()))).toBeInstanceOf(Error);
  });

  it("stops the request on the peer when the signal aborts, and fails with the reason of the signal", async () => {
    const stop = new AbortController();
    const reason = new Error("the caller stopped");
    let closed: Promise<unknown> = Promise.resolve();
    const url = await serve((_request, response) => {
      closed = new Promise((resolve) => response.on("close", () => resolve("closed")));
      stop.abort(reason);
    });
    expect(await errorOf(longFetch(url, { signal: stop.signal }))).toBe(reason);
    expect(await closed).toBe("closed");
  });

  it("fails with the reason of the signal when the signal aborts in the middle of the body, as the global fetch does", async () => {
    let closed = 0;
    const url = await serve((_request, response) => {
      response.on("close", () => closed++);
      response.writeHead(200).write("a part");
    });
    const reason = new Error("the caller stopped");
    for (const send of [longFetch, fetch]) {
      const stop = new AbortController();
      const reader = (await send(url, { signal: stop.signal })).body!.getReader();
      expect(Buffer.from((await reader.read()).value!).toString()).toBe("a part");
      const rest = errorOf(reader.read());
      stop.abort(reason);
      expect(await rest).toBe(reason);
    }
    await vi.waitFor(() => expect(closed).toBe(2));
  });

  it.each(["init", "request"])("listens to the signal of the caller (%s), also when the signal of its own request lost the link", async (from) => {
    const url = await serve((_request, response) => response.writeHead(200).write("a part"));
    const stop = new AbortController();
    const given = new Request(url, { signal: stop.signal });
    // A garbage collection of the request can end the link. A signal that never aborts stands for it
    const own = Object.getOwnPropertyDescriptor(Request.prototype, "signal")!.get!;
    const lost = vi.spyOn(Request.prototype, "signal", "get").mockImplementation(function (this: Request) {
      return this === given ? (own.call(this) as AbortSignal) : new AbortController().signal;
    });
    try {
      const response = await (from === "init" ? longFetch(url, { signal: stop.signal }) : longFetch(given));
      const reader = response.body!.getReader();
      await reader.read();
      const rest = errorOf(reader.read());
      const reason = new Error("the caller stopped");
      stop.abort(reason);
      expect(await rest).toBe(reason);
    } finally {
      lost.mockRestore();
    }
  });

  it("stops the request on the peer when the reader cancels the body before its next part", async () => {
    let closed = false;
    const url = await serve((_request, response) => {
      response.on("close", () => (closed = true));
      response.writeHead(200).write("a part");
    });
    const reader = (await longFetch(url)).body!.getReader();
    await reader.read();
    const rest = reader.read();
    await reader.cancel();
    expect((await rest).done).toBe(true);
    await vi.waitFor(() => expect(closed).toBe(true));
  });

  it("follows a redirect and decodes the body, as the global fetch does", async () => {
    const url = await serve((request, response) => {
      if (request.url === "/") return response.writeHead(307, { location: "/next" }).end();
      return response.writeHead(200, { "content-encoding": "gzip" }).end(gzipSync(`${request.method} ${request.url}`));
    });
    for (const send of [longFetch, fetch]) {
      const response = await send(url, { method: "POST", body: "{}" });
      expect([response.status, response.url, response.redirected, await response.text()]).toEqual([200, `${url}next`, true, "POST /next"]);
    }
  });

  it("fails for a status that a response cannot have, and the process goes on", async () => {
    const url = await serve((_request, response) => response.writeHead(999).end("no"));
    const error = await errorOf(longFetch(url));
    expect(error).toBeInstanceOf(TypeError);
    expect((error as Error).cause).toBeInstanceOf(RangeError);
  });
});

describe("the fetch with no time limit on a faulty network", () => {
  /** This function starts a server behind a proxy that puts one fault into the first connection. */
  async function faulty(fault: Omit<FaultPoint, "connection"> & FaultAction): Promise<{ url: string; faults: () => string[] }> {
    const target = new URL(await serve((_request, response) => response.end("x".repeat(1000))));
    const plan = { format: "rigor-faults/1", seed: null, faults: [{ connection: 0, ...fault } as Fault] } as const;
    const proxy = await startFaultProxy({ target: { port: Number(target.port) }, plan });
    cleanups.push(() => proxy.close());
    return { url: `http://127.0.0.1:${proxy.port}/`, faults: () => proxy.records.map((record) => JSON.stringify(record)) };
  }

  it.each([
    ["a reset before the answer", { direction: "up", at: { byte: 0 }, kind: "reset" }, "ECONNRESET"],
    ["a cut before the answer", { direction: "up", at: { byte: 0 }, kind: "cut" }, "ECONNRESET"],
  ] as const)("gives the network error of %s, and the next call works", async (_name, fault, code) => {
    const { url, faults } = await faulty(fault);
    expect(await errorOf(longFetch(url))).toMatchObject({ name: "TypeError", message: "fetch failed", cause: { code } });
    expect(faults()).toHaveLength(1);
    expect(await (await longFetch(url)).text()).toBe("x".repeat(1000));
  });

  it("fails when a reset comes in the middle of the answer, and does not give a part of it", async () => {
    const { url, faults } = await faulty({ direction: "down", at: { byte: 300 }, kind: "reset" });
    expect(await errorOf(longFetch(url).then((response) => response.text()))).toBeInstanceOf(Error);
    expect(faults()).toHaveLength(1);
  });

  it("ends a stalled call with the reason of the signal", async () => {
    const { url, faults } = await faulty({ direction: "down", at: { byte: 0 }, kind: "stall", ms: 600_000 });
    const stop = new AbortController();
    const failed = errorOf(longFetch(url, { signal: stop.signal }).then((response) => response.text()));
    await vi.waitFor(() => expect(faults()).toHaveLength(1));
    const reason = new Error("the caller stopped");
    stop.abort(reason);
    expect(await failed).toBe(reason);
  });
});

describe("the body of a request and of an answer", () => {
  it("gives no body for HEAD, as the global fetch does", async () => {
    const url = await serve((_request, response) => response.writeHead(200, { "content-length": "5" }).end());
    for (const send of [fetch, longFetch]) {
      const response = await send(url, { method: "HEAD" });
      expect(response.body).toBeNull();
      expect(response.headers.get("content-length")).toBe("5");
    }
  });

  it("stops at the signal while it reads a request body that gives no part", async () => {
    const url = await serve((_request, response) => response.end("ok"));
    let stopped: unknown;
    const body = new ReadableStream<Uint8Array>({
      start: (controller) => controller.enqueue(new Uint8Array([1])),
      cancel: (reason) => void (stopped = reason),
    });
    const stop = new AbortController();
    const reason = new Error("the caller stopped");
    setTimeout(() => stop.abort(reason), 20);
    expect(await errorOf(longFetch(url, { method: "POST", body, signal: stop.signal, duplex: "half" } as RequestInit))).toBe(reason);
    expect(stopped).toBe(reason);
  });

  it("sends a request body that is a stream, and fails when the stream fails", async () => {
    const got: string[] = [];
    const url = await serve((request, response) => {
      request.setEncoding("utf8").on("data", (text: string) => got.push(text));
      request.on("end", () => response.end("ok"));
    });
    const streamOf = (fails: boolean): ReadableStream<Uint8Array> =>
      new ReadableStream({
        start: (controller) => {
          controller.enqueue(Buffer.from("one "));
          if (fails) return controller.error(new Error("no more"));
          controller.enqueue(Buffer.from("two"));
          controller.close();
        },
      });
    await longFetch(url, { method: "POST", body: streamOf(false), duplex: "half" } as RequestInit);
    expect(got.join("")).toBe("one two");
    expect(await errorOf(longFetch(url, { method: "POST", body: streamOf(true), duplex: "half" } as RequestInit))).toMatchObject({ name: "TypeError", message: "fetch failed" });
  });

  it("closes the connection of a body that nobody can read any more", async () => {
    setFlagsFromString("--expose_gc");
    const collect = runInNewContext("gc") as () => void;
    let gone = 0;
    const url = await serve((_request, response) => {
      response.once("close", () => (gone += 1));
      response.writeHead(200).write("a part");
    });
    expect((await longFetch(url)).status).toBe(200);
    await vi.waitFor(() => {
      collect();
      expect(gone).toBe(1);
    }, { timeout: 4_000, interval: 50 });
  });
});
