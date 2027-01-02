/**
 * The parsed source files of the generator, kept from one manifest to the next.
 *
 * A manifest needs a TypeScript program, and each program reads the library of TypeScript and the types of Node.js.
 * The parse of these files is most of the time of a small manifest. Their text does not change between two
 * manifests, so the store gives the same parsed file again.
 *
 * The store reads the text of each file for each program, and it compares the text. So a file that a build wrote again
 * gives a new parsed file. The type checker keeps its own data for each program, and it does not change a
 * parsed file. The language service of TypeScript shares parsed files between programs in the same way.
 *
 * The store has a limit. Past the limit, the file with the oldest use goes. Thus a process for many
 * packages keeps the files that each program reads, for example the library.
 */

import ts from "typescript-api";
import type * as TS from "typescript-api";

/** The most files that a store keeps. The library of TypeScript and the types of Node.js are approximately 200 files. */
const MAX_FILES = 2_000;

/** A store of parsed files for programs with the same compiler options. */
export class SourceFileStore {
  /** The files in the order of their last use: a `Map` keeps the order of its insertions. */
  readonly #files = new Map<string, TS.SourceFile>();
  readonly #options: TS.CompilerOptions;
  readonly #limit: number;
  #parsed = 0;

  constructor(options: TS.CompilerOptions, limit: number = MAX_FILES) {
    this.#options = options;
    this.#limit = limit;
  }

  /** The number of files in the store: no more than its limit. */
  get size(): number {
    return this.#files.size;
  }

  /** The number of files that the store parsed. A file that it gives again does not count. */
  get parsed(): number {
    return this.#parsed;
  }

  /** This method gives the host of one program, with the folder that the program uses as its current folder. */
  hostIn(folder: string): TS.CompilerHost {
    const host = ts.createCompilerHost(this.#options, true);
    host.getCurrentDirectory = () => folder;
    host.getSourceFile = (name, version) => this.#read(name, host.readFile(name), version);
    return host;
  }

  #read(name: string, text: string | undefined, version: TS.ScriptTarget | TS.CreateSourceFileOptions): TS.SourceFile | undefined {
    if (text === undefined) return undefined;
    // The package.json of a folder sets the module format of its files, and the parsed file holds the format
    const format = typeof version === "object" ? version.impliedNodeFormat : undefined;
    const key = `${format} ${name}`;
    const kept = this.#files.get(key);
    const same = kept?.text === text;
    if (!same) this.#parsed += 1;
    const file = same ? kept : ts.createSourceFile(name, text, version, true);
    // The insertion makes this file the newest one
    this.#files.delete(key);
    this.#files.set(key, file);
    for (const oldest of this.#files.keys()) {
      if (this.#files.size <= this.#limit) break;
      this.#files.delete(oldest);
    }
    return file;
  }
}
