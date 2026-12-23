/** The names of a GraphQL text. A name of a catalog can have each character, and GraphQL permits only some of them. */

/** This function gives a name that GraphQL permits. A name that starts with `__` is for the introspection only. */
const graphqlName = (name: string): string => name.replace(/[^_A-Za-z0-9]/g, "_").replace(/^_*$/, "x").replace(/^_{2,}|^(?=\d)/, "_");

/** This function gives a function that makes each name different from the names before it: a name that is taken gets one more `_`. */
export function namesWithout(taken: Iterable<string>): (name: string) => string {
  const used = new Set(taken);
  return (name) => {
    let own = graphqlName(name);
    while (used.has(own)) own += "_";
    used.add(own);
    return own;
  };
}
