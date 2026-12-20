/**
 * The search for the `ps` program of the host, with no process. The search examines the system
 * paths before the folders of the `PATH`, so a program of the same name early on the `PATH` cannot
 * replace the system `ps`. Windows has no `ps`: a `ps.exe` there is a different program, which
 * cannot give the columns of `ps.list`.
 */

import type { ProgramSpec } from "@procedures/shell/cli";

/** The `ps` of Linux (procps) and of macOS (BSD) */
export const PS: ProgramSpec = {
  name: "ps",
  env: ["PS_EXE"],
  installed: (platform) => (platform === "darwin" ? ["/bin/ps"] : ["/usr/bin/ps", "/bin/ps"]),
  install: "ps: the package procps on Linux. macOS has it.",
};
