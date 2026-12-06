/**
 * The expose rule of each principal (`exposeTo`). A host gives each caller only its own procedures.
 * A call outside the rule gets the `NOT_FOUND` of a path with no procedure.
 * `procedure.list`, `procedure.manifest` and each nested call of a data-driven procedure obey the rule.
 */

import { describe, it, expect } from "vitest";
import * as z from "zod";
import { createProcedure } from "../procedures/define.js";
import { createRegistry } from "../procedures/module.js";
import { ProcedureServer } from "./procedure-server.js";
import { pathToMethod } from "./method.js";
import { requestCredentials } from "./request-auth.js";
import type { PrincipalOf, ServerResponse } from "./types.js";

const space = (workspace: string) =>
  createProcedure()
    .path(["space", workspace, "run"])
    .input(z.object({}))
    .output(z.string())
    .meta({ description: `The work of ${workspace}`, effects: { reads: [], writes: [] } })
    .handler(async () => workspace)
    .build();

/** The principal of a request comes from the header `x-workspace`. A request without it has no principal. */
const principalOf: PrincipalOf = ({ headers = {} }) => {
  const workspace = headers["x-workspace"];
  return workspace === undefined ? {} : { principal: { id: `user-${workspace}`, via: "test", claims: { workspace } } };
};

function host() {
  const server = new ProcedureServer({
    registry: createRegistry({ name: "spaces", procedures: [space("alpha"), space("beta")] }),
    principalOf,
    // Each workspace reaches only the procedures under its own name. A call with no principal reaches none of them.
    exposeTo: (principal) => (path) => path[0] !== "space" || path[1] === principal?.claims?.["workspace"],
  });
  server.registerFromRegistry();
  return (path: string[], payload: unknown, workspace?: string): Promise<ServerResponse> =>
    server.handle({
      id: "1",
      method: pathToMethod(path),
      payload,
      metadata: {},
      credentials: requestCredentials({ headers: workspace === undefined ? {} : { "x-workspace": workspace }, url: "/" }),
    });
}

describe("the expose rule of each principal", () => {
  it("lets a caller call the procedures of its workspace", async () => {
    const call = host();
    expect((await call(["space", "alpha", "run"], {}, "alpha")).payload).toBe("alpha");
  });

  it("gives a call of another workspace the NOT_FOUND of a path with no procedure", async () => {
    const call = host();
    const hidden = await call(["space", "beta", "run"], {}, "alpha");
    const missing = await call(["space", "gamma", "run"], {}, "alpha");
    expect(hidden.status).toMatchObject({ type: "error", code: "NOT_FOUND" });
    // The message does not tell the caller that the procedure exists
    const message = (response: ServerResponse) => (response.status.type === "error" ? response.status.message.replace("gamma", "beta") : "");
    expect(message(hidden)).toBe(message(missing));
  });

  it("refuses each procedure of a workspace to a call with no principal", async () => {
    const call = host();
    expect((await call(["space", "alpha", "run"], {})).status).toMatchObject({ type: "error", code: "NOT_FOUND" });
  });

  it("shows a caller only its procedures in procedure.list and procedure.manifest", async () => {
    const call = host();
    const list = (await call(["procedure", "list"], {}, "beta")).payload as { procedures: Array<{ key: string }> };
    const keys = list.procedures.map((entry) => entry.key).filter((key) => key.startsWith("space."));
    expect(keys).toEqual(["space.beta.run"]);
    const manifest = (await call(["procedure", "manifest"], { namespace: "space" }, "alpha")).payload as { procedures: Array<{ key: string }> };
    expect(manifest.procedures.map((entry) => entry.key)).toEqual(["space.alpha.run"]);
  });

  it("limits each nested call of a data-driven procedure by the rule of its caller", async () => {
    const call = host();
    const chain = (workspace: string) => ({ steps: [{ $proc: ["space", workspace, "run"], input: {} }] });
    expect((await call(["client", "chain"], chain("alpha"), "alpha")).status.type).toBe("success");
    expect((await call(["client", "chain"], chain("beta"), "alpha")).status.type).toBe("error");
  });
});
