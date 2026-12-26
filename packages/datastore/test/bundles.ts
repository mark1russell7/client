/** What an entry of the package loads in a browser, and its size. */

import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { build, type BuildOptions } from "esbuild";

const PACKAGE = fileURLToPath(new URL("..", import.meta.url));

const bundle = (entry: string, options: BuildOptions): ReturnType<typeof build> =>
  build({ absWorkingDir: PACKAGE, entryPoints: [entry], bundle: true, write: false, metafile: true, platform: "browser", format: "esm", ...options });

/** This function gives the files and the packages that an entry loads in a browser. Each package stays outside of the bundle. */
export async function loadsOf(entry: string): Promise<{ readonly files: string[]; readonly packages: string[] }> {
  const { metafile } = await bundle(entry, { packages: "external" });
  const [output] = Object.values(metafile!.outputs);
  return {
    files: Object.keys(metafile!.inputs).sort(),
    packages: [...new Set(output!.imports.filter(({ external }) => external === true).map(({ path }) => path))].sort(),
  };
}

/** This function gives the bytes of an entry with each package that it loads, minified and compressed with gzip. A `node:` import stops the build. */
export async function gzipBytesOf(entry: string): Promise<number> {
  const { outputFiles } = await bundle(entry, { minify: true });
  return gzipSync(outputFiles![0]!.contents).length;
}
