/**
 * The small texts of a git folder that tell where its data is. They are the line of a `.git` file and the configuration file. The functions are pure. Each reader of the package gives them the text of a file.
 */

import { isAbsolute, join } from "node:path";

/** This function tells if a path is absolute, also a Windows path with a drive on another system. */
export function absolute(path: string): boolean {
  return isAbsolute(path) || /^[a-z]:[\\/]/i.test(path);
}

/** This function resolves a path from a git file: a relative path is relative to `folder`. */
export function fromFolder(folder: string, target: string): string {
  return absolute(target) ? target : join(folder, target);
}

/** This function gives the git folder that the text of a `.git` file names, or `undefined` for a text with no `gitdir:` line. `folder` is the folder of the file. */
export function gitDirFromLink(text: string, folder: string): string | undefined {
  const line = /^gitdir:[ \t]*(\S.*?)\s*$/.exec(text.split("\n", 1)[0] ?? "")?.[1];
  return line === undefined ? undefined : fromFolder(folder, line);
}

/**
 * This function gives the last value of a key in a configuration file of git, or `undefined` for no such key. The key is in a
 * section with no sub-section, for example `core` and `bare`. A key with no value has the value `true`. The function follows
 * no include: git also reads the format of a repository from this one file.
 */
export function configValue(text: string, section: string, key: string): string | undefined {
  let inside = false;
  let found: string | undefined;
  for (const raw of text.split(/\r?\n/)) {
    // A key can follow its section on the same line
    const header = /^\s*\[([^\]]*)\]/.exec(raw);
    if (header !== null) inside = header[1]?.trim().toLowerCase() === section.toLowerCase();
    const line = header === null ? raw : raw.slice(header[0].length);
    const pair = /^\s*([a-z][a-z0-9-]*)\s*(?:=\s*("[^"]*"|[^#;]*))?/i.exec(line);
    if (!inside || pair?.[1]?.toLowerCase() !== key.toLowerCase()) continue;
    found = pair[2] === undefined ? "true" : pair[2].trim().replace(/^"(.*)"$/, "$1");
  }
  return found;
}

/** This function reads a configuration value as git reads a boolean. An empty value is false. */
export const configFlag = (value: string): boolean => /^(?:true|yes|on|[1-9]\d*)$/i.test(value);
