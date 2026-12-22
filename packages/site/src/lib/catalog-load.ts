/**
 * The state of the load of the catalog, as data. The app loads the part of the catalog that a route
 * needs, and the state keeps the scope of that part: the page and the rest of the route. A failed
 * load keeps the key of its route: only the page of that route shows the error. Another route that
 * needs the catalog shows its loading state and tries the load again.
 */

import type { CatalogData } from "./seo";

/** The failure of one load: the key of its route and the error of the import. */
export interface CatalogFailure {
  readonly key: string;
  readonly error: unknown;
}

/** The part of the catalog after a load with its scope, and the last failure. */
export interface CatalogLoad {
  readonly catalog: CatalogData | null;
  /** The scope of the part, or null before the first load. */
  readonly scope: string | null;
  readonly failure: CatalogFailure | null;
}

/** One event of the load: the catalog loaded, or the load of a route failed. */
export type CatalogEvent = { readonly type: "loaded"; readonly scope: string; readonly catalog: CatalogData } | { readonly type: "failed"; readonly key: string; readonly error: unknown };

/** The state before the first load. */
export const INITIAL_CATALOG_LOAD: CatalogLoad = { catalog: null, scope: null, failure: null };

/** This function gives the state after an event. A load clears the failure. */
export function nextCatalogLoad(state: CatalogLoad, event: CatalogEvent): CatalogLoad {
  if (event.type === "loaded") return { catalog: event.catalog, scope: event.scope, failure: null };
  return { catalog: state.catalog, scope: state.scope, failure: { key: event.key, error: event.error ?? new Error("The catalog did not load") } };
}

/** This function gives the scope of a route: the part of the catalog that the route needs. The query does not change it. */
export function catalogScope(route: { page: string; rest: string }): string {
  return `${route.page}/${route.rest}`;
}

/** This function gives the catalog for a scope, or null when the state has no part or the part of another scope. */
export function catalogFor(state: CatalogLoad, scope: string): CatalogData | null {
  return state.scope === scope ? state.catalog : null;
}

/** This function gives the failure that the page of a route shows: only a failure of the same route. A load clears it. */
export function catalogFailureFor(state: CatalogLoad, routeKey: string): CatalogFailure | null {
  return state.failure?.key === routeKey ? state.failure : null;
}
