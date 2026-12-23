/**
 * This script writes the JavaScript files of the package to `dist`: `node scripts/build.ts`. It is a file
 * of its own, because Node.js 22 does not tell a module if it is the program (`import.meta.main`).
 */

import { rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { bundlePackage } from "./bundle.ts";

const root = resolve(import.meta.dirname, "..");
const out = join(root, "dist");
// The names of the chunks have a hash, so an old chunk stays after a change
rmSync(join(out, "chunks"), { recursive: true, force: true });
await bundlePackage(root, out);
