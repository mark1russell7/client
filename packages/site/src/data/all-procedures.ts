/**
 * The procedures with their descriptions. The command palette loads this module on demand, and the
 * build uses it for the title and the text of each page. A page does not import it: its descriptions grow
 * with each library that becomes procedures (refer to `lib/catalog-texts.ts`).
 */

import textsJson from "./generated/catalog-texts.js";
import { joinTexts, type CatalogTexts } from "../lib/catalog-texts";
import { procedures } from "./index";
import type { ProcedureSummary } from "./index";

/** The procedures with their descriptions and without their schemas, sorted by key. */
export const allProcedures: ProcedureSummary[] = joinTexts(procedures, textsJson as unknown as CatalogTexts);
