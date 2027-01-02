/**
 * An estimate of the work of a regular expression. A pattern of a caller can make the engine of JavaScript
 * try an exponential count of ways, and nothing stops a pattern that runs. So the check does not run a
 * pattern of an untrusted schema when its estimate is too high.
 */

/** One open group: the parts of its content that can match in more than one way. */
interface Group {
  varies: boolean;
}

/** The largest estimate that the check runs: approximately 0.1 s. */
const MAX_PATTERN_STEPS = 10_000_000;

/**
 * True when a pattern can take more than approximately 0.1 s on a text of this length. The estimate is an upper
 * bound: a repeat of a part that varies counts as exponential, and each other repeat multiplies by the length.
 */
export function isCostlyPattern(source: string, length: number): boolean {
  const groups: Group[] = [{ varies: false }];
  let nested = false;
  let repeats = 1;
  let choices = 0;
  let last: Group = { varies: false };
  for (let index = 0; index < source.length; ) {
    const char = source[index]!;
    if (char === "(") {
      groups.push({ varies: false });
      index += /^\(\?(?:[:=!]|<[=!]|<[^>]*>)/.exec(source.slice(index))?.[0].length ?? 1;
      continue;
    }
    if (char === "|") {
      groups.at(-1)!.varies = true;
      choices += 1;
      index += 1;
      continue;
    }
    if (char === ")") {
      if (groups.length > 1) last = groups.pop()!;
      if (last.varies) groups.at(-1)!.varies = true;
      index += 1;
    } else {
      last = { varies: false };
      index += char === "\\" ? 2 : char === "[" ? classLength(source, index) : 1;
    }
    const quantifier = /^(?:[*+?]|\{(\d+)(,(\d*))?\})\??/.exec(source.slice(index, index + 24));
    if (!quantifier) continue;
    index += quantifier[0].length;
    const sign = quantifier[0][0];
    const fixed = sign === "{" && (quantifier[2] === undefined || quantifier[3] === quantifier[1]);
    const once = sign === "?" || quantifier[0].startsWith("{0,1}");
    if (last.varies && !once && Number(quantifier[3] ?? quantifier[1] ?? 2) !== 1) nested = true;
    if (fixed) continue;
    if (once) choices += 1;
    else repeats += 1;
    groups.at(-1)!.varies = true;
  }
  const steps = nested ? 2 ** length : Math.max(1, length) ** repeats * 2 ** choices;
  return steps > MAX_PATTERN_STEPS;
}

/** The length of the character class that starts at an index. */
function classLength(source: string, start: number): number {
  let index = start + 1;
  while (index < source.length && source[index] !== "]") index += source[index] === "\\" ? 2 : 1;
  return index + 1 - start;
}
