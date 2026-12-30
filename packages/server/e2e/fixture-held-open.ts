// A preload of the lifecycle test (`lifecycle.e2e.test.ts`), for `node --import`. It makes the open of
// one kind of file slow, as a slow file system does, and the test tells when the open can go on.
// The open of a file with the end `.held` writes the file `<path>.opened`. Then it waits until the
// file `<path>.release` exists. Each other open does not change.
import { existsSync, writeFileSync } from "node:fs";
import promises from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
import { setTimeout as pause } from "node:timers/promises";

const open = promises.open;

promises.open = async (path, flags, mode) => {
  const name = String(path);
  if (name.endsWith(".held")) {
    writeFileSync(`${name}.opened`, "");
    while (!existsSync(`${name}.release`)) await pause(20);
  }
  return open(path, flags, mode);
};
// The named imports of `node:fs/promises` get the new function too
syncBuiltinESMExports();
