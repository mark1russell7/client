/** The order of the names of a store. The keys of a key space and the files of a bucket have one order in each store. */

/** This function gives the place of a UTF-16 code unit in the order of the code points. A surrogate comes after each other unit. */
const placeOf = (unit: number): number => (unit >= 0xd800 && unit <= 0xdfff ? unit + 0x10000 : unit);

/**
 * This function compares two names by their code points. This is also the order of their UTF-8 bytes, so SQLite, Redis,
 * etcd and an S3 server have the same order. The operator `<` of JavaScript has a different one after U+D7FF.
 */
export function compareNames(a: string, b: string): number {
  const end = Math.min(a.length, b.length);
  for (let at = 0; at < end; at += 1) {
    const [left, right] = [a.charCodeAt(at), b.charCodeAt(at)];
    if (left !== right) return placeOf(left) - placeOf(right);
  }
  return a.length - b.length;
}

/** This function tells if a name has a half of a surrogate pair. Such a name has no UTF-8 form, so a store gives a different name back. */
export const isBroken = (name: string): boolean => /\p{Cs}/u.test(name);
