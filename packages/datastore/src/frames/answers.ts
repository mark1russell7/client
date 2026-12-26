/** The frames of a page, of a query, of a failure and of the bytes of a file. */

import { decodeBase64 } from "@mark1russell7/text/base64";
import { isRecord } from "@mark1russell7/optional/read";

/** One page of a list. `next` is the id of the last item when the list has more. */
export interface Page<T> {
  readonly items: readonly T[];
  readonly next?: string;
}

/**
 * This function cuts a page from the items of a read. A caller reads one more item than the limit, so the extra item tells
 * that there is a next page.
 */
export function cutPage<T>(found: readonly T[], limit: number, idOf: (item: T) => string): Page<T> {
  const items = found.slice(0, limit);
  const last = items.at(-1);
  return { items, ...(found.length > limit && last !== undefined ? { next: idOf(last) } : {}) };
}

/** The answer of `cappedQuery`: the answer of the store, or the refusal of a result that is too large. */
export type CappedAnswer<A> = A | { readonly ok: false; readonly stopped: "rows"; readonly problems: readonly [{ readonly path: ""; readonly problem: string }] };

/**
 * This function does a query and refuses a result that is too large. A query with no limit gets the limit `most`. When the
 * result then has that count of rows, the answer has the refusal and no rows. Thus a caller does not read a cut result as a full one.
 *
 * @param run - The query of the store, for example the method `query` of `openDatastore`.
 */
export async function cappedQuery<A extends { readonly ok: boolean }>(run: (query: Readonly<Record<string, unknown>>) => Promise<A>, query: Readonly<Record<string, unknown>>, most: number): Promise<CappedAnswer<A>> {
  if (query["limit"] !== undefined) return run(query);
  const answer = await run({ ...query, limit: most });
  const { rows } = answer as { readonly rows?: unknown };
  if (!answer.ok || !Array.isArray(rows) || rows.length < most) return answer;
  return { ok: false, stopped: "rows", problems: [{ path: "", problem: `The result has ${most} rows or more. Add a filter or a limit.` }] };
}

/** The form of the code of a failure. A text of a person does not have this form. */
const CODE = /^[A-Z][A-Z_]{1,39}$/;

const firstOf = (list: unknown): unknown => (Array.isArray(list) ? list[0] : undefined);

/**
 * This function gives the code of a failure that an answer tells as data. It reads the first error of GraphQL, then the step
 * that stopped a run, then the first problem of a refused call, then the refusal. It gives no other text, so the code is safe in telemetry.
 */
export function failureCode(answer: unknown): string | undefined {
  if (!isRecord(answer)) return undefined;
  const { run, ok, problems, errors } = answer;
  const error = firstOf(errors);
  const failures = [isRecord(error) ? error["extensions"] : undefined, isRecord(run) ? run["failure"] : undefined, ...(ok === false ? [firstOf(problems), answer] : [])];
  return failures.map((one) => (isRecord(one) ? one["code"] : undefined)).find((code): code is string => typeof code === "string" && CODE.test(code));
}

/** The answer of `fileBytes`. */
export type FileBytes = { readonly ok: true; readonly bytes: Uint8Array<ArrayBuffer> } | { readonly ok: false; readonly problem: string };

/**
 * This function reads the bytes of a file from a base64 text. It refuses a text that a decoder reads in part only.
 *
 * @param size - The count of the bytes that the sender tells, as a check.
 * @param most - The most bytes that the caller takes.
 */
export function fileBytes(text: string, { size, most }: { readonly size?: number | undefined; readonly most: number }): FileBytes {
  const tooLarge = (count: number): FileBytes => ({ ok: false, problem: `The file has ${count} bytes. One call takes ${most} bytes at most.` });
  // Four characters hold three bytes, so a text that is too long needs no decode
  const least = Math.floor((text.length * 3) / 4) - 2;
  if (least > most) return { ok: false, problem: `The file has more than ${most} bytes. One call takes ${most} bytes at most.` };
  const bytes = decodeBase64(text);
  if (bytes === undefined) return { ok: false, problem: "The bytes of the file are not a base64 text with its padding." };
  if (size !== undefined && size !== bytes.length) return { ok: false, problem: `The file has ${bytes.length} bytes, and its size tells ${size}.` };
  return bytes.length > most ? tooLarge(bytes.length) : { ok: true, bytes };
}
