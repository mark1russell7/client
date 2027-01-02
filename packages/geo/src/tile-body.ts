/**
 * The check of the body of a tile. A network with a login page answers each request with HTML and HTTP 200, so the
 * status does not tell that a body is a tile.
 */

/** The first bytes of the image formats of tiles: a place in the body, and the bytes as text. */
const IMAGE_MARKS: readonly (readonly (readonly [at: number, mark: string])[])[] = [
  [[0, "\x89PNG\r\n\x1a\n"]],
  [[0, "\xff\xd8\xff"]],
  [[0, "GIF8"]],
  [
    [0, "RIFF"],
    [8, "WEBP"],
  ],
  [[4, "ftypavif"]],
];

/** The extensions of vector tiles. Their bodies have no mark of a format. */
const VECTOR_EXTENSIONS: ReadonlySet<string> = new Set(["mvt", "pbf"]);

/** This function gives a part of a body as text, one character for each byte. */
const textAt = (bytes: Uint8Array, at: number, length: number): string => String.fromCharCode(...bytes.subarray(at, at + length));

/**
 * This function tells if a body is a tile.
 *
 * - A PNG, JPEG, GIF, WebP or AVIF image is a tile, with each content type. The first bytes tell the format.
 * - A body with a different format is a tile when its content type is an image. Text that starts with `<` is a tile only
 *   as SVG, because a page of HTML can have a wrong content type.
 * - For the extension `mvt` or `pbf`, the body is a vector tile. Text, JSON and a body that starts with `<` are not.
 * - An empty body is not a tile.
 *
 * @param contentType - The header `content-type` of the answer, if the answer has it.
 * @param extension - The extension of the kept file.
 */
export function isTileBody(bytes: Uint8Array, contentType: string | undefined, extension: string): boolean {
  if (bytes.byteLength === 0) return false;
  if (IMAGE_MARKS.some((marks) => marks.every(([at, mark]) => textAt(bytes, at, mark.length) === mark))) return true;
  const type = (contentType ?? "").split(";")[0]?.trim().toLowerCase() ?? "";
  // A byte order mark of UTF-8 and spaces can come before the first tag
  const markup = /^(?:\xef\xbb\xbf)?\s*</.test(textAt(bytes, 0, 256));
  if (VECTOR_EXTENSIONS.has(extension.toLowerCase())) return !markup && !type.startsWith("text/") && type !== "application/json";
  return type === "image/svg+xml" || (type.startsWith("image/") && !markup);
}
