import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { onTestFinished } from "vitest";

/** This function makes an empty folder for one test. The folder goes at the end of the test. */
export function scratch(): string {
  const folder = mkdtempSync(join(tmpdir(), "browser-test-"));
  onTestFinished(() => rmSync(folder, { recursive: true, force: true }));
  return folder;
}
