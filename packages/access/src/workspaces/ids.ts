/** The constants that the files of the workspaces share. The file imports nothing, so each file can import it with no cycle. */

/** The form of an id of a person, a workspace or a role: small letters, digits and `-`, 1 to 40 characters. */
export const ID_PATTERN: RegExp = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/;

/** The choice of a person on the switcher: one workspace, or `all` of the workspaces of the person. Thus no workspace has the id `all`. */
export const ALL = "all";

/** The kinds of access of a grant. */
export const ACCESS: readonly ["read", "write"] = ["read", "write"];

/** The kinds of a record that a grant can share. */
export const RECORD_KINDS = ["table", "workflow", "unit", "file"] as const;

/** The longest id of a shared record. */
export const RECORD_ID_MAX = 200;
