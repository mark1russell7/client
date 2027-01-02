/** The REST client loads the HTTP client only for the default transport, so a caller with its own transport does not pay for it. */
import { expect, it, vi } from "vitest";

const loads = vi.hoisted(() => ({ http: 0 }));
vi.mock("@procedures/http", () => {
  loads.http += 1;
  return { httpRequest: async () => ({ status: 200, headers: {}, body: { incidents: [] } }) };
});

it("loads the HTTP client for the REST client only when it has no transport of its own", async () => {
  const { createRestClient } = await import("./rest.js");
  const own = createRestClient({ token: "t", transport: async () => ({ status: 200, headers: {}, body: { id: 1 } }) });
  expect(await own.request({ method: "GET", path: "/user" }, AbortSignal.timeout(1000))).toMatchObject({ status: 200, body: { id: 1 } });
  expect(loads.http).toBe(0);
  const usual = createRestClient({ token: "t" });
  expect(await usual.request({ method: "GET", path: "/user" }, AbortSignal.timeout(1000))).toMatchObject({ status: 200 });
  expect(loads.http).toBe(1);
});
