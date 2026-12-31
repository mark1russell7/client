/**
 * The `fetch` with no time limit for the answer. It gives the same answers and errors as the global
 * `fetch`, which ends a request after 300 seconds without an answer.
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { createServer, type RequestListener } from "node:http";
import { Socket, type AddressInfo } from "node:net";
import { gzipSync } from "node:zlib";
import { longFetch } from "./long-fetch.js";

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
    for (const send of [longFetch, fetch]) {
      const error = (await errorOf(send("http://no-such-host.invalid/"))) as Error & { cause: { code: string } };
      expect([error.name, error.message]).toEqual(["TypeError", "fetch failed"]);
      // A computer with no name server gives EAI_AGAIN
      expect(error.cause.code).toMatch(/^(ENOTFOUND|EAI_AGAIN)$/);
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
