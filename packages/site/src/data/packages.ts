/**
 * The packages of the workspace. The page of the catalog imports this module and not `index.ts`,
 * so it loads the packages without the procedures (refer to `summaries.ts`).
 */

import packagesJson from "./generated/packages.js";
import type { PackageInfo } from "./index";

/** The packages, by level and then by folder. */
export const packages: PackageInfo[] = packagesJson as unknown as PackageInfo[];
