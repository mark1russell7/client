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
 *   of the same name. Each response also has `X-Content-Type-Options: nosniff`. An `ETag` lets the
 *   browser keep a file until it changes. A request can ask for one range of a file, as a player of video does.
 * - The path of a folder with no `/` at its end gets 301 to the path with the `/`, so the relative links of its
 *   page work.
 * - A path with a segment that starts with `.` gets 404, so `.env` or `.git` of a root stay hidden.
 *   Only `.well-known` is served.
 * - A root that is missing gives 404. The next request reads the root again, so a later build serves.
 * - Each request goes through the request tracking of the host (`track`, CLI-54), so the drain waits for it.
 * - Each request is a span of OpenTelemetry (`GET /*`) in the trace of its caller. The name has the base path and not
 *   the path of the file. A file that the face cannot read gives 500, a log line and a failed span.
 */

import type { Stats } from "node:fs";
import { realpath, stat } from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import { extname, join, relative, resolve } from "node:path";
import { isInside } from "@mark1russell7/files";
import { isUnderBase, withoutEndSlash } from "@mark1russell7/files/url-path";
import { runInIncomingSpan } from "@mark1russell7/otel-ts/incoming-span";
import { writeLog } from "@procedures/client";
import { sendFile } from "./file-answer.js";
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
   * this record replaces the header of `DEFAULT_STATIC_HEADERS` with the same name, in any case.
   */
  readonly headers?: Readonly<Record<string, string>> | undefined;
  /**
   * More content types by extension, for example `{ ".usdz": "model/vnd.usdz+zip" }`. A type of this record
   * replaces the type of the face for the same extension. Write each extension in lower case, with its dot.
   */
  readonly types?: Readonly<Record<string, string>> | undefined;
}

/**
 * The default headers of each response of the static face. Only a page of the same origin can show
 * the files in a frame. The CSP rule is for the current browsers, and `X-Frame-Options` is for the
 * old browsers.
 */
export const DEFAULT_STATIC_HEADERS: Readonly<Record<string, string>> = Object.freeze({
  "Content-Security-Policy": "frame-ancestors 'self'",
  "X-Frame-Options": "SAMEORIGIN",
});

/** This function gives the default headers with the headers of the options. A name of the options replaces the default name in any case. */
function headersWith(given: Readonly<Record<string, string>>): Readonly<Record<string, string>> {
  const names = new Set(Object.keys(given).map((name) => name.toLowerCase()));
  const kept = Object.entries(DEFAULT_STATIC_HEADERS).filter(([name]) => !names.has(name.toLowerCase()));
  return { ...Object.fromEntries(kept), ...given };
}

/** This function tells if a path has a hidden segment: a segment that starts with `.`, except `.well-known`. */
function hidden(path: string): boolean {
  return path.split(/[\\/]/).some((segment) => segment.startsWith(".") && segment !== ".well-known");
}

/** The content type of each extension that a built page has. Another extension gets `application/octet-stream`. */
const CONTENT_TYPES: Readonly<Record<string, string>> = {
  ".html": "text/html; charset=utf-8",
  ".htm": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".csv": "text/csv; charset=utf-8",
  ".ics": "text/calendar; charset=utf-8",
  ".vtt": "text/vtt; charset=utf-8",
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
  ".otf": "font/otf",
  ".wasm": "application/wasm",
  ".pdf": "application/pdf",
  ".zip": "application/zip",
  ".gz": "application/gzip",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mp3": "audio/mpeg",
  ".m4a": "audio/mp4",
  ".ogg": "audio/ogg",
  ".wav": "audio/wav",
  ".glb": "model/gltf-binary",
  ".gltf": "model/gltf+json",
};

/** This function gives the content type of a file from its extension. The types of `more` win over the types of the face. */
export function contentTypeOf(path: string, more: Readonly<Record<string, string>> = {}): string {
  const extension = extname(path).toLowerCase();
  return (Object.hasOwn(more, extension) ? more[extension] : undefined) ?? CONTENT_TYPES[extension] ?? "application/octet-stream";
}

/** A file to send: its real path, and whether it is the index of a folder. */
interface Found {
  readonly path: string;
  readonly ofFolder: boolean;
}

/** The codes of a path with no file. Each other error of the system, for example `EACCES`, is a fault of the host. */
const NO_FILE: ReadonlySet<string> = new Set(["ENOENT", "ENOTDIR", "ELOOP", "ENAMETOOLONG", "EINVAL"]);

/** This function gives the tag of a file: its size and the time of its last change. */
function tagOf(info: Stats): string {
  return `"${info.size.toString(36)}-${Math.floor(info.mtimeMs).toString(36)}"`;
}

/** This function gives the file at a path in the root, or `undefined`. A folder gives its file `index`. */
async function fileIn(root: string, path: string, index: string): Promise<Found | undefined> {
  try {
    let real = await realpath(resolve(root, `.${path}`));
    // A symbolic link can point out of the root, or to a hidden file in it: the real path must stay in it, and not hidden
    if (!isInside(root, real) || hidden(relative(root, real))) return undefined;
    let info = await stat(real);
    const ofFolder = info.isDirectory();
    if (ofFolder) {
      real = await realpath(join(real, index));
      if (!isInside(root, real) || hidden(relative(root, real))) return undefined;
      info = await stat(real);
    }
    if (!info.isFile()) return undefined;
    return { path: real, ofFolder };
  } catch (error) {
    if (NO_FILE.has(String((error as NodeJS.ErrnoException).code))) return undefined;
    throw error;
  }
}

/** This function gives the path of a request under the base path. A path out of the base path gives `undefined`. */
function pathUnder(url: string | undefined, basePath: string): string | undefined {
  const raw = (url ?? "/").split("?")[0]!.split("#")[0]!;
  if (!isUnderBase(raw, basePath)) return undefined;
  return basePath === "/" ? raw : raw.slice(basePath.length) || "/";
}

/**
 * This function gives the address of a folder with the `/` at its end, with the query of the request. It is
 * relative to the path of the request. Thus a path that starts with `//` cannot send the browser to another host.
 */
function folderAddress(url: string): string {
  const query = url.indexOf("?");
  const path = query < 0 ? url : url.slice(0, query);
  return `./${path.slice(path.lastIndexOf("/") + 1)}/${query < 0 ? "" : url.slice(query)}`;
}

/** This function tells if a request accepts a page, as the navigation of a browser does. */
function acceptsPage(req: IncomingMessage): boolean {
  return (req.headers.accept ?? "").toLowerCase().includes("text/html");
}

/** This function writes a short text answer. */
function answer(res: ServerResponse, status: number, text: string, headers: Readonly<Record<string, string>>): void {
  res.writeHead(status, { ...headers, "Content-Type": "text/plain; charset=utf-8", "X-Content-Type-Options": "nosniff" });
  res.end(text);
}

/** This function gives the base path with one `/` at the start and none at the end: `app/` gives `/app`, and `` gives `/`. */
function basePathOf(given: string): string {
  const trimmed = withoutEndSlash(given);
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
  const headers = headersWith(options.headers ?? {});
  const root = resolve(options.root);
  const route = basePath === "/" ? "/*" : `${basePath}/*`;
  /** The real path of the root, after its symbolic links. The first request reads it. */
  let realRoot: Promise<string> | undefined;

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
      base = await (realRoot ??= realpath(root));
    } catch {
      // The root is missing, for example before the first build: the next request reads it again
      realRoot = undefined;
      answer(res, 404, "No file has this path.", headers);
      return;
    }
    const found = await fileIn(base, decoded, index);
    // The path under the base path is never empty, so a base path with no slash at its end gets the same answer
    if (found?.ofFolder && !(req.url ?? "/").split("?")[0]!.endsWith("/")) {
      res.writeHead(301, { ...headers, Location: folderAddress(req.url ?? "/"), "X-Content-Type-Options": "nosniff", "Content-Length": "0" }).end();
      return;
    }
    const file =
      found ??
      // A route of the page has no extension, and the browser asks for a page: the router of the page shows it
      (fallback !== false && extname(decoded) === "" && acceptsPage(req) ? await fileIn(base, `/${fallback}`, index) : undefined);
    if (file === undefined) {
      answer(res, 404, "No file has this path.", headers);
      return;
    }
    await sendFile(req, res, file.path, {
      tagOf,
      headersOf: (etag) => ({
        ...headers,
        "Content-Type": contentTypeOf(file.path, options.types),
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-cache",
        ETag: etag,
      }),
    });
  };

  return (context) => {
    /** This function answers a request whose file the face cannot read. The caller gets no path of the computer. */
    const fail = (res: ServerResponse, path: string, error: unknown): never => {
      writeLog(context.logger, "error", "The static face cannot send a file", { face: context.name, path, error }, `[${context.name}] The static face cannot send ${path}:`, error);
      if (res.headersSent) res.destroy();
      else answer(res, 500, "The face could not read the file.", headers);
      throw error;
    };
    const handler = (req: IncomingMessage, res: ServerResponse): boolean => {
      if (req.method !== "GET" && req.method !== "HEAD") return false;
      const path = pathUnder(req.url, basePath);
      if (path === undefined) return false;
      // The span ends with the work. The error goes on after the answer, so the span and the request of the service fail
      const work = (): Promise<void> =>
        runInIncomingSpan(`${req.method} ${route}`, req.headers, () => serve(req, res, path).catch((error: unknown) => fail(res, path, error)), {
          attributes: { "http.request.method": req.method!, "http.route": route, "url.path": (req.url ?? "/").split("?")[0]! },
        });
      const ended = context.track === undefined ? work() : context.track(req, res, path, work);
      // The caller has its answer, and the log has the error
      ended.catch(() => undefined);
      return true;
    };
    return { handler, endpoint: { type: "static", scheme: "http", path: basePath } };
  };
}
