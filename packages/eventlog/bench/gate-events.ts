/** The catalog entry, the appender and the events of the gates that read a clock. */

import { buildEvent, decodeCatalogEntry, type EventEnvelope } from "../dist/index.js";

const catalog = decodeCatalogEntry({
  type: "gate.sample",
  title: "A sample",
  description: "A sample event of the gates.",
  owner: "gates",
  key: ["data.n"],
  versions: [{ version: 1, started: "2026-01-02", schema: { type: "object", required: ["n"] } }],
  scope: { rule: "workspace" },
  producers: [{ id: "gate", sources: ["/gate"] }],
});
if (catalog.tag === "err") throw new Error(JSON.stringify(catalog.error));
export const entry = catalog.value;
export const appender = { producer: "gate", authtype: "service", authid: "gate" };

let made = 0;
/** This function makes events with a new key each. */
export function events(count: number): EventEnvelope[] {
  return Array.from({ length: count }, () => {
    const built = buildEvent(entry, { source: "/gate", schemaversion: 1, time: new Date().toISOString(), workspace: "gate", data: { n: (made += 1) } });
    if (built.tag === "err") throw new Error(JSON.stringify(built.error));
    return built.value;
  });
}
