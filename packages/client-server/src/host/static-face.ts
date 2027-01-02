/**
 * The static face: the built files of a page (for example the `dist` folder of Vite) on the listener
 * of a procedures host. Thus an app with a page needs no second server and no route code of its own.
 *
 * - The face takes each `GET` and `HEAD` request under its base path. Put it last in the faces of the
 *   listener. The first face that takes a request serves it, so the procedure faces keep their paths.
 * - Each path stays in the root. A path that leaves the root, also through a symbolic link, gets 404.
 * - A path with no file and no extension is a route of the page. A request that accepts `text/html`
 *   gets the fallback file (`index.html`), and the router of the page shows the route. Another
 *   request gets 404, so a probe or a client of data does not get a page.
 * - Each response has a strict frame policy by default: only a page of the same origin can show the
 *   files in a frame (`DEFAULT_STATIC_HEADERS`). A header of the options replaces the default header
 *   of the same name. Each response also has `X-Content-Type-Options: nosniff`. An `ETag` from the
 *   content lets the browser keep a file until it changes, also when a build gives each file one fixed time.
 * - The browser asks again for each file (`Cache-Control: no-cache`). `cacheControl` gives another rule for a path, for example
 *   `IMMUTABLE_CACHE_CONTROL` for the files with a hash in their names.
 * - A path with a segment that starts with `.` gets 404, so `.env` or `.git` of a root stay hidden.
 *   Only `.well-known` is served.
 * - Each request reads the real path of the root again. Thus a later build of a missing root serves, and a deploy that moves a
 *   symbolic link serves the new folder at once.
 * - Each request goes through the request tracking of the host (`track`, CLI-54), so the drain waits for it.
 */

import { createReadStream, type Stats } from "node:fs";
import { realpath, stat } from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import { extname, join, relative, resolve, sep } from "node:path";
import { isInside } from "@mark1russell7/files";
import { createSha256 } from "@mark1russell7/rigor-generators";
import type { HostFaceFactory } from "./faces.js";

/** The options of `staticFace()`. */
export interface StaticFaceOptions {
  /** The folder of the files. A relative path is relative to the working folder of the process. */
  readonly root: string;
  /** The path under which the face serves the files. The default is `/`. */
  readonly basePath?: string | undefined;
  /**
   * The file, in the root, for a path with no file and no extension: a route of the page. Only a
   * request that accepts `text/html` gets it. The default is `index.html`. `false` gives 404 for such a path.
   */
  readonly fallback?: string | false | undefined;
  /**
   * The name of the file that the path of a folder gives, for example the path `/`. The default is `index.html`. Thus a root
   * with two pages, such as `index.html` and `local.html`, can give the second page at the path `/`.
   */
  readonly index?: string | undefined;
  /**
   * The headers of each response of the face, for example `Content-Security-Policy`. A header of
   * this record replaces the default header of the face with the same name, in any case, also `Content-Type` and
   * `Cache-Control` of a file. The text of an error keeps its own `Content-Type`, and it gets no `Cache-Control`. The face makes
   * `ETag` and `Content-Length` from each file, so these names give an error.
   */
  readonly headers?: Readonly<Record<string, string>> | undefined;
  /**
   * This function gives the `Cache-Control` header of a file from its path in the root, for example `/assets/app-1a2b.js`.
   * `undefined` gives the usual rule: the header of `headers`, or `no-cache`.
   */
  readonly cacheControl?: ((path: string) => string | undefined) | undefined;
}

/**
 * The `Cache-Control` header for a file whose name has a hash of its content: the browser keeps the file, and it does not ask again.
 *
 * @example
 * ```typescript
 * staticFace({ root: "dist", cacheControl: (path) => (path.startsWith("/assets/") ? IMMUTABLE_CACHE_CONTROL : undefined) });
 * ```
 */
export const IMMUTABLE_CACHE_CONTROL = "public, max-age=31536000, immutable";

/**
 * The default headers of each response of the static face. Only a page of the same origin can show
 * the files in a frame. The CSP rule is for the current browsers, and `X-Frame-Options` is for the
 * old browsers.
 */
export const DEFAULT_STATIC_HEADERS: Readonly<Record<string, string>> = Object.freeze({
  "Content-Security-Policy": "frame-ancestors 'self'",
  "X-Frame-Options": "SAMEORIGIN",
});

/** The headers of a response by their names in lower case. Each entry has the name as the response gives it, and the value. */
type HeaderMap = ReadonlyMap<string, readonly [name: string, value: string]>;

/** This function joins records of headers. A later record replaces the header of an earlier one with the same name, in any case. */
function joined(...records: Readonly<Record<string, string>>[]): HeaderMap {
  const all = new Map<string, readonly [string, string]>();
  for (const record of records) for (const [name, value] of Object.entries(record)) all.set(name.toLowerCase(), [name, value]);
  return all;
}

/** This function gives headers in the form that `writeHead` takes. */
function written(headers: HeaderMap): Record<string, string> {
  return Object.fromEntries(headers.values());
}

/** The headers that the face makes from each file, so the options cannot give them. */
const OWN_HEADERS: ReadonlySet<string> = new Set(["etag", "content-length"]);

/** The headers of a file that the text of an error does not take from the options. */
const FILE_HEADERS: ReadonlySet<string> = new Set(["content-type", "cache-control"]);

/** The headers of a face: the headers of each file, and the headers of each text of an error. */
interface FaceHeaders {
  readonly file: (path: string, etag: string) => Record<string, string>;
  readonly error: Record<string, string>;
}

/** This function gives the headers of a face from its options. */
function faceHeaders(given: Readonly<Record<string, string>>, cacheControl: StaticFaceOptions["cacheControl"]): FaceHeaders {
  for (const name of Object.keys(given)) if (OWN_HEADERS.has(name.toLowerCase())) throw new Error(`The static face makes the header ${name} from each file, so the option headers cannot give it`);
  const nosniff = { "X-Content-Type-Options": "nosniff" };
  const shared = Object.fromEntries(Object.entries(given).filter(([name]) => !FILE_HEADERS.has(name.toLowerCase())));
  return {
    file: (path, etag) => {
      const rule = cacheControl?.(path);
      return written(
        joined(DEFAULT_STATIC_HEADERS, nosniff, { "Content-Type": contentTypeOf(path), "Cache-Control": "no-cache" }, given, rule === undefined ? {} : { "Cache-Control": rule }, { ETag: etag }),
      );
    },
    error: written(joined(DEFAULT_STATIC_HEADERS, nosniff, shared, { "Content-Type": "text/plain; charset=utf-8" })),
  };
}

/** This function tells if a path has a hidden segment: a segment that starts with `.`, except `.well-known`. */
function hidden(path: string): boolean {
  return path.split(/[\\/]/).some((segment) => segment.startsWith(".") && segment !== ".well-known");
}

/** The content type of each extension that a built page has. Another extension gets `application/octet-stream`. */
const CONTENT_TYPES: Readonly<Record<string, string>> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".wasm": "application/wasm",
};

/** This function gives the content type of a file from its extension. */
export function contentTypeOf(path: string): string {
  return CONTENT_TYPES[extname(path).toLowerCase()] ?? "application/octet-stream";
}

/** A file to send: its real path, its path in the root with `/`, its size and its tag. */
interface Found {
  readonly path: string;
  readonly name: string;
  readonly size: number;
  readonly etag: string;
}

/** The largest number of files whose tags a face keeps. */
const TAGS_LIMIT = 10_000;

/**
 * This function makes the tags of the files of a face: the SHA-256 of the content. The face reads a file again only when its size,
 * its times or its inode change. The system sets the change time (`ctime`) at each write, also when a build sets a fixed `mtime`.
 */
function contentTags(): (path: string, info: Stats) => Promise<string> {
  const tags = new Map<string, { readonly state: string; readonly tag: Promise<string> }>();
  return (path, info) => {
    const state = `${info.ino}:${info.size}:${info.mtimeMs}:${info.ctimeMs}`;
    const known = tags.get(path);
    if (known?.state === state) return known.tag;
    const tag = (async () => {
      const hash = createSha256();
      for await (const chunk of createReadStream(path)) hash.update(chunk as Buffer);
      return `"${hash.digest()}"`;
    })();
    tags.delete(path);
    tags.set(path, { state, tag });
    // A file that the face could not read has no tag: the next request reads it again
    tag.catch(() => {
      if (tags.get(path)?.tag === tag) tags.delete(path);
    });
    // The oldest tag goes first, so a root with very many files does not fill the memory
    if (tags.size > TAGS_LIMIT) tags.delete(tags.keys().next().value!);
    return tag;
  };
}

/** This function gives the file at a path in the root, or `undefined`. A folder gives its file `index`. */
async function fileIn(root: string, path: string, index: string, tagOf: ReturnType<typeof contentTags>): Promise<Found | undefined> {
  try {
    let real = await realpath(resolve(root, `.${path}`));
    // A symbolic link can point out of the root, or to a hidden file in it: the real path must stay in it, and not hidden
    if (!isInside(root, real) || hidden(relative(root, real))) return undefined;
    let info = await stat(real);
    if (info.isDirectory()) {
      real = await realpath(join(real, index));
      if (!isInside(root, real) || hidden(relative(root, real))) return undefined;
      info = await stat(real);
    }
    if (!info.isFile()) return undefined;
    return { path: real, name: `/${relative(root, real).split(sep).join("/")}`, size: info.size, etag: await tagOf(real, info) };
  } catch {
    return undefined;
  }
}

/** This function gives the path of a request under the base path. A path out of the base path gives `undefined`. */
function pathUnder(url: string | undefined, basePath: string): string | undefined {
  const raw = (url ?? "/").split("?")[0]!.split("#")[0]!;
  if (raw !== basePath && !raw.startsWith(basePath === "/" ? "/" : `${basePath}/`)) return undefined;
  const rest = basePath === "/" ? raw : raw.slice(basePath.length) || "/";
  return rest;
}

/** This function tells if a request accepts a page, as the navigation of a browser does. */
function acceptsPage(req: IncomingMessage): boolean {
  return (req.headers.accept ?? "").toLowerCase().includes("text/html");
}

/** This function writes a short text answer. */
function answer(res: ServerResponse, status: number, text: string, headers: FaceHeaders): void {
  res.writeHead(status, headers.error);
  res.end(text);
}

/** This function sends a file, or 304 when the browser has the same file. */
function send(req: IncomingMessage, res: ServerResponse, file: Found, headers: FaceHeaders): Promise<void> {
  const common = headers.file(file.name, file.etag);
  if (req.headers["if-none-match"] === file.etag) {
    res.writeHead(304, common);
    res.end();
    return Promise.resolve();
  }
  res.writeHead(200, { ...common, "Content-Length": String(file.size) });
  if (req.method === "HEAD") {
    res.end();
    return Promise.resolve();
  }
  return new Promise((done, fail) => {
    const stream = createReadStream(file.path);
    stream.on("error", (error) => {
      res.destroy(error);
      fail(error);
    });
    res.on("close", () => {
      stream.destroy();
      done();
    });
    stream.pipe(res);
  });
}

/** This function removes the slashes at the end of a path. A loop, not a regular expression, keeps the time linear. */
function withoutTrailingSlashes(path: string): string {
  let end = path.length;
  while (end > 0 && path.charCodeAt(end - 1) === 0x2f) end--;
  return path.slice(0, end);
}

/** This function gives the base path with one `/` at the start and none at the end: `app/` gives `/app`, and `` gives `/`. */
function basePathOf(given: string): string {
  const trimmed = withoutTrailingSlashes(given);
  if (trimmed === "") return "/";
  return trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
}

/**
 * This function gives the static face: the files of a folder under a base path. Refer to the start of
 * this file for its rules.
 *
 * @example
 * ```typescript
 * createProcedureHost({
 *   faces: { http: true, ws: true, page: staticFace({ root: "dist", headers: { "Content-Security-Policy": "default-src 'self'; frame-ancestors 'self'" } }) },
 *   listen: [{ port: 3000, knobs: LOCAL_LISTENER_KNOBS }],
 * });
 * ```
 */
export function staticFace(options: StaticFaceOptions): HostFaceFactory {
  const basePath = basePathOf(options.basePath ?? "/");
  const fallback = options.fallback ?? "index.html";
  const index = options.index ?? "index.html";
  const headers = faceHeaders(options.headers ?? {}, options.cacheControl);
  const tagOf = contentTags();
  const root = resolve(options.root);

  const serve = async (req: IncomingMessage, res: ServerResponse, path: string): Promise<void> => {
    let decoded: string;
    try {
      decoded = decodeURIComponent(path);
    } catch {
      answer(res, 400, "The path of the request is not valid.", headers);
      return;
    }
    if (decoded.includes("\0")) {
      answer(res, 400, "The path of the request is not valid.", headers);
      return;
    }
    if (hidden(decoded)) {
      answer(res, 404, "No file has this path.", headers);
      return;
    }
    let base: string;
    try {
      // The root can be a symbolic link that a deploy moves, so each request reads its real path
      base = await realpath(root);
    } catch {
      // The root is missing, for example before the first build
      answer(res, 404, "No file has this path.", headers);
      return;
    }
    const file =
      (await fileIn(base, decoded, index, tagOf)) ??
      // A route of the page has no extension, and the browser asks for a page: the router of the page shows it
      (fallback !== false && extname(decoded) === "" && acceptsPage(req) ? await fileIn(base, `/${fallback}`, index, tagOf) : undefined);
    if (file === undefined) {
      answer(res, 404, "No file has this path.", headers);
      return;
    }
    await send(req, res, file, headers);
  };

  return (context) => {
    const handler = (req: IncomingMessage, res: ServerResponse): boolean => {
      if (req.method !== "GET" && req.method !== "HEAD") return false;
      const path = pathUnder(req.url, basePath);
      if (path === undefined) return false;
      const fail = (error: unknown): void => {
        if (res.headersSent) {
          res.destroy(error instanceof Error ? error : new Error(String(error)));
          return;
        }
        answer(res, 500, "The face could not read the file.", headers);
      };
      if (context.track === undefined) serve(req, res, path).catch(fail);
      else context.track(req, res, path, () => serve(req, res, path)).catch(fail);
      return true;
    };
    return { handler, endpoint: { type: "static", scheme: "http", path: basePath } };
  };
}
