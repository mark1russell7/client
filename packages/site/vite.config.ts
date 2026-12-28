/// <reference types="node" />
/// <reference types="vitest/config" />
import react from "@vitejs/plugin-react";
import { fontPreloadPlugin, staticSitePlugin } from "@mark1russell7/site-pages";
import type { UserConfig } from "vite";
import { normalizeBase } from "./src/lib/base";
import { moduleSizePlugin } from "./src/build-time/module-size-plugin";
import { startChunksPlugin } from "./src/build-time/start-chunks-plugin";
import { STATIC_SITE } from "./src/build-time/static-routes";

// GitHub Pages serves the site at /client/. SITE_BASE sets another base, for example "/" for a local preview.
const config: UserConfig = {
  base: normalizeBase(process.env["SITE_BASE"] ?? "/client/"),
  // Each browser of the default build target of Vite has public class fields. The value "es2020" of
  // that target makes esbuild replace each field with a helper call. The calls cost bytes, and the
  // workers have a small budget (e2e/seo.spec.ts).
  // Each of these browsers also has optional chaining. Without "optional-chain", esbuild writes a longer
  // test for each `?.`, because Chrome and Edge before version 91 have a rare fault with it.
  esbuild: { supported: { "class-field": true, "optional-chain": true } },
  // After the build: an HTML file for each page (prerendered in Chromium), 404.html, the
  // Open Graph images, sitemap.xml and llms.txt (src/build-time/static-routes.ts). SITE_PRERENDER=0
  // turns off the Chromium steps. The build stops when a chunk that each page loads holds the catalog
  // (src/build-time/start-chunks-plugin.ts). The preload links of the fonts keep the order of the bundle.
  plugins: [react(), fontPreloadPlugin({ name: "client-site:font-preload", order: "bundle" }), startChunksPlugin(), staticSitePlugin(STATIC_SITE)],
  // The Web Workers: the build logs the bytes of each folder of each worker (roadmap O95).
  // A read of a property has no effect in this code. So Rollup drops a constant that nobody reads, also when
  // its first value reads a property of another object.
  worker: {
    plugins: () => [moduleSizePlugin()],
    rollupOptions: { treeshake: { propertyReadSideEffects: false } },
  },
  // The unit tests. Playwright runs the browser tests in e2e/ (`pnpm test:e2e`).
  test: {
    include: ["src/**/*.test.{ts,tsx}"],
  },
};

export default config;
