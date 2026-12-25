/**
 * The second start of a pnpm install that stopped on the failure class "concurrent package import did not settle".
 *
 * pnpm writes a package into a staging folder of its virtual store and renames that folder to its final name. When the
 * rename does not pass, pnpm waits for another import of the same package. With no such import, the wait ends with this
 * error. An install with the import method `copy` passes.
 *
 * This entry has no Node built-in and registers nothing. The caller gives the function that starts pnpm.
 */

/** The text of pnpm for this failure class. */
export const IMPORT_RACE: RegExp = /concurrent package import did not settle/i;

/** The argument of pnpm that copies each package file from the store, with no hard link and no clone. */
export const IMPORT_COPY_ARG = "--config.package-import-method=copy";

/** The line between the output of the first start and the output of the second start. */
export const IMPORT_AGAIN_LINE: string = `The import of a package did not settle. The install starts again with ${IMPORT_COPY_ARG}.`;

/** The end of one start of pnpm: the exit code and the output. */
export interface ImportRun {
  /** The exit code. */
  readonly code: number;
  /** The standard output and the standard error, as one text. */
  readonly out: string;
}

/** This function tells if an install stopped on this failure class. */
export function isImportRace(run: ImportRun): boolean {
  return run.code !== 0 && IMPORT_RACE.test(run.out);
}

/**
 * This function starts an install, and starts it one more time with `IMPORT_COPY_ARG` after this failure class. Each other
 * failure gets no second start. The first start keeps the method of pnpm, because a copy uses disk space for each tree.
 * The result has the exit code of the last start and the output of the two.
 */
export async function installOrCopy(args: readonly string[], start: (args: readonly string[]) => ImportRun | Promise<ImportRun>): Promise<ImportRun> {
  const first = await start(args);
  if (!isImportRace(first)) return first;
  const again = await start([...args, IMPORT_COPY_ARG]);
  return { code: again.code, out: `${first.out}\n${IMPORT_AGAIN_LINE}\n${again.out}`.trim() };
}
