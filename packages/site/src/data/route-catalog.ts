/**
 * The part of the catalog that the title and the description of one route need. The page of a
 * procedure needs the packages of its namespace, and it loads the same modules for its content.
 * The page of a package needs only the list of the packages. Thus the page of a procedure does not
 * load the whole catalog, which grows with each library that becomes procedures.
 *
 * The app imports this module on demand: no start chunk can hold the list of the packages.
 */

import type { CatalogData } from "../lib/seo";
import { packages } from "./packages";
import { loadPackages, packagesOfKey } from "./summaries";

/** This function loads the part of the catalog that the meta data of a route needs (refer to `metaOf`). */
export async function loadRouteCatalog(route: { page: string; rest: string }): Promise<CatalogData> {
  const procedures = route.page === "catalog" ? await loadPackages(packagesOfKey(route.rest)) : [];
  return { packages, procedures };
}
