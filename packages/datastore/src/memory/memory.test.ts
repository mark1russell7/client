/** The contract tests of a store adapter, on the memory adapter. */

import { describe, it } from "vitest";
import { tableOf } from "../../test/capability-table.js";
import { describeAdapterContract } from "../testing/index.js";
import { memoryAdapter } from "./index.js";

/** The clock of the adapters of this suite. A case moves it, so no case waits. */
let time = 0;

describeAdapterContract("memoryAdapter", { create: () => memoryAdapter({ now: () => time }), pass: async (ms) => void (time += ms), table: tableOf("Memory") }, { describe, it });
