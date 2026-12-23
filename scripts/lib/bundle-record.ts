// The bundle of a package (rules run-time-import-of-a-dev-*). Some packages have the code of
// their packages in their built files, so npm installs nothing with them. Their packages are dev
// dependencies, and a run-time import of one of them is correct when its code is in the built files.
//
// - The package states its bundle in the field `client.bundle` of its package.json: the path of a
//   record in its build folder, for example "./dist/bundle.json".
// - The build of the package writes the record from the metafile of esbuild. Git ignores the build
//   folder, so no person writes the record, and a package with no such build has none.
// - `.dependency-cruiser.ts` reads the record. It permits an import of a dev dependency only when the
//   module and the package are in the record.

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { boundaryRules, type Rule, type WorkspacePackage } from "@mark1russell7/boundaries";
import type { Manifest } from "./workspace.ts";

/** The record of one bundle. The build writes it. */
export interface BundleRecord {
  /** The source modules of the package that the bundler read, relative to the package, for example `src/bin.ts`. */
  readonly modules: readonly string[];
  /** The names of the packages whose code is in the built files. */
  readonly packages: readonly string[];
}

const isTexts = (value: unknown): value is readonly string[] => Array.isArray(value) && value.length > 0 && value.every((item) => typeof item === "string");

/** This function gives the reasons for which npm installs a package together with the package of the manifest. */
export function installedWith(manifest: Manifest): string[] {
  const optional = (manifest["peerDependenciesMeta"] ?? {}) as Readonly<Record<string, { readonly optional?: boolean }>>;
  return [
    ...Object.keys(manifest.dependencies ?? {}).map((name) => `dependencies.${name}`),
    ...Object.keys(manifest.optionalDependencies ?? {}).map((name) => `optionalDependencies.${name}`),
    ...Object.keys(manifest.peerDependencies ?? {}).filter((name) => optional[name]?.optional !== true).map((name) => `peerDependencies.${name} (not optional)`),
  ];
}

/**
 * This function reads the bundle record of the package in `folder`. It gives undefined when the package states no bundle.
 *
 * @throws Error if the package states a bundle and has no correct record, or if npm installs a package with it.
 */
export function readBundleRecord(folder: string): BundleRecord | undefined {
  const manifest = JSON.parse(readFileSync(join(folder, "package.json"), "utf8")) as Manifest;
  const stated = (manifest["client"] as { readonly bundle?: unknown } | undefined)?.bundle;
  if (stated === undefined) return undefined;
  const name = manifest.name ?? folder;
  if (typeof stated !== "string") throw new Error(`${name}: client.bundle is not the path of a record`);
  const installed = installedWith(manifest);
  if (installed.length > 0) throw new Error(`${name} states a bundle, but npm installs packages with it: ${installed.join(", ")}`);
  const file = join(folder, stated);
  if (!existsSync(file)) throw new Error(`${name} states the bundle ${stated}, but its build wrote no such file. Start pnpm build`);
  const { modules, packages } = JSON.parse(readFileSync(file, "utf8")) as Partial<Record<keyof BundleRecord, unknown>>;
  if (!isTexts(modules) || !isTexts(packages)) throw new Error(`${name}: ${stated} has no list of modules or no list of packages`);
  return { modules, packages };
}

/** This function writes a text as a part of a RegExp source. */
const literal = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * This function gives the rules of the dev dependencies for one package with a bundle. The rules come from
 * `@mark1russell7/boundaries`, and each one becomes two rules:
 *
 * - A module that is not in the bundle imports no dev dependency.
 * - A module that is in the bundle imports only the dev dependencies whose code is in the bundle.
 */
export function bundleRules(packages: readonly WorkspacePackage[], pkg: WorkspacePackage, record: BundleRecord): Rule[] {
  const others = packages.filter((other) => other !== pkg).map(({ name }) => name);
  const modules = record.modules.map((module) => `^${literal(`${pkg.dir}/${module}`)}$`);
  const inBundle = [
    ...record.packages.map((name) => `(^|/)node_modules/${literal(name)}/`),
    ...packages.filter(({ name }) => record.packages.includes(name)).map(({ dir }) => `^${literal(dir)}/`),
  ];
  return boundaryRules([...packages], { bundled: others })
    .filter(({ name }) => name.startsWith("run-time-import-of-a-dev-"))
    .flatMap((rule) => [
      { ...rule, from: { ...rule.from, pathNot: [rule.from["pathNot"] ?? [], modules].flat() } },
      {
        ...rule,
        name: `${rule.name}-outside-its-bundle`,
        comment: `The built files of ${pkg.name} do not have the code of this package, and npm does not install it. Import only its types, or correct the bundle and start pnpm build.`,
        from: { ...rule.from, path: modules },
        to: { ...rule.to, pathNot: inBundle },
      },
    ]) as Rule[];
}
