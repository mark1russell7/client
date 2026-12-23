/** The made-up app of the tests of the code parts: one component that shows the result of one procedure. */

import type { AppManifest } from "../src/types.js";

/** A folder app with one component and one procedure. It has no problem on a host that opens `HOST_PROCEDURES`. */
export const HEALTH: AppManifest = {
  format: "app/1",
  identity: { name: "health", title: "Health", owner: "someone", version: "0.1.0" },
  shapes: [{ name: "health", kind: "record", version: 1 }],
  operations: [{ name: "health.read", description: "Counts the workflows with a problem.", output: "health" }],
  access: { roles: [{ name: "reader" }], grants: [{ role: "reader", operations: ["health.read"] }] },
  needs: { powers: {}, apps: [], rights: ["workflows.read"] },
  history: { keepDays: null },
  lifecycle: { upgrades: [], remove: "archive" },
  components: [
    {
      name: "health-card",
      title: "Health",
      module: "parts/health-card.ts",
      export: "healthCard",
      schema: { type: "object", properties: { action: { type: "string", minLength: 1 } }, required: ["action"], additionalProperties: false },
      props: { action: "Check again" },
      data: "health.read",
      on: { check: "health.read" },
    },
  ],
  procedures: [{ name: "health.read", module: "parts/health.ts", export: "health", calls: ["workflows.list"] }],
};

/** The procedures that the host of the tests opens to an app. */
export const HOST_PROCEDURES: ReadonlySet<string> = new Set(["datastore.rows", "datastore.rowSave", "workflows.list", "workflows.read", "workflows.remove"]);
