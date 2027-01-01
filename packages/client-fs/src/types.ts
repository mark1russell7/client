/**
 * Type definitions for client-fs procedures
 *
 * Each input is a strict object: a field that the procedure does not know gives `VALIDATION_ERROR` with the name of
 * the field. Thus a wrong name (`overwite`) does not become a call without the option.
 */

import type { Stats } from "node:fs";
import * as z from "zod";
import { COPY_DEFAULTS, GLOB_DEFAULTS, MKDIR_DEFAULTS, MOVE_DEFAULTS, READ_DEFAULTS, READDIR_DEFAULTS, RM_DEFAULTS, WRITE_DEFAULTS } from "./defaults.js";

// =============================================================================
// read Types - Read file contents
// =============================================================================

export const ReadInputSchema: z.ZodObject<{
  path: z.ZodString;
  encoding: z.ZodDefault<z.ZodOptional<z.ZodString>>;
  offset: z.ZodOptional<z.ZodNumber>;
  length: z.ZodOptional<z.ZodNumber>;
  maxBytes: z.ZodOptional<z.ZodNumber>;
  allowMissing: z.ZodOptional<z.ZodBoolean>;
}, z.core.$strict> = z.strictObject({
  /** Path to file to read */
  path: z.string().describe("Path to file to read"),
  /** File encoding (default: utf8) */
  encoding: z.string().optional().default(READ_DEFAULTS.encoding).describe("File encoding (default: utf8)"),
  /** The first byte of the part to read. The default is 0. A part of a text can cut a character of more than one byte. */
  offset: z.number().int().min(0).optional().describe("The first byte of the part to read (default 0)"),
  /** The count of bytes of the part to read. Without it, the part goes to the end of the file. */
  length: z.number().int().min(0).optional().describe("The count of bytes to read (default: to the end of the file)"),
  /** The largest count of bytes that the read loads. The default is 16 MiB. A larger part gives the error `ERR_FS_FILE_TOO_LARGE`. */
  maxBytes: z.number().int().min(0).optional().describe("The largest count of bytes to load (default 16 MiB). A larger part fails with ERR_FS_FILE_TOO_LARGE"),
  /** With `true`, a file that does not exist gives `content: null` and `stats: null`. Without it, the read fails with `ENOENT`. */
  allowMissing: z.boolean().optional().describe("Give content null and stats null for a file that does not exist (default: the error ENOENT)"),
});

export type ReadInput = z.infer<typeof ReadInputSchema>;

export interface ReadOutput {
  /** File content */
  content: string;
  /** File path, as the input gives it. With a root, it is the absolute path. */
  path: string;
  /** The stats of the open file, so they belong to the content */
  stats: StatOutput;
}

/** The output of `fs.read` with `allowMissing` for a file that does not exist. */
export interface MissingFileOutput {
  /** File path */
  path: string;
  content: null;
  stats: null;
}

// =============================================================================
// write Types - Write content to file
// =============================================================================

export const WriteInputSchema: z.ZodObject<{
  path: z.ZodString;
  content: z.ZodString;
  encoding: z.ZodDefault<z.ZodOptional<z.ZodString>>;
  mode: z.ZodDefault<z.ZodOptional<z.ZodEnum<{ write: "write"; append: "append"; create: "create" }>>>;
}, z.core.$strict> = z.strictObject({
  /** Path to file to write */
  path: z.string().describe("Path to file to write"),
  /** Content to write */
  content: z.string().describe("Content to write"),
  /** File encoding (default: utf8) */
  encoding: z.string().optional().default(WRITE_DEFAULTS.encoding).describe("File encoding (default: utf8)"),
  /** Write mode: write (replace the file in one step), append, or create (an existing file is the error EEXIST). The default is write. */
  mode: z
    .enum(["write", "append", "create"])
    .optional()
    .default(WRITE_DEFAULTS.mode)
    .describe("Write mode: write (replace the file), append, or create (fail with EEXIST when the file exists) (default: write)"),
});

export type WriteInput = z.infer<typeof WriteInputSchema>;

export interface WriteOutput {
  /** File path that was written */
  path: string;
  /** The count of bytes that the call wrote to the file */
  bytesWritten: number;
}

/** @deprecated The package has no procedure with this shape. Use the types of `fs.stat`. */
export const FileTypeInputSchema : z.ZodObject<{
  path: z.ZodString;
}, z.core.$strict> = z.strictObject({
  /** Path to check */
  path: z.string().describe("Path to check"),
});

/** @deprecated The package has no procedure with this shape. Use the types of `fs.stat`. */
export type FileTypeInput = z.infer<typeof FileTypeInputSchema>;
/** @deprecated The package has no procedure with this shape. Use the types of `fs.stat`. */
export interface FileTypeOutput {
  /** Path that was checked */
  path : string;
  /** Type if exists: file, directory, or other */
  type : FileType;
  stats : Stats
}


// =============================================================================
// exists Types - Check if file or directory exists
// =============================================================================

export const ExistsInputSchema: z.ZodObject<{
  path: z.ZodString;
}, z.core.$strict> = z.strictObject({
  /** Path to check */
  path: z.string().describe("Path to check"),
});

export type ExistsInput = z.infer<typeof ExistsInputSchema>;
export const FileType = {
  File: "file",
  Directory: "directory",
  Other: "other",
} as const;

/** This type is the union of the values of `FileType`. */
export type FileType = (typeof FileType)[keyof typeof FileType];

export type ExistsOutput = {exists : false} | {exists : true, stats : StatOutput};

// =============================================================================
// mkdir Types - Create directory
// =============================================================================

export const MkdirInputSchema: z.ZodObject<{
  path: z.ZodString;
  recursive: z.ZodDefault<z.ZodOptional<z.ZodBoolean>>;
}, z.core.$strict> = z.strictObject({
  /** Path of directory to create */
  path: z.string().describe("Path of directory to create"),
  /** Create parent directories if needed (default: true) */
  recursive: z.boolean().optional().default(MKDIR_DEFAULTS.recursive).describe("Create parent directories if needed (default: true)"),
});

export type MkdirInput = z.infer<typeof MkdirInputSchema>;

export interface MkdirOutput {
  /** Path that was created */
  path: string;
  /** Whether the directory was created (false if already existed) */
  created: boolean;
}

// =============================================================================
// rm Types - Remove file or directory
// =============================================================================

export const RmInputSchema: z.ZodObject<{
  path: z.ZodString;
  recursive: z.ZodDefault<z.ZodOptional<z.ZodBoolean>>;
  force: z.ZodDefault<z.ZodOptional<z.ZodBoolean>>;
}, z.core.$strict> = z.strictObject({
  /** Path to remove */
  path: z.string().describe("Path to remove"),
  /** Remove directories and contents recursively (default: false) */
  recursive: z.boolean().optional().default(RM_DEFAULTS.recursive).describe("Remove directories and contents recursively (default: false)"),
  /** Ignore errors if path doesn't exist (default: false) */
  force: z.boolean().optional().default(RM_DEFAULTS.force).describe("Ignore errors if path doesn't exist (default: false)"),
});

export type RmInput = z.infer<typeof RmInputSchema>;

export interface RmOutput {
  /** Path that was removed */
  path: string;
  /** Whether something was removed (false if didn't exist with force=true) */
  removed: boolean;
}

// =============================================================================
// readdir Types - Read directory contents
// =============================================================================

export const ReaddirInputSchema: z.ZodObject<{
  path: z.ZodString;
  recursive: z.ZodDefault<z.ZodOptional<z.ZodBoolean>>;
  includeStats: z.ZodDefault<z.ZodOptional<z.ZodBoolean>>;
  maxEntries: z.ZodOptional<z.ZodNumber>;
}, z.core.$strict> = z.strictObject({
  /** Path of directory to read */
  path: z.string().describe("Path of directory to read"),
  /** Read subdirectories recursively (default: false) */
  recursive: z.boolean().optional().default(READDIR_DEFAULTS.recursive).describe("Read subdirectories recursively (default: false)"),
  /** Include file stats with each entry (default: false) */
  includeStats: z.boolean().optional().default(READDIR_DEFAULTS.includeStats).describe("Include file stats with each entry (default: false)"),
  /** The most entries of the answer. More fail with `ERR_FS_TOO_MANY_ENTRIES`. */
  maxEntries: z.number().int().min(0).optional().describe("The most entries of the answer. More fail with ERR_FS_TOO_MANY_ENTRIES (default: the limit of the host)"),
});

export type ReaddirInput = z.infer<typeof ReaddirInputSchema>;

export interface ReaddirEntry {
  /** Entry name */
  name: string;
  /** Full path */
  path: string;
  /** Type of the entry: file, directory, or other. A symlink has the type other. This is deprecated: a later release gives it the type symlink. */
  type: FileType;
  /**
   * The stats, with `includeStats`. For a symlink, they are the stats of its target. An entry has none when the system does
   * not give them: a symlink with no target, an entry that went away, a refused access, or an entry outside the root.
   */
  stats?: StatOutput | undefined;
}

export interface ReaddirOutput {
  /** Directory path */
  path: string;
  /** Directory entries, sorted by name in each directory. A directory comes before its own entries. */
  entries: ReaddirEntry[];
}

// =============================================================================
// stat Types - Get file or directory stats
// =============================================================================

export const StatInputSchema: z.ZodObject<{
  path: z.ZodString;
}, z.core.$strict> = z.strictObject({
  /** Path to get stats for */
  path: z.string().describe("Path to get stats for"),
});

export type StatInput = z.infer<typeof StatInputSchema>;

export interface StatOutput {
  /** Path */
  path: string;
  /** Type: file, directory, or other */
  type: FileType;
  /** Size in bytes */
  size: number;
  /** Last modified time (ISO string) */
  mtime: string;
  /** Time of the last status change: content, mode, owner or links (ISO string). It is not the creation time. */
  ctime: string;
  /** Last access time (ISO string) */
  atime: string;
  /** Unix mode/permissions */
  mode: number;
}

// =============================================================================
// copy Types - Copy file or directory
// =============================================================================

export const CopyInputSchema: z.ZodObject<{
  src: z.ZodString;
  dest: z.ZodString;
  recursive: z.ZodDefault<z.ZodOptional<z.ZodBoolean>>;
  overwrite: z.ZodDefault<z.ZodOptional<z.ZodBoolean>>;
}, z.core.$strict> = z.strictObject({
  /** Source path */
  src: z.string().describe("Source path"),
  /** Destination path */
  dest: z.string().describe("Destination path"),
  /** Copy directories recursively (default: true) */
  recursive: z.boolean().optional().default(COPY_DEFAULTS.recursive).describe("Copy directories recursively (default: true)"),
  /** Replace an existing destination as a whole (default: false). Without it, an existing destination is an error. */
  overwrite: z
    .boolean()
    .optional()
    .default(COPY_DEFAULTS.overwrite)
    .describe(
      "Replace an existing destination as a whole (default: false). A folder replaces a folder: the files that are only in the old folder are removed. Without it, an existing destination is an error (EEXIST), and the copy changes nothing.",
    ),
});

export type CopyInput = z.infer<typeof CopyInputSchema>;

export interface CopyOutput {
  /** Source path */
  src: string;
  /** Destination path */
  dest: string;
}

// =============================================================================
// move Types - Move or rename file/directory
// =============================================================================

export const MoveInputSchema: z.ZodObject<{
  src: z.ZodString;
  dest: z.ZodString;
  overwrite: z.ZodDefault<z.ZodOptional<z.ZodBoolean>>;
}, z.core.$strict> = z.strictObject({
  /** Source path */
  src: z.string().describe("Source path"),
  /** Destination path */
  dest: z.string().describe("Destination path"),
  /** Replace an existing destination as a whole (default: false). Without it, an existing destination is an error. */
  overwrite: z
    .boolean()
    .optional()
    .default(MOVE_DEFAULTS.overwrite)
    .describe(
      "Replace an existing destination as a whole (default: false). A folder replaces a folder: the files that are only in the old folder are removed. Without it, an existing destination is an error (EEXIST), and the move changes nothing.",
    ),
});

export type MoveInput = z.infer<typeof MoveInputSchema>;

export interface MoveOutput {
  /** Source path (original) */
  src: string;
  /** Destination path (new location) */
  dest: string;
}

// =============================================================================
// glob Types - Find files matching glob pattern
// =============================================================================

export const GlobInputSchema: z.ZodObject<{
  pattern: z.ZodString;
  cwd: z.ZodOptional<z.ZodString>;
  absolute: z.ZodDefault<z.ZodOptional<z.ZodBoolean>>;
  dot: z.ZodDefault<z.ZodOptional<z.ZodBoolean>>;
  ignore: z.ZodOptional<z.ZodArray<z.ZodString>>;
  maxEntries: z.ZodOptional<z.ZodNumber>;
}, z.core.$strict> = z.strictObject({
  /** Glob pattern to match */
  pattern: z.string().describe("Glob pattern to match"),
  /** Working directory (default: process.cwd()) */
  cwd: z.string().optional().describe("Working directory (default: process.cwd())"),
  /** Return absolute paths (default: false) */
  absolute: z.boolean().optional().default(GLOB_DEFAULTS.absolute).describe("Return absolute paths (default: false)"),
  /** Include dotfiles (default: false) */
  dot: z.boolean().optional().default(GLOB_DEFAULTS.dot).describe("Include dotfiles (default: false)"),
  /** Glob patterns of the paths to leave out. The search does not enter the folders that they match. */
  ignore: z.array(z.string()).optional().describe("Glob patterns of the paths to leave out. The search does not enter the folders that they match."),
  /** The most entries of the answer. More fail with `ERR_FS_TOO_MANY_ENTRIES`. */
  maxEntries: z.number().int().min(0).optional().describe("The most entries of the answer. More fail with ERR_FS_TOO_MANY_ENTRIES (default: the limit of the host)"),
});

export type GlobInput = z.infer<typeof GlobInputSchema>;

export interface GlobOutput {
  /** Glob pattern used */
  pattern: string;
  /** Matching paths, sorted: relative to `cwd` with "/" separators, or absolute with `absolute: true` */
  matches: string[];
  /** The folders that the system did not let the search read, and the links whose target is below such a folder, in the form of the matches. It is absent when the search saw each place. */
  skipped?: string[] | undefined;
}

// =============================================================================
// read.json Types - Read and parse JSON file
// =============================================================================

export const ReadJsonInputSchema: z.ZodObject<{
  path: z.ZodString;
  maxBytes: z.ZodOptional<z.ZodNumber>;
  allowMissing: z.ZodOptional<z.ZodBoolean>;
}, z.core.$strict> = z.strictObject({
  /** Path to JSON file */
  path: z.string().describe("Path to JSON file"),
  /** The largest count of bytes that the read loads. The default is 16 MiB. A larger file gives the error `ERR_FS_FILE_TOO_LARGE`. */
  maxBytes: z.number().int().min(0).optional().describe("The largest count of bytes to load (default 16 MiB). A larger file fails with ERR_FS_FILE_TOO_LARGE"),
  /** With `true`, a file that does not exist gives `data: null` and `stats: null`. Without it, the read fails with `ENOENT`. */
  allowMissing: z.boolean().optional().describe("Give data null and stats null for a file that does not exist (default: the error ENOENT)"),
});

export type ReadJsonInput = z.infer<typeof ReadJsonInputSchema>;

export interface ReadJsonOutput {
  /** File path */
  path: string;
  /** Parsed JSON data */
  data: unknown;
  stats : StatOutput
}

/** The output of `fs.read.json` with `allowMissing` for a file that does not exist. A file with the JSON `null` has stats. */
export interface MissingJsonOutput {
  /** File path */
  path: string;
  data: null;
  stats: null;
}

// =============================================================================
// Output schemas (roadmap 2.1)
// =============================================================================

// Loose objects: a field that a schema does not name stays in the result (a strict schema would
// remove it when the output is validated).

const fileType = z.enum(FileType).describe("file, directory or other");

export const StatOutputSchema: z.ZodType<StatOutput> = z.looseObject({
  path: z.string().describe("The path"),
  type: fileType,
  size: z.number().describe("The size, in bytes"),
  mtime: z.string().describe("The time of the last change (ISO 8601)"),
  ctime: z.string().describe("The time of the last status change (ISO 8601)"),
  atime: z.string().describe("The time of the last access (ISO 8601)"),
  mode: z.number().describe("The mode bits (type and permissions)"),
});

export const ReadOutputSchema: z.ZodType<ReadOutput | MissingFileOutput> = z.union([
  z.looseObject({
    content: z.string().describe("The content of the file"),
    path: z.string().describe("The path of the file"),
    stats: StatOutputSchema.describe("The stats of the file"),
  }),
  z.looseObject({
    content: z.null().describe("The file does not exist (only with allowMissing)"),
    path: z.string().describe("The path of the file"),
    stats: z.null().describe("The file does not exist"),
  }),
]);

export const WriteOutputSchema: z.ZodType<WriteOutput> = z.looseObject({
  path: z.string().describe("The path of the file"),
  bytesWritten: z.number().describe("The number of bytes written"),
});

export const ExistsOutputSchema: z.ZodType<ExistsOutput> = z.union([
  z.looseObject({ exists: z.literal(false).describe("The path does not exist") }),
  z.looseObject({
    exists: z.literal(true).describe("The path exists"),
    stats: StatOutputSchema.describe("The stats of the path"),
  }),
]);

export const MkdirOutputSchema: z.ZodType<MkdirOutput> = z.looseObject({
  path: z.string().describe("The path of the folder"),
  created: z.boolean().describe("False when the folder existed already"),
});

export const RmOutputSchema: z.ZodType<RmOutput> = z.looseObject({
  path: z.string().describe("The path"),
  removed: z.boolean().describe("False when the path did not exist (with force)"),
});

export const ReaddirOutputSchema: z.ZodType<ReaddirOutput> = z.looseObject({
  path: z.string().describe("The path of the folder"),
  entries: z
    .array(
      z.looseObject({
        name: z.string().describe("The name of the entry"),
        path: z.string().describe("The full path of the entry"),
        type: fileType,
        stats: StatOutputSchema.optional().describe("The stats, with includeStats"),
      })
    )
    .describe("The entries of the folder, sorted by name in each folder"),
});

export const CopyOutputSchema: z.ZodType<CopyOutput> = z.looseObject({
  src: z.string().describe("The source path"),
  dest: z.string().describe("The destination path"),
});

export const MoveOutputSchema: z.ZodType<MoveOutput> = z.looseObject({
  src: z.string().describe("The old path"),
  dest: z.string().describe("The new path"),
});

export const GlobOutputSchema: z.ZodType<GlobOutput> = z.looseObject({
  pattern: z.string().describe("The glob pattern"),
  matches: z
    .array(z.string())
    .describe('The matching paths, sorted: relative to cwd with "/" separators, or absolute with absolute: true'),
  skipped: z
    .array(z.string())
    .optional()
    .describe("The folders that the system did not let the search read, and the links whose target is below such a folder, in the form of the matches. Absent when the search saw each place."),
});

export const ReadJsonOutputSchema: z.ZodType<ReadJsonOutput | MissingJsonOutput> = z.union([
  z.looseObject({
    path: z.string().describe("The path of the file"),
    data: z.unknown().describe("The parsed JSON value"),
    stats: StatOutputSchema.describe("The stats of the file"),
  }),
  z.looseObject({
    path: z.string().describe("The path of the file"),
    data: z.null().describe("The file does not exist (only with allowMissing)"),
    stats: z.null().describe("The file does not exist"),
  }),
]);


// =============================================================================
// fs.write.json, fs.hash, fs.temp and fs.watch (roadmap R44)
// =============================================================================

export interface FsWriteJsonInput {
  /** The path of the file */
  path: string;
  /** The value to write (required: null writes null) */
  value: unknown;
  /** The spaces of the indent (default 2) */
  indent?: number | undefined;
  /** `write` replaces the file (the default). With `create`, an existing file is the error `EEXIST`. */
  mode?: "write" | "create" | undefined;
}

export interface FsWriteJsonOutput {
  path: string;
  bytesWritten: number;
}

export const FsWriteJsonInputSchema: z.ZodType<FsWriteJsonInput> = z.strictObject({
  path: z.string().describe("The path of the file"),
  value: z.unknown().describe("The value to write as JSON"),
  indent: z.number().int().min(0).max(10).optional().describe("The spaces of the indent (default 2)"),
  mode: z.enum(["write", "create"]).optional().describe("write replaces the file, create fails with EEXIST when the file exists (default: write)"),
});

export const FsWriteJsonOutputSchema: z.ZodType<FsWriteJsonOutput> = z.looseObject({
  path: z.string().describe("The path of the file"),
  bytesWritten: z.number().describe("The bytes of the file"),
});

/** The algorithms of `fs.hash`. The first one is the default. */
const HASH_ALGORITHMS = ["sha256", "sha512", "sha1", "md5"] as const;

export type HashAlgorithm = (typeof HASH_ALGORITHMS)[number];

export interface FsHashInput {
  path: string;
  /** The algorithm (default sha256) */
  algorithm?: HashAlgorithm | undefined;
  /** The most bytes of the file. More fail with `ERR_FS_FILE_TOO_LARGE`. */
  maxBytes?: number | undefined;
}

export interface FsHashOutput {
  path: string;
  algorithm: HashAlgorithm;
  /** The hash, as hexadecimal text */
  hash: string;
  /** The bytes of the file */
  size: number;
}

export const FsHashInputSchema: z.ZodType<FsHashInput> = z.strictObject({
  path: z.string().describe("The path of the file"),
  algorithm: z.enum(HASH_ALGORITHMS).optional().describe("The algorithm (default sha256)"),
  maxBytes: z.number().int().min(0).optional().describe("The most bytes of the file. More fail with ERR_FS_FILE_TOO_LARGE (default: the limit of the host)"),
});

export const FsHashOutputSchema: z.ZodType<FsHashOutput> = z.looseObject({
  path: z.string().describe("The path of the file"),
  algorithm: z.enum(HASH_ALGORITHMS).describe("The algorithm"),
  hash: z.string().describe("The hash, as hexadecimal text"),
  size: z.number().describe("The bytes of the file"),
});

export interface FsTempInput {
  /** The start of the name of the folder (default "procedures-") */
  prefix?: string | undefined;
}

export interface FsTempOutput {
  /** The path of the new folder */
  path: string;
}

export const FsTempInputSchema: z.ZodType<FsTempInput> = z.strictObject({
  prefix: z
    .string()
    .regex(/^[A-Za-z0-9._-]{0,40}$/, "letters, digits, dot, underscore and hyphen only")
    .optional()
    .describe('The start of the name of the folder (default "procedures-")'),
});

export const FsTempOutputSchema: z.ZodType<FsTempOutput> = z.looseObject({
  path: z.string().describe("The path of the new folder"),
});

export interface FsWatchInput {
  /** The file or folder to watch */
  path: string;
  /** Also the changes in the subfolders */
  recursive?: boolean | undefined;
}

/** One change: an item of the stream of fs.watch. */
export interface FsWatchOutput {
  /** "rename" for a file that appears or goes away, "change" for a change of its content */
  event: "rename" | "change";
  /** The name of the file, relative to the path, when the platform gives it */
  filename: string | null;
}

export const FsWatchInputSchema: z.ZodType<FsWatchInput> = z.strictObject({
  path: z.string().describe("The file or folder to watch"),
  recursive: z.boolean().optional().describe("Also the changes in the subfolders"),
});

export const FsWatchOutputSchema: z.ZodType<FsWatchOutput> = z.looseObject({
  event: z.enum(["rename", "change"]).describe('"rename" for a file that appears or goes away, "change" for its content'),
  filename: z.string().nullable().describe("The name of the file, relative to the path, when the platform gives it"),
});
