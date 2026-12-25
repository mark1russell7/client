/**
 * The entry `@procedures/datastore/testing`: the contract tests of a store adapter. Only tests import it. It needs
 * Node.js and the optional peer `@mark1russell7/rigor-testkit`.
 */

export * from "./contract.js";
export * from "./differential.js";
export type { NativeTexts } from "./proof.js";
export * from "./table.js";
export { CONTRACT_CATALOG } from "./fixtures.js";
