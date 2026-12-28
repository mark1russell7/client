/**
 * The code of the folder apps from the files of a host: the entry `./folder`. An import of this file registers nothing.
 *
 * `folderAppCode` gives the setting `code` of `createAppsModule`. It loads the module of an own procedure of an app from the
 * folder of the app, and gives its factory to the engine.
 *
 * - A module stays in its folder. The test is on the real paths, because a link in the folder can point out of it.
 * - A module imports only types. The SDK gives it the rest, so the client of the scope is the one documented way to the platform.
 * - A changed file loads again: the hash of its bytes is in the address of the import. Node.js keeps each loaded version.
 *
 * The module of an app is a `.ts` file, so the host needs the type stripping of Node.js (22.18 or later).
 */

import { createHash } from "node:crypto";
import { readFile, realpath } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { parse } from "es-module-lexer";
import { isInside } from "@mark1russell7/files";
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
    load: async (place, part) => {
      const folder = await realpath(await folderOf(place));
      const file = await realpath(join(folder, part.module));
      if (!isInside(folder, file)) throw new Error(`The module ${part.module} is not in the folder of the app.`);
      const source = await readFile(file, "utf8");
      const imports = runtimeImportsOf(source);
      if (imports.length > 0) throw new Error(`The module ${part.module} imports ${imports.join(", ")}. A handler module imports only types: the SDK gives it the rest.`);
      const hash = createHash("sha256").update(source).digest("hex");
      const module = (await import(/* @vite-ignore */ `${pathToFileURL(file).href}?v=${hash}`)) as Readonly<Record<string, unknown>>;
      const factory = module[part.export];
      if (typeof factory !== "function") throw new Error(`The module ${part.module} has no function ${part.export}.`);
      return factory as AppProcedureFactory;
    },
  };
}
