/**
 * The import of the peer builds no schema.
 *
 * A host loads many procedures and calls few of them, so each schema is built at its first use (`lazySchema`). Zod defines the
 * property `_zod` on each schema and on each check that it makes. This test counts them, so it gives the same result on each
 * computer. It imports the peer at run time: a static import would build the schemas before the count starts.
 */

import { afterEach, describe, expect, it, vi } from "vitest";

/** This function counts the schemas and the checks that `run` makes. */
async function schemasOf(run: () => unknown): Promise<number> {
  const define = Object.defineProperty;
  let count = 0;
  const spy = vi.spyOn(Object, "defineProperty").mockImplementation((target, key, descriptor) => {
    if (key === "_zod") count++;
    return define(target, key, descriptor);
  });
  try {
    await run();
  } finally {
    spy.mockRestore();
  }
  return count;
}

describe("the import of the peer", () => {
  afterEach(() => vi.restoreAllMocks());

  it("builds no schema, and the first validation builds the schema of its procedure", { timeout: 60_000 }, async () => {
    let peer: typeof import("./index.js") | undefined;
    // The peer loads the client, so the count has the schemas of the two packages
    expect(await schemasOf(async () => (peer = await import("./index.js")))).toBe(0);
    expect(peer).toBeDefined();

    // The count works: a validation builds a schema, and the second one builds nothing
    const { serverConnectInputSchema } = await import("./input-schemas.js");
    const parse = (): unknown => serverConnectInputSchema.parse({ address: "http://localhost:3000" });
    expect(await schemasOf(parse)).toBeGreaterThan(0);
    expect(await schemasOf(parse)).toBe(0);
  });

  it("builds no schema for the procedures of a host", async () => {
    const { ProcedureServer, createRegistry, hostProcedures } = await import("@procedures/client");
    const server = new ProcedureServer({ registry: createRegistry() });
    expect(await schemasOf(() => hostProcedures({ id: "p", startedAt: 0, server }))).toBe(0);
  });
});
