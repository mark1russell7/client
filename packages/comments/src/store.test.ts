/** The contract of a store, for the memory store of the tests. */

import { memoryStore } from "../test/comments.js";
import { describeCommentStoreContract } from "../test/store-contract.js";

describeCommentStoreContract("the memory store", () => memoryStore());
