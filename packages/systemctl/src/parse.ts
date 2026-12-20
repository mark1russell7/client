/**
 * The pure parser of the output of `systemctl`, with no process.
 */

/**
 * This function reads the output of `systemctl show`: one `Name=value` line for each property. A
 * value can have line breaks. A line that does not start with a property name is a part of the
 * last value.
 */
export function parseShow(stdout: string): Record<string, string> {
  const properties = new Map<string, string>();
  let last: string | undefined;
  for (const line of stdout.replace(/\n$/, "").split("\n")) {
    const [, name, value] = /^([A-Za-z][A-Za-z0-9]*)=(.*)$/.exec(line) ?? [];
    if (name !== undefined && value !== undefined) {
      // A unit with two commands of one kind gives the property two times
      const before = properties.get(name);
      properties.set(name, before === undefined ? value : `${before}\n${value}`);
      last = name;
    } else if (last !== undefined) {
      properties.set(last, `${properties.get(last) ?? ""}\n${line}`);
    }
  }
  return Object.fromEntries(properties);
}

/** This function gives the state word of `is-active` or `is-enabled`, or `undefined` for no word. */
export function parseStateWord(stdout: string): string | undefined {
  const word = stdout.split("\n", 1)[0]?.trim() ?? "";
  return /^[a-z][a-z-]*$/.test(word) ? word : undefined;
}
