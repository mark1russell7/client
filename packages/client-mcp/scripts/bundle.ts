/**
 * The build of the JavaScript of the package with esbuild. `tsc -b` gives only the declarations.
 * `scripts/build.ts` starts it.
 *
 * npx installs each dependency of a package, also when a program has the code of it. So the package
 * has no dependency: each file of `dist` has the code of the packages that it needs.
 *
 * - `dist/standalone.js` is the server of `procedures-mcp` in one file. It imports only Node.js.
 * - `dist/bin.js` is the start of the server. `dist/index.js`, `dist/module.js`, `dist/register.js` and
 *   `dist/lean.js` are the library. They share their code in `dist/chunks`. They import
 *   `@procedures/client`, so the host and the tools of an app use one copy of it.
 * - `dist/THIRD-PARTY-NOTICES.txt` has the license text of each package in these files.
 * - `dist/bundle.json` is the record of the bundle: the modules of this package that the bundler read, and
 *   the packages whose code is in the files. The field `client.bundle` of the manifest names it. The check
 *   of the import boundaries permits an import of a dev dependency only when the record has it.
 *
 * The build stops when a file imports another package, or when a package has no license text.
 */

import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { isBuiltin } from "node:module";
import { dirname, join, relative, resolve } from "node:path";
import { build, type BuildOptions, type Metafile } from "esbuild";

/** The one package that the library imports. An app and its host must use the same copy of it. */
export const SHARED_PACKAGE = "@procedures/client";

/** The entries of the library, by the name of their file in `dist`. */
export const LIBRARY_ENTRIES = ["index", "module", "register", "lean", "bin"] as const;

/** The entry of the server in one file. */
export const STANDALONE_ENTRY = "standalone";

/** The name of the file with the license texts. */
export const NOTICES_FILE = "THIRD-PARTY-NOTICES.txt";

/** The name of the file with the record of the bundle. */
export const RECORD_FILE = "bundle.json";

/** One package whose code is in the files. */
export interface BundledPackage {
  readonly name: string;
  readonly version: string;
  readonly license: string;
  /** The text of its license file and of its notice file. It is absent when the package has no license file. */
  readonly text?: string;
}

/** The files of one build: their modules, their packages and their sizes. */
export interface BuiltFiles {
  /** The source modules of this package that the bundler read, relative to the package. */
  readonly modules: readonly string[];
  readonly packages: readonly BundledPackage[];
  /** The bytes of each JavaScript file, by its path in the output folder. */
  readonly bytes: Readonly<Record<string, number>>;
}

const HEADER = [
  "The JavaScript files of this package have the code of the packages in this list.",
  "Each entry has the name, the version, the license and the license text of one package.",
].join("\n");

/** This function gives the folder of the package that has a file: the nearest manifest with a name and a version. */
function packageFolder(file: string): string {
  for (let folder = dirname(file); folder !== dirname(folder); folder = dirname(folder)) {
    try {
      const { name, version } = JSON.parse(readFileSync(join(folder, "package.json"), "utf8")) as { name?: unknown; version?: unknown };
      if (typeof name === "string" && typeof version === "string") return folder;
    } catch (error) {
      // A folder with no manifest is a part of the package above it
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
  }
  throw new Error(`no package has the file ${file}`);
}

/** This function reads one package: its manifest, its license file and its notice file. The Apache license asks for the text of the notice file too. */
export function readPackage(folder: string): BundledPackage {
  const { name, version, license } = JSON.parse(readFileSync(join(folder, "package.json"), "utf8")) as { name: string; version: string; license?: unknown };
  const files = readdirSync(folder).sort();
  const texts = [/^licen[cs]e(?:[.-].*)?$/i, /^notice(?:\..*)?$/i].map((name) => {
    const file = files.find((entry) => name.test(entry));
    return file === undefined ? "" : readFileSync(join(folder, file), "utf8").trim();
  });
  const [licenseText = "", notice = ""] = texts;
  return {
    name,
    version,
    license: typeof license === "string" ? license : "no license field",
    ...(licenseText === "" ? {} : { text: notice === "" ? licenseText : `${licenseText}\n\n${notice}` }),
  };
}

/** This function gives the packages whose code is in the output, without the package of `own`, in the order of their names. */
export function bundledPackages(metafiles: readonly Metafile[], root: string, own: string): BundledPackage[] {
  const folders = new Set<string>();
  for (const { outputs } of metafiles) {
    for (const { inputs } of Object.values(outputs)) {
      for (const [file, { bytesInOutput }] of Object.entries(inputs)) if (bytesInOutput > 0) folders.add(packageFolder(resolve(root, file)));
    }
  }
  folders.delete(resolve(own));
  return [...folders].map(readPackage).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : a.version < b.version ? -1 : 1));
}

/** This function gives the source modules of the package at `own` that the bundler read, relative to `own`, in the order of their names. */
export function bundledModules(metafiles: readonly Metafile[], root: string, own: string): string[] {
  const files = metafiles.flatMap(({ inputs }) => Object.keys(inputs)).map((file) => relative(own, resolve(root, file)).split("\\").join("/"));
  return [...new Set(files)].filter((file) => file.startsWith("src/")).sort();
}

/** This function writes the notices. A package with no license text is an error: its license asks for the text. */
export function noticesText(packages: readonly BundledPackage[]): string {
  const without = packages.filter(({ text }) => text === undefined).map(({ name, version }) => `${name}@${version}`);
  if (without.length > 0) throw new Error(`no license file: ${without.join(", ")}`);
  const line = "-".repeat(80);
  return `${[HEADER, ...packages.map(({ name, version, license, text }) => `${line}\n${name} ${version} (${license})\n\n${text ?? ""}`)].join("\n\n")}\n`;
}

/** This function gives the imports of the output that are not Node.js, not a file of the output and not permitted. */
export function outsideImports({ outputs }: Metafile, permitted: readonly string[] = []): string[] {
  const found = new Set<string>();
  for (const { imports } of Object.values(outputs)) {
    for (const { path, external } of imports) {
      if (external !== true || isBuiltin(path)) continue;
      if (!permitted.some((name) => path === name || path.startsWith(`${name}/`))) found.add(path);
    }
  }
  return [...found].sort();
}

/** This function builds the files of the package at `root` into the folder `out`. */
export async function bundlePackage(root: string, out: string): Promise<BuiltFiles> {
  const common = {
    absWorkingDir: root,
    outdir: out,
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node22",
    metafile: true,
    // The notices have the license texts
    legalComments: "none",
    logLevel: "warning",
    // The CommonJS packages in the files call require() for the modules of Node.js
    banner: { js: 'import { createRequire as createRequireOfBundle } from "node:module";\nconst require = createRequireOfBundle(import.meta.url);' },
  } satisfies BuildOptions;
  const entry = (name: string): string => `src/${name}.ts`;
  const library = await build({
    ...common,
    entryPoints: LIBRARY_ENTRIES.map(entry),
    splitting: true,
    chunkNames: "chunks/[name]-[hash]",
    // The start finds the server in one file at run time, so the library does not get its code
    external: [SHARED_PACKAGE, `./${STANDALONE_ENTRY}.js`],
  });
  const standalone = await build({ ...common, entryPoints: [entry(STANDALONE_ENTRY)] });
  const outside = [...outsideImports(library.metafile, [SHARED_PACKAGE, `./${STANDALONE_ENTRY}.js`]), ...outsideImports(standalone.metafile)];
  if (outside.length > 0) throw new Error(`the files import packages that npm does not install: ${outside.join(", ")}`);
  const metafiles = [library.metafile, standalone.metafile];
  const packages = bundledPackages(metafiles, root, root);
  const modules = bundledModules(metafiles, root, root);
  writeFileSync(join(out, NOTICES_FILE), noticesText(packages));
  const names = [...new Set(packages.map(({ name }) => name))];
  writeFileSync(join(out, RECORD_FILE), `${JSON.stringify({ modules, packages: names }, null, 2)}\n`);
  const outputs = Object.entries({ ...library.metafile.outputs, ...standalone.metafile.outputs });
  return { modules, packages, bytes: Object.fromEntries(outputs.map(([file, { bytes }]) => [resolve(root, file).slice(resolve(out).length + 1).split("\\").join("/"), bytes])) };
}
