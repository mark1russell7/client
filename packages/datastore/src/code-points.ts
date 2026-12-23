/** The order of texts by their code points: the order of UTF-8 bytes, which SQLite and MongoDB have too. */

/** This function compares two texts by their code points. */
export function byCodePoint(a: string, b: string): number {
  const [left, right] = [[...a], [...b]];
  for (const [n, sign] of left.entries()) {
    if (n >= right.length) return 1;
    if (sign !== right[n]) return sign.codePointAt(0)! - right[n]!.codePointAt(0)!;
  }
  return left.length - right.length;
}
