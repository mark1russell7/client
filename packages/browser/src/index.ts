// The package has no procedures. It gives functions only: the search, the run and the renders.
export * from "./browser.js";
// The start of the Chromium of Playwright, or of the system browser
export * from "./launch.js";
// The screenshots of many pages from a plan as data, in a browser of Playwright that the caller starts
export * from "./shots.js";
// The wait for a quiet network of a page that keeps a stream open
export * from "./network.js";
// The errors of the renders and of the sessions: one class with a code
export { BROWSER_ERROR_CODES, BrowserError, BrowserExitError, type BrowserErrorCode, type BrowserErrorOptions } from "./errors.js";
// The names of the spans, the attributes and the metrics
export { RENDER_ATTRIBUTES, RENDER_METRICS } from "./signals.js";
export { policyProxyArgs, type HostPolicyOptions } from "./policy.js";
export type { PageSource } from "./source.js";
export { DEFAULT_TIMEOUT_MS, type CommandRunner, type HeadlessOptions, type PageFacts, type RenderResult } from "./run.js";
export { isPdfFile, pdfArgs, renderPdf, type RenderPdfOptions, type RenderPdfResult } from "./pdf.js";
export { DEFAULT_MAX_INFLATED_BYTES, pdfPageCount, type PdfPageCountOptions } from "./pdf-pages.js";
export * from "./screenshot.js";
// One browser for many pages: each page in a new target over the Chrome DevTools Protocol
export {
  openBrowserSession,
  sessionArgs,
  withBrowserSession,
  type BrowserSession,
  type BrowserSessionOptions,
  type PageSettings,
  type PaperSize,
  type PrintSettings,
  type SessionPageOptions,
  type SessionPrintOptions,
  type SessionScreenshotOptions,
} from "./session.js";
export { CdpConnection, CdpError, pipeLauncher, type BrowserLauncher, type CdpListener, type CdpTransport } from "./cdp.js";
// The bookmarks files of Chrome, Edge and Chromium: the parse (also on the browser entry ./bookmarks) and the search on the disk
export * from "./bookmarks.js";
export * from "./profiles.js";
