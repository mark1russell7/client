/**
 * One job of the numbers of the page of this package on the site: the store with one counter for the collection, beside
 * the store with a counter for each partition. The nightly workflow starts it.
 */

import { SITE_CASES } from "./site-numbers.js";
import { runTenantJob } from "./tenant-job.js";

await runTenantJob(SITE_CASES, "store", ["partition"]);
