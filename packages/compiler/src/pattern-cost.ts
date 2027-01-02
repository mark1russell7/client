/**
 * The count of the steps that a regular expression can take on a text. A pattern of a caller can make the engine
 * of JavaScript try an exponential count of ways, and nothing stops a pattern that runs. So the check counts the
 * ways first, and it does not run a pattern of an untrusted schema when the count is too high.
 *
 * The count does not try each way. At each index of the text, it holds the number of the ways that come there, and
 * all these ways go on as one. So the count of an exponential pattern ends after a small number of its own steps.
 */

/** The number of the ways that come to each index of the text. */
type Ways = Map<number, number>;

/** One part of a pattern: it takes the ways before the part, and gives the ways after it. */
type Part = (before: Ways) => Ways;

/** The largest count of steps that the check runs for one text. */
export const MAX_PATTERN_STEPS = 1_000_000;

/** The reason to stop the count: the steps are over the limit, or the count does not know a part of the pattern. */
class NoCount extends Error {}

/** An escape that matches one character. A back reference is not one. */
const ESCAPE = /\\(?:[pP]\{[^}]{0,80}\}|u[dD][89abAB][\da-fA-F]{2}\\u[dD][c-fC-F][\da-fA-F]{2}|u\{[\da-fA-F]{1,8}\}|u[\da-fA-F]{4}|x[\da-fA-F]{2}|c[A-Za-z]|[^1-9k])/suy;
const QUANTIFIER = /(?:([*+?])|\{(\d+)(,(\d*))?\})\??/y;
const CLASS = /\[(?:\\.|[^\]\\])*\]/suy;
const GROUP = /\((?:\?(?:[:=!]|<[^>=!]*>))?/y;

/** This class reads a pattern and counts its ways on one text. */
class WayCounter {
  steps = 0;
  private index = 0;
  private readonly source: string;
  private readonly characters: readonly string[];
  private readonly limit: number;

  constructor(source: string, text: string, limit: number) {
    this.source = source;
    this.limit = limit;
    this.characters = Array.from(text);
  }

  /** This method counts the steps of a search from each index of the text. */
  count(): void {
    // The count reads the pattern for each text
    this.spend(this.source.length);
    const pattern = this.choice();
    if (this.index < this.source.length) throw new NoCount();
    const starts: Ways = new Map();
    for (let index = 0; index <= this.characters.length; index++) starts.set(index, 1);
    this.spend(starts.size);
    pattern(starts);
  }

  private spend(steps: number): void {
    this.steps += steps;
    if (this.steps > this.limit) throw new NoCount();
  }

  /** The text that an expression matches at the index of the pattern. The index goes after it. */
  private take(expression: RegExp): RegExpExecArray | undefined {
    expression.lastIndex = this.index;
    const match = expression.exec(this.source);
    if (match) this.index += match[0].length;
    return match ?? undefined;
  }

  /** The branches of a group, or of the full pattern. */
  private choice(): Part {
    const branches = [this.sequence()];
    while (this.source[this.index] === "|") {
      this.index += 1;
      branches.push(this.sequence());
    }
    if (branches.length === 1) return branches[0]!;
    return (before) => {
      const after: Ways = new Map();
      for (const branch of branches) addWays(after, branch(before));
      return after;
    };
  }

  private sequence(): Part {
    const parts: Part[] = [];
    while (this.index < this.source.length && this.source[this.index] !== "|" && this.source[this.index] !== ")") parts.push(this.repeated(this.single()));
    return (before) => {
      let ways = before;
      for (const part of parts) {
        if (ways.size === 0) break;
        ways = part(ways);
      }
      return ways;
    };
  }

  /** One part with no quantifier: a group, an assertion or one character. */
  private single(): Part {
    const char = this.source[this.index]!;
    if (char === "(") return this.group();
    if (char === "^" || char === "$") {
      this.index += 1;
      const place = char === "^" ? 0 : this.characters.length;
      return (before) => (before.has(place) ? new Map([[place, before.get(place)!]]) : new Map());
    }
    if (char === "\\" && /[bB]/.test(this.source[this.index + 1] ?? "")) {
      this.index += 2;
      return (before) => before;
    }
    if (char === "\\" || char === "[") {
      const text = this.take(char === "[" ? CLASS : ESCAPE)?.[0];
      // A back reference matches a text of any length, and the count does not know it
      if (text === undefined) throw new NoCount();
      const expression = oneCharacter(text);
      return this.character((value) => expression.test(value));
    }
    const literal = String.fromCodePoint(this.source.codePointAt(this.index)!);
    this.index += literal.length;
    return this.character(literal === "." ? (value) => !/[\n\r\u2028\u2029]/.test(value) : (value) => value === literal);
  }

  private group(): Part {
    const open = this.take(GROUP)![0];
    // A part that looks back, or a group with flags of its own
    if (open === "(" && this.source[this.index] === "?") throw new NoCount();
    const body = this.choice();
    if (this.source[this.index] !== ")") throw new NoCount();
    this.index += 1;
    if (open !== "(?=" && open !== "(?!") return body;
    return (before) => {
      // A part that looks ahead takes steps, and it takes no text
      body(before);
      return before;
    };
  }

  private character(matches: (value: string) => boolean): Part {
    const known = new Map<string, boolean>();
    return (before) => {
      const after: Ways = new Map();
      for (const [index, ways] of before) {
        this.spend(ways);
        const value = this.characters[index];
        if (value === undefined) continue;
        let match = known.get(value);
        if (match === undefined) known.set(value, (match = matches(value)));
        if (match) after.set(index + 1, ways);
      }
      return after;
    };
  }

  /** A part with the quantifier that comes after it. */
  private repeated(part: Part): Part {
    const quantifier = this.take(QUANTIFIER);
    if (!quantifier) return part;
    const [, sign, from, comma, to] = quantifier;
    const least = sign === undefined ? Number(from) : sign === "+" ? 1 : 0;
    const most = sign === "?" ? 1 : sign !== undefined || to === "" ? Number.POSITIVE_INFINITY : comma === undefined ? least : Number(to);
    return (before) => {
      let ways = before;
      for (let count = 0; count < least && ways.size > 0; count++) {
        this.spend(1);
        ways = part(ways);
      }
      return most === Number.POSITIVE_INFINITY ? this.untilEnd(part, ways) : this.upTo(part, ways, most - least);
    };
  }

  /** A repeat with no largest count. All ways that come to one index go on as one. */
  private untilEnd(part: Part, before: Ways): Ways {
    const all = new Map(before);
    let end = Math.max(...bounds(before));
    for (let index = Math.min(...bounds(before)); index <= end; index++) {
      const ways = all.get(index);
      if (ways === undefined) continue;
      const after = this.onward(part, index, ways);
      addWays(all, after);
      end = Math.max(end, ...bounds(after));
    }
    return all;
  }

  private upTo(part: Part, before: Ways, count: number): Ways {
    const all = new Map(before);
    let ways = before;
    for (let done = 0; done < count && ways.size > 0; done++) {
      const next: Ways = new Map();
      for (const [index, value] of ways) addWays(next, this.onward(part, index, value));
      addWays(all, next);
      ways = next;
    }
    return all;
  }

  /** One more repeat from an index. The engine ends a repeat that takes no text. */
  private onward(part: Part, index: number, ways: number): Ways {
    this.spend(1);
    const after = new Map(part(new Map([[index, ways]])));
    after.delete(index);
    return after;
  }
}

/** The smallest and the largest index that has ways, or nothing. */
function bounds(ways: Ways): number[] {
  let least = Number.POSITIVE_INFINITY;
  let most = Number.NEGATIVE_INFINITY;
  for (const index of ways.keys()) {
    if (index < least) least = index;
    if (index > most) most = index;
  }
  return ways.size === 0 ? [] : [least, most];
}

function addWays(target: Ways, more: Ways): void {
  for (const [index, ways] of more) target.set(index, (target.get(index) ?? 0) + ways);
}

/** The expression for one character, with the flags that the home of the schema check uses. */
function oneCharacter(text: string): RegExp {
  try {
    return new RegExp(`^${text}$`, "u");
  } catch {
    return new RegExp(`^${text}$`);
  }
}

/**
 * The count of the steps that a pattern can take on a text, or a number over `limit` when the count is higher.
 * A pattern with a part that the count does not know gives a number over `limit`.
 */
export function patternSteps(source: string, text: string, limit: number = MAX_PATTERN_STEPS): number {
  const counter = new WayCounter(source, text, limit);
  try {
    counter.count();
    return counter.steps;
  } catch {
    // The count is over the limit, a part is not known, or the groups are too deep for the stack
    return limit + 1;
  }
}
