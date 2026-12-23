/** The maker of a problem of a manifest. This module is not an entry of the package. */

import { pointerText } from "@mark1russell7/optional/schema";
import type { AppPath, AppProblem, AppProblemCode } from "./types.js";

/** This function makes a problem from its code, its path and its message. */
export function problemAt(code: AppProblemCode, path: AppPath, message: string): AppProblem {
  return { code, path, pointer: pointerText(path), message };
}
