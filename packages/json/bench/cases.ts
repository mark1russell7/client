/**
 * The inputs of the benches of the plain functions: the same four cases for the work gate (`work.test.ts`)
 * and for a timed run. A case has one input for each size, and the input grows in proportion to the size.
 */

/** The sizes: the rows of a table, or the records of a document. */
export const SIZES = [100, 1_000, 10_000] as const;

/** One service of a document, like an entry of a configuration file. */
const service = (n: number, image: string) => ({ name: `service-${n}`, image, ports: [8_000 + n, 9_000 + n], labels: { "app/part": `p${n % 7}`, tier: "web" } });

/** This function gives a document with `size` services. Each tenth service has the image of `tag`. */
export const documentOf = (size: number, tag = "1.0") => ({ version: 1, services: Array.from({ length: size }, (_, n) => service(n, n % 10 === 0 ? `web:${tag}` : "web:1.0")) });

/** This function gives a CSV text with `size` rows. Each tenth row has a quoted field with a comma, a quote and a line break. Each number has five digits, thus the rows of each size have the same length. */
export const csvOf = (size: number): string => `id,name,note\n${Array.from({ length: size }, (_, n) => `${String(n).padStart(5, "0")},row,${n % 10 === 0 ? `"a ""note"", with\na break"` : "plain"}`).join("\n")}\n`;

/** The plain functions that the cases call. */
export interface PlainFunctions {
  readonly parseCsv: (text: string, options: { readonly header: true }) => unknown;
  readonly diffJson: (a: never, b: never) => unknown;
  readonly applyPatch: (value: never, operations: never) => unknown;
  readonly queryPath: (value: never, path: string) => unknown;
}

/** The cases. Each one makes its input for a size, and gives one call. */
export const CASES: Readonly<Record<keyof PlainFunctions, (functions: PlainFunctions, size: number) => () => unknown>> = {
  parseCsv: ({ parseCsv }, size) => {
    const text = csvOf(size);
    return () => parseCsv(text, { header: true });
  },
  diffJson: ({ diffJson }, size) => {
    const [a, b] = [documentOf(size), documentOf(size, "2.0")];
    return () => diffJson(a as never, b as never);
  },
  applyPatch: ({ applyPatch }, size) => {
    const value = documentOf(size);
    const patch = Array.from({ length: size / 10 }, (_, n) => ({ op: "replace", path: `/services/${n * 10}/image`, value: "web:2.0" }));
    return () => applyPatch(value as never, patch as never);
  },
  queryPath: ({ queryPath }, size) => {
    const value = documentOf(size);
    return () => queryPath(value as never, "services[*].image");
  },
};
