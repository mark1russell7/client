/** The references of the JSON Schemas of a test. */

/**
 * The references of a JSON document that point to nothing. A reference starts at the nearest record with `$defs`, or at the
 * document. In an OpenRPC document (`{ document }`), each reference starts at the document.
 */
export function dangling(document: unknown): string[] {
  const missing: string[] = [];
  const openrpc = document !== null && typeof document === "object" && "document" in document ? document.document : undefined;
  const visit = (node: unknown, root: unknown): void => {
    if (node === null || typeof node !== "object") return;
    const base = !openrpc && !Array.isArray(node) && "$defs" in node ? node : root;
    const ref = (node as Record<string, unknown>)["$ref"];
    if (typeof ref === "string" && ref.startsWith("#")) {
      // path-check: the steps of a JSON Pointer, not a procedure path
      const target = ref.split("/").slice(1).reduce<unknown>((at, step) => (at as Record<string, unknown> | undefined)?.[step], base);
      if (target === undefined) missing.push(ref);
    }
    for (const value of Object.values(node)) visit(value, base);
  };
  visit(openrpc ?? document, openrpc ?? document);
  return missing;
}
