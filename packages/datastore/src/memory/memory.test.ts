/** The contract tests of a store adapter, on the memory adapter. */

import { describe, it } from "vitest";
import { describeAdapterContract } from "../testing/index.js";
import { memoryAdapter } from "./index.js";

describeAdapterContract("memoryAdapter", { create: () => memoryAdapter() }, { describe, it });
