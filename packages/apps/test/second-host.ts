/**
 * A small host of the engine that is not the host of the tests: a program with a SQLite file, one workspace, one person, and
 * a folder for the code of one app. The test `second-host.test.ts` starts it in fresh processes.
 *
 * Usage: `node <bundle> <the SQLite file> <the folder of the apps> <calls as JSON>`. It prints the answer of each call as JSON.
 */

import { join } from "node:path";
import * as z from "zod";
import type { WorkspaceModel } from "@procedures/access/workspaces";
import { createProcedure, createRegistry, defineModule, invokePath, outputValue } from "@procedures/client";
import { openDatastore } from "@procedures/datastore/contract";
import { sqliteAdapter } from "@procedures/datastore/sqlite";
import { datastoreAppStore, withAppTable } from "../src/datastore/index.js";
import { createAppsModule } from "../src/engine/index.js";
import { folderAppCode } from "../src/folder/index.js";
import { HEALTH } from "./code-samples.js";

const [path, apps, calls] = process.argv.slice(2) as [string, string, string];

const catalog = withAppTable({ workspace: "kitchen", tables: [], columns: [], links: [] });
const datastore = openDatastore({ catalog, adapter: sqliteAdapter({ catalog, path }) });
const workspaces: WorkspaceModel = {
  people: [{ id: "eva", title: "Eva", identities: ["eva"] }],
  workspaces: [{ id: "kitchen", title: "Kitchen", members: [{ person: "eva", role: "owner" }], budget: { share: 100 } }],
  grants: [],
  labels: { rules: [], fallback: "kitchen" },
};

/** The one procedure of the platform of this host that an app can call. It gives its input and its caller. */
const list = createProcedure()
  .path(["workflows", "list"])
  .input(z.unknown())
  .output(z.unknown())
  .handler(async (input: unknown, ctx) => ({ input, caller: ctx.principal?.id }))
  .build();

const registry = createRegistry(
  createAppsModule({
    store: datastoreAppStore(datastore),
    workspaces,
    folders: () => [HEALTH],
    code: folderAppCode({ open: new Set(["workflows.list"]), folderOf: ({ name }) => join(apps, name) }),
  }),
  defineModule("host", [list]),
);

const answers: unknown[] = [];
for (const [operation, input] of JSON.parse(calls) as [string, object][]) {
  const output = await invokePath(["apps", operation], { workspace: "kitchen", ...input }, { registry, principal: { id: "eva", via: "test" } });
  answers.push(await outputValue(output));
}
await datastore.close();
console.log(JSON.stringify(answers));
