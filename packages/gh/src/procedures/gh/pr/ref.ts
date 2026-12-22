/**
 * gh.pr.ref procedure
 *
 * Read the ref of a pull request from a text, and write it in each form. It runs no command.
 */

import type { GhPrRefInput, GhPrRefOutput } from "../../../types.js";
import { formatPullRef, parsePullRef, PULL_REF_FORMS } from "../../../pull-ref.js";

/**
 * Read the ref of a pull request from a text, and write it in each form
 */
export async function ghPrRef(input: GhPrRefInput): Promise<GhPrRefOutput> {
  const ref = parsePullRef(input.text);
  if (ref === undefined) return {};
  const forms = PULL_REF_FORMS.filter((form) => ref.repo !== undefined || form === "number" || form === "hash");
  return { ref, forms: Object.fromEntries(forms.map((form) => [form, formatPullRef(ref, form)])) };
}
