/**
 * The code of the folder apps from the files of a host: the entry `./folder`. An import of this file registers nothing.
 *
 * `folderAppCode` gives the setting `code` of `createAppsModule`. It loads the module of an own procedure of an app from the
 * folder of the app, and gives its factory to the engine.
 *
 * - A module stays in its folder. The test is on the real paths, because a link in the folder can point out of it.
 * - A module imports only types. The SDK gives it the rest, so the client of the scope is the one documented way to the platform.
 * - The text that the check reads is the text that runs. The import has the text in its address and does not read the file again.
 *   Thus a changed file loads again, and Node.js keeps each loaded version.
 * - A fault of the module is an `AppCodeError`, so the caller sees what the author must repair. No message has a path of the host.
 *
 * The module of an app is a `.ts` file. The host needs `stripTypeScriptTypes` of Node.js (22.13 or later). An older Node.js
 * does not load this entry. Node.js can print one warning that the function is experimental.
 */

import { readFile, realpath } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
import { join } from "node:path";
import { parse } from "es-module-lexer";
import { isInside } from "@mark1russell7/files";
import { AppCodeError } from "../engine/errors.js";
import type { AppCodeHost, AppCodePlace, AppProcedureFactory } from "../engine/scope.js";

/** The settings of `folderAppCode`. */
export interface FolderAppCodeOptions {
  /** The names of the procedures of the platform that the host opens to the code of an app. */
  readonly open: ReadonlySet<string>;
  /** This function gives the path of the folder of an app. */
  readonly folderOf: (place: AppCodePlace) => string | Promise<string>;
}

/** This function gives the specifiers that a module loads when it runs. An import of types is not one. A dynamic import with no fixed text is `import()`. */
export function runtimeImportsOf(source: string): string[] {
  return parse(source)[0].flatMap((one) => {
    if (one.type === "import-meta") return [];
    if (one.type === "dynamic") return [one.specifier ?? "import()"];
    return one.typeOnly ? [] : [one.specifier];
  });
}

/** This function tells if a path has no file. */
const isAbsent = (error: unknown): boolean => ["ENOENT", "ENOTDIR", "EISDIR"].includes(String((error as { readonly code?: unknown } | null)?.code));

/** This function gives the text of a module of an app. A link in the folder can point out of it, so the test is on the real paths. */
async function sourceOf(folder: string, module: string): Promise<string> {
  try {
    const file = await realpath(join(folder, module));
    if (!isInside(folder, file)) throw new AppCodeError(`The module ${module} is not in the folder of the app.`);
    return await readFile(file, "utf8");
  } catch (error) {
    throw isAbsent(error) ? new AppCodeError(`The app has no file ${module}.`, { cause: error }) : error;
  }
}

/** This function runs a module from its text and gives its exports. */
async function exportsOf(module: string, source: string): Promise<Readonly<Record<string, unknown>>> {
  let imports: readonly string[];
  try {
    imports = runtimeImportsOf(source);
    if (imports.length === 0) return (await import(/* @vite-ignore */ `data:text/javascript;base64,${Buffer.from(stripTypeScriptTypes(source, { sourceUrl: module })).toString("base64")}`)) as Readonly<Record<string, unknown>>;
  } catch (error) {
    throw new AppCodeError(`The module ${module} does not load (${error instanceof Error ? error.name : typeof error}).`, { cause: error });
  }
  throw new AppCodeError(`The module ${module} imports ${imports.join(", ")}. A handler module imports only types: the SDK gives it the rest.`);
}

/**
 * This function gives the host of the code of the folder apps.
 *
 * ```ts
 * createAppsModule({ store, workspaces, folders, code: folderAppCode({ open, folderOf: ({ name }) => join("apps", name) }) });
 * ```
 */
export function folderAppCode({ open, folderOf }: FolderAppCodeOptions): AppCodeHost {
  return {
    open,
    load: async (place, { module, export: name }) => {
      const factory = (await exportsOf(module, await sourceOf(await realpath(await folderOf(place)), module)))[name];
      if (typeof factory !== "function") throw new AppCodeError(`The module ${module} has no function ${name}.`);
      return factory as AppProcedureFactory;
    },
  };
}
