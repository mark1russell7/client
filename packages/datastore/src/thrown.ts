/**
 * This function gives a caught error of the kind that the caller expects. It throws each other error again, so a fault of
 * the code does not look like a problem of the input.
 */
export function thrownAs<E extends Error>(error: unknown, kind: abstract new (...input: never[]) => E): E {
  if (error instanceof kind) return error;
  throw error;
}
