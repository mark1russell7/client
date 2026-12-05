import { describe, expect, it } from "vitest";
import { MARK_HOST, hostOf, manifestProblems, repositoryManifest, type ManifestSource } from "./procedures-manifest";

const source = (key: string, pkg: string, host = MARK_HOST): ManifestSource => ({ entry: { key, path: key.split("."), dataDriven: false }, package: pkg, host });
const options = { format: "procedures.manifest/1", hashOf: (value: unknown) => String(JSON.stringify(value).length), commit: "abc" };

describe("the manifest of the repository", () => {
  it("sorts the procedures by key, and counts the procedures of each package", () => {
    const manifest = repositoryManifest([source("git.status", "@procedures/git"), source("fs.read", "@procedures/fs"), source("git.clone", "@procedures/git")], options);
    expect(manifest.format).toBe("procedures.manifest/1");
    expect(manifest.commit).toBe("abc");
    expect(manifest.procedures.map((procedure) => [procedure.key, procedure.package, procedure.host])).toEqual([
      ["fs.read", "@procedures/fs", "mark"],
      ["git.clone", "@procedures/git", "mark"],
      ["git.status", "@procedures/git", "mark"],
    ]);
    expect(manifest.packages).toEqual({ "@procedures/git": 2, "@procedures/fs": 1 });
    expect(manifestProblems(manifest, 3)).toEqual([]);
  });

  it("the gate finds a count that is not the count of the registry, a second key and an empty host", () => {
    const manifest = repositoryManifest([source("a.b", "@procedures/a"), source("a.b", "@procedures/a"), source("c.d", "@procedures/c", "")], options);
    expect(manifestProblems(manifest, 4)).toEqual([
      "the manifest has 3 procedures, and the registry has 4.",
      "the manifest has 1 keys two times.",
      "these procedures have no package or no host: c.d.",
    ]);
  });

  it("the host is mark for a procedure of the CLI or of the core, else the package", () => {
    expect(hostOf("@procedures/git", true, false)).toBe("mark");
    expect(hostOf("@procedures/client", false, true)).toBe("mark");
    expect(hostOf("@procedures/mcp-server", false, false)).toBe("@procedures/mcp-server");
  });
});
