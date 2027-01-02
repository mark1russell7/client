/** The entry of the incidents loads the HTTP client only for the default send, so its pure functions cost no such load. */
import { expect, it, vi } from "vitest";

const loads = vi.hoisted(() => ({ http: 0 }));
vi.mock("@procedures/http", () => {
  loads.http += 1;
  return { httpRequest: async () => ({ status: 200, headers: {}, body: { incidents: [] } }) };
});

it("loads the HTTP client at the first send, and not at its own load", async () => {
  const { httpIncidentsSend, incidentsRequest, readIncidents } = await import("./incidents.js");
  expect(await readIncidents(async () => ({ status: 200, body: { incidents: [] } }))).toEqual([]);
  expect(loads.http).toBe(0);
  expect(await httpIncidentsSend(incidentsRequest())).toEqual({ status: 200, body: { incidents: [] } });
  expect(loads.http).toBe(1);
});
