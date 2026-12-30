/**
 * archive.list procedure
 *
 * The entries of a tar.gz, tar or zip archive: the path, the kind, the size, the mode, the time
 * and the target of a link. The list reads the archive and writes nothing. With the root of the
 * module, the archive must be in the root.
 */

import { DEFAULT_ARCHIVE_SETTINGS, formatOfFile, type ArchiveSettings } from "../../format.js";
import { inHold, placesOf, type CallContext } from "../../root.js";
import { readTarEntries } from "../../tar.js";
import { readZipDirectory, readZipLink } from "../../zip.js";
import type { ArchiveEntry, ArchiveFormat, ArchiveListInput, ArchiveListOutput } from "../../types.js";

/** The entries of an archive of a known format. `extract` uses them too. */
export async function readEntries(path: string, format: ArchiveFormat, settings: ArchiveSettings): Promise<ArchiveEntry[]> {
  if (format === "zip") {
    const entries = await readZipDirectory(path, settings.maxEntries);
    const result: ArchiveEntry[] = [];
    for (const entry of entries) {
      result.push({
        path: entry.name,
        kind: entry.kind,
        size: entry.size,
        ...(entry.mode !== undefined ? { mode: entry.mode } : {}),
        mtime: entry.mtime.toISOString(),
        ...(entry.kind === "symlink" ? { linkTarget: await readZipLink(path, entry) } : {}),
      });
    }
    return result;
  }
  const entries = await readTarEntries(path, settings);
  return entries.map((entry) => ({
    path: entry.name,
    kind: entry.kind,
    size: entry.size,
    ...(entry.mode !== null ? { mode: entry.mode } : {}),
    ...(entry.modified !== null ? { mtime: entry.modified.toISOString() } : {}),
    ...(entry.linkTarget !== null ? { linkTarget: entry.linkTarget } : {}),
  }));
}

/**
 * The entries of a tar.gz or zip archive
 */
export function archiveList(input: ArchiveListInput, settings: ArchiveSettings = DEFAULT_ARCHIVE_SETTINGS, ctx?: CallContext): Promise<ArchiveListOutput> {
  // The check of the paths and the work start in one hold of the root: it reads one archive file
  return inHold(settings.root, "shared", ["archive", "list"], ctx, () => listInRoot(input, settings));
}

/** The work of `archiveList()`, in its hold of the roots. */
async function listInRoot(input: ArchiveListInput, settings: ArchiveSettings): Promise<ArchiveListOutput> {
  const path = await (await placesOf(settings.root, ["archive", "list"])).place(input.archive);
  const format = await formatOfFile(path, input.format);
  const entries = await readEntries(path, format, { ...settings, maxBytes: Number.MAX_SAFE_INTEGER });
  return { format, entries, bytes: entries.reduce((sum, entry) => sum + (entry.kind === "file" ? entry.size : 0), 0) };
}
