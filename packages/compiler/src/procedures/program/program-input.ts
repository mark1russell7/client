import { isLiteral } from "@procedures/client/browser";

/**
 * This function gives the program of the input of a `program.*` procedure. A client whose registry has
 * no `program.*` procedure starts a call in its input before it sends the input. Such a caller writes
 * the program in `{ "$literal": program }`. That object is no call, so the program in it is clear.
 */
export function programOf(program: unknown): unknown {
  return isLiteral(program) ? program.$literal : program;
}
