/**
 * The constants that the schemas of the meta procedures read (`define-procedure.ts`). The code of the
 * manifest (`manifest.ts`) and of the search (`search.ts`) loads when one of these procedures runs, so
 * its constants are here.
 */

/** The format of a manifest. A change that is not compatible makes a new format. */
export const MANIFEST_FORMAT = "procedures.manifest/1";

/** The most hits of one search. */
export const SEARCH_MAX_LIMIT = 100;
