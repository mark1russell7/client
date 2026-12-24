/** The files of a bucket as local files, for a program that reads paths. */

import { existsSync } from "node:fs";
import { join } from "node:path";
import { canonicalHash } from "@mark1russell7/rigor-generators";
import { writeFileAtomic } from "@procedures/fs/files";
import type { Bucket } from "../contract/bucket.js";
import { DatastoreRefusal } from "../contract/refusal.js";

/** The files for `localFiles`. */
export interface LocalFilesOptions {
  /** The names of the files in the bucket. */
  readonly names: readonly string[];
  /** The folder of the host for the copies. It must exist. */
  readonly folder: string;
}

/**
 * This function copies files of a bucket to a folder of the host, and gives the path of each copy. A file store keeps the chunks of a file,
 * and a program like DuckDB reads paths. The path has the hash of the name and the version, so the function copies a version one time.
 * It keeps the copies of the old versions: a program can read one of them at that time.
 *
 * @throws DatastoreRefusal with the code `BAD_ROWS` when the bucket has no file with a name
 */
export async function localFiles(bucket: Pick<Bucket, "stream">, { names, folder }: LocalFilesOptions): Promise<readonly string[]> {
  const paths: string[] = [];
  for (const name of names) {
    const file = await bucket.stream(name);
    if (file === undefined) throw new DatastoreRefusal("BAD_ROWS", `The bucket has no file with the name "${name}"`);
    const path = join(folder, canonicalHash([name, file.info.version]) + (/\.\w+$/.exec(name)?.[0] ?? ""));
    if (!existsSync(path)) await writeFileAtomic(path, file.chunks);
    paths.push(path);
  }
  return paths;
}
