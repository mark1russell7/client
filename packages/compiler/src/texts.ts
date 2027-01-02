/** The texts of paths and values that the messages, the diagram and the printed IR share. */

/** This function gives the text of a path for a message or a label. The text is not a key. */
export function keyText(path: readonly unknown[]): string {
  // path-check: the text of a path in a message.
  return path.map((segment) => String(segment)).join(".");
}

/** This function gives the JSON text of a value. A value that JSON does not have gives the name of its type. */
export function jsonText(value: unknown): string {
  try {
    return JSON.stringify(value) ?? typeof value;
  } catch {
    return typeof value;
  }
}
