/** The `fetch` through the host policy: its time limit, its check and the hosts of a POST. `procedures.test.ts` has its other rules. */

import { afterEach, describe, expect, it } from "vitest";
import { createServer, type RequestListener } from "node:http";
import type { AddressInfo } from "node:net";
import { createHostFetch } from "./host-fetch.js";
import { isHostNotAllowed, type ResolvedAddress } from "./policy.js";

const cleanups: Array<() => unknown> = [];

afterEach(async () => {
  for (const cleanup of cleanups.splice(0)) await cleanup();
});

/** This function starts a server on a free port, and gives its port. */
async function serve(listener: RequestListener): Promise<number> {
  const server = createServer(listener);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  cleanups.push(() => {
    server.closeAllConnections();
    return new Promise((resolve) => server.close(resolve));
  });
  return (server.address() as AddressInfo).port;
}

const errorOf = (promise: Promise<unknown>): Promise<unknown> => promise.then(() => undefined, (error: unknown) => error);
const local = async (): Promise<ResolvedAddress[]> => [{ address: "127.0.0.1", family: 4 }];

describe("the time limit of createHostFetch", () => {
  it("ends the request at timeoutMs with the error of AbortSignal.timeout()", async () => {
    const port = await serve((_request, response) => void setTimeout(() => response.end("late"), 1_000));
    const url = `http://127.0.0.1:${port}/`;
    const hostFetch = createHostFetch({ allow: ["127.0.0.1"] });
    const error = await errorOf(hostFetch(url, { timeoutMs: 100 }));
    expect(error).toMatchObject({ name: "TimeoutError", cause: { code: "TIMEOUT" } });
    expect(await errorOf(hostFetch(url, { signal: AbortSignal.timeout(100) }))).toMatchObject({ name: "TimeoutError" });
  });

  it("gives the reason of the signal when the signal comes before timeoutMs", async () => {
    const port = await serve(() => undefined);
    const reason = new Error("the caller stopped");
    const stop = new AbortController();
    const pending = errorOf(createHostFetch({ allow: ["127.0.0.1"] })(`http://127.0.0.1:${port}/`, { signal: stop.signal, timeoutMs: 60_000 }));
    setTimeout(() => stop.abort(reason), 20);
    expect(await pending).toBe(reason);
  });

  it("stops check() at the abort while the DNS gives no answer", async () => {
    const stop = new AbortController();
    const reason = new Error("the caller stopped");
    const hostFetch = createHostFetch({ resolve: () => new Promise<never>(() => undefined) });
    const pending = errorOf(hostFetch.check("http://slow.test/", { signal: stop.signal }));
    setTimeout(() => stop.abort(reason), 20);
    expect(await pending).toBe(reason);
  });
});

describe("the hosts of readOnlyPost", () => {
  it.each([
    ["a name in the form of the URL parser", "bücher.test", "http://xn--bcher-kva.test"],
    ["another form of an IPv4 address", "127.1", "http://127.0.0.1"],
    ["a name of a service with an underscore", "_query._tcp.test", "http://_query._tcp.test"],
    ["an IPv6 address in its long form", "[0:0:0:0:0:0:0:1]", "http://[::1]"],
  ])("takes %s", async (_name, entry, origin) => {
    const port = await serve((_request, response) => response.end("ok"));
    const hostFetch = createHostFetch({ readOnlyPost: [`${entry}:${port}`], allow: [`${entry}:${port}`], resolve: local });
    await hostFetch.check(`${origin}:${port}/`, { method: "POST" });
    const other = await errorOf(hostFetch.check(`${origin}:${port + 1}/`, { method: "POST" }));
    expect(isHostNotAllowed(other)).toBe(true);
    expect((other as Error).message).toContain(`:${port + 1} takes no POST`);
  });

  it("gives the same refusal of a POST in the fetch and in check", async () => {
    const hostFetch = createHostFetch({ readOnlyPost: ["a.test"] });
    const [sent, checked] = [await errorOf(hostFetch("http://b.test/", { method: "POST" })), await errorOf(hostFetch.check("http://b.test/", { method: "POST" }))];
    expect((sent as Error).message).toBe("http.request: the host b.test:80 takes no POST: it is not in readOnlyPost of createHostFetch");
    expect((checked as Error).message).toBe((sent as Error).message);
  });
});
