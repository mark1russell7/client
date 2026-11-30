/**
 * The schema texts of each package, and the search for them in built scripts. The browser test of the
 * site and the check of the build (`scripts/check-schema-chunks.ts`) use these functions. The app
 * does not import this module.
 *
 * A text is a `description` of a schema. A built script holds a text only as a whole string literal.
 * Thus the text "The time limit, in milliseconds" of one package is not in the literal
 * "The time limit, in milliseconds (default: 20000)" of another package.
 */

/**
 * This function gives the descriptions of a schema value that a minified bundle holds as they are.
 * Each one has 30 or more characters, with no quote and no escape. The function skips each text
 * that `common` holds, for example the catalog without schemas, which each page loads.
 */
export function schemaDescriptions(value: unknown, common: string): Set<string> {
  const found = new Set<string>();
  const collect = (item: unknown): void => {
    if (item === null || typeof item !== "object") return;
    for (const [key, child] of Object.entries(item)) {
      if (key === "description" && typeof child === "string") {
        if (child.length >= 30 && /^[A-Za-z0-9 ,.:()/-]+$/.test(child) && !common.includes(child)) found.add(child);
      } else {
        collect(child);
      }
    }
  };
  collect(value);
  return found;
}

/** This function reads a generated data module (`export default <JSON>;`) as its value. */
export function dataModuleValue(source: string): unknown {
  return JSON.parse(source.replace(/^export default /, "").replace(/;\s*$/, "")) as unknown;
}

/**
 * This function gives the schema texts of each package from the generated schema modules
 * (`src/data/generated/schemas/<package>.js`). Each module is a pair: the package name and its source.
 */
export function packageTexts(modules: Iterable<readonly [string, string]>, common: string): Map<string, Set<string>> {
  const texts = new Map<string, Set<string>>();
  for (const [name, source] of modules) texts.set(name, schemaDescriptions(dataModuleValue(source), common));
  return texts;
}

/** This function tells if the code holds the text as a whole string literal, in any of the three quotes. */
export function holdsText(code: string, text: string): boolean {
  for (const quote of ['"', "'", "`"]) {
    if (code.includes(`${quote}${text}${quote}`)) return true;
  }
  return false;
}

/** This function gives the texts of a package that no other package has. */
export function ownTexts(texts: ReadonlyMap<string, ReadonlySet<string>>, name: string): string[] {
  const others = new Set([...texts.entries()].filter(([other]) => other !== name).flatMap(([, set]) => [...set]));
  return [...(texts.get(name) ?? [])].filter((text) => !others.has(text));
}

/**
 * This function gives the packages whose texts the code holds, each with the first text that it holds.
 * It uses only the texts that one package has.
 */
export function packagesInCode(code: string, texts: ReadonlyMap<string, ReadonlySet<string>>): Map<string, string> {
  const found = new Map<string, string>();
  for (const name of texts.keys()) {
    const text = ownTexts(texts, name).find((candidate) => holdsText(code, candidate));
    if (text !== undefined) found.set(name, text);
  }
  return found;
}
