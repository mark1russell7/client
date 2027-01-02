/**
 * The codes of the errors of an upload, as one table. The retry of a call and the journal of the open uploads read it.
 * The package does not export this file.
 */

/** The rule of one code. */
export interface UploadCodeRule {
  /** A new try of the call gives the error again. */
  readonly final: boolean;
  /** A new start of the upload gives the error again too, so the upload leaves the journal. */
  readonly ended: boolean;
}

const ended: UploadCodeRule = { final: true, ended: true };
/** The caller can end the cause: a new sign-in, a right, a permission of the browser, or a host that gets the procedure. */
const open: UploadCodeRule = { final: true, ended: false };

/** The rules by the code. A code that is not here gets new tries, for example a cut of the connection. */
export const UPLOAD_CODES: ReadonlyMap<unknown, UploadCodeRule> = new Map(
  Object.entries({
    BAD_HASH: ended,
    BAD_BYTES: ended,
    NO_FILE: ended,
    NOT_OWNER: ended,
    NO_DOCUMENT: ended,
    NO_UPLOAD: ended,
    BAD_DOCUMENT: ended,
    SIZE_CONFLICT: ended,
    VALIDATION_ERROR: ended,
    BAD_REQUEST: ended,
    NO_BYTES: open,
    NOT_FOUND: open,
    UNAUTHORIZED: open,
    FORBIDDEN: open,
  }),
);
