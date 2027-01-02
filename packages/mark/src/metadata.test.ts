/**
 * The CLI metadata of each procedure of the ecosystem names real fields, and no two fields have one
 * flag. A wrong name there is silent: the flag does nothing, or it sets another field.
 */

import { expect, it } from "vitest";
import { metadataProblems } from "@procedures/cli-kit";
import { loadEcosystemRegistry } from "./ecosystem.js";

it("has no problem in the CLI metadata of a procedure", async () => {
  const { registry, loaded } = await loadEcosystemRegistry(false, false);
  expect(loaded.length).toBeGreaterThan(15);
  expect(registry.getAll().flatMap((procedure) => metadataProblems(procedure)).map(({ code, message }) => `${code}: ${message}`)).toEqual([]);
});
