/**
 * The tests of the generated procedures of the entries `/chrome`, `/config`, `/explorer`, `/offline`, `/react` and
 * `/vite` of `@mark1russell7/site-pages`. Each procedure gives the value of the function of its entry, through JSON.
 * No test needs a browser: the parts of a page have no procedure.
 */

import * as chrome from "@mark1russell7/site-pages/chrome";
import * as config from "@mark1russell7/site-pages/config";
import * as explorer from "@mark1russell7/site-pages/explorer";
import * as offline from "@mark1russell7/site-pages/offline";
import * as react from "@mark1russell7/site-pages/react";
import * as vite from "@mark1russell7/site-pages/vite";
import { seedOf } from "@mark1russell7/rigor-generators";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";
import fc from "fast-check";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import unwrapped from "../wraps.unwrapped.json" with { type: "json" };
import {
  sitePagesChromeManifest,
  sitePagesConfigManifest,
  sitePagesExplorerManifest,
  sitePagesModule,
  sitePagesOfflineManifest,
  sitePagesReactManifest,
  sitePagesViteManifest,
} from "./module.js";

const registry = createRegistry(sitePagesModule);
const call = async <T>(name: string, input: unknown): Promise<T> => {
  const path = ["sitePages", ...name.split(".")];
  return (await outputValue(await invokePath(path, input, { registry }), path)) as T;
};

/** The value of a function of the home, as a call over HTTP gives it: through JSON, with `null` for `undefined`. */
const asJson = (value: unknown): unknown => JSON.parse(JSON.stringify(value ?? null)) as unknown;

const POINTS = ["a", "b"].flatMap((engine, e) => [1, 2, 4].map((size) => ({ id: `${engine}${size}`, values: { engine, size }, measures: { ms: size * (e + 1), bytes: 10 * size } })));
const ERROR = { n: 6, mae: 1, rmse: 1, baselineMae: 2 };
/** The measured points of two engines at three sizes. The model of each measure is the table of its points. */
const DATA = {
  schema: "response-records/1",
  name: "sample",
  dimensions: [
    { id: "engine", kind: "categorical", label: "Engine", unit: "", levels: ["a", "b"] },
    { id: "size", kind: "ordinal", label: "Size", unit: "rows", levels: [1, 2, 4] },
  ],
  measures: [{ id: "ms", label: "Time", unit: "ms", direction: "lower" }, { id: "bytes", label: "Memory", unit: "B", direction: "lower" }],
  points: POINTS,
  models: (["ms", "bytes"] as const).map((measure) => ({
    kind: "table",
    measure,
    scale: "linear",
    dimensions: ["engine", "size"],
    cells: POINTS.map(({ values, measures }) => ({ at: [values.engine, values.size], value: measures[measure], n: 1 })),
    fallback: 1,
  })),
  folds: [{ heldOut: POINTS.map(({ id }) => id), errors: { ms: ERROR, bytes: ERROR } }],
};
const opened = explorer.openRecord(DATA);
if (!opened.ok) throw new Error(JSON.stringify(opened.faults));
const RECORD = opened.record;
const STATE = explorer.settle(RECORD);
const VIEW = explorer.viewOf(RECORD, STATE);
const FILES = [{ url: "/a/", content: "one" }, { url: "/a/b.js", content: "two" }];
const WORKER = { base: "/a", cache: offline.offlineCacheName("/a", FILES), urls: ["/a/", "/a/b.js"], hashes: offline.contentHashes(FILES) };
const LISTED = [{ path: "index.html", bytes: 10 }, { path: "big.wasm", bytes: 5000 }, { path: "b.js.map", bytes: 1 }];
const SHELL = { name: "Sample", icons: [{ src: "icon.png", sizes: "192x192", type: "image/png" }] };
const CONFIG = { path: "site.json", repository: "o/r", inputs: { build: "pnpm build", out: "dist" } };
const META = { title: "One", description: "A page.", order: 2 };
const COLORS = react.readThemeColors();
const NOW = "2026-01-02T03:04:05.000Z";

/** One call of each procedure: the input, and the value of the function of the home. */
const CASES: Readonly<Record<string, readonly [input: unknown, value: unknown]>> = {
  "chrome.followingTheme": [{ theme: "auto" }, chrome.followingTheme("auto")],
  "chrome.hashText": [{ hash: "#a%20b" }, "a b"],
  "chrome.parseTheme": [{ value: "blue" }, "auto"],
  "chrome.rovingIndex": [{ key: "ArrowRight", index: 0, count: 3 }, 1],
  "config.fillRepository": [{ value: "{owner}/{repo}", repository: "o/r" }, "o/r"],
  "config.inputsGiven": [{ inputs: { build: "make", env: "{}" } }, ["build"]],
  "config.resolveSiteConfig": [{ input: CONFIG }, config.resolveSiteConfig({ ...CONFIG, file: undefined })],
  "explorer.axisChoices": [{ record: RECORD, state: STATE, slot: "x" }, explorer.axisChoices(RECORD, STATE, "x")],
  "explorer.facetChoices": [{ record: RECORD, state: STATE }, explorer.facetChoices(RECORD, STATE)],
  "explorer.holdControls": [{ record: RECORD, state: STATE }, explorer.holdControls(RECORD, STATE)],
  "explorer.nextStepsCap": [{ steps: 33, elapsedMs: 200, budgetMs: 50 }, explorer.nextStepsCap(33, 200, 50)],
  "explorer.numberTable": [{ view: VIEW, panel: VIEW.panels[0] }, explorer.numberTable(VIEW, VIEW.panels[0]!)],
  "explorer.openRecord": [{ value: DATA }, opened],
  "explorer.planSteps": [{ points: 1000, panels: 2, continuous: 2, levels: 1 }, explorer.planSteps(1000, 2, 2, 1)],
  "explorer.setAxis": [{ record: RECORD, state: STATE, slot: "x", id: "size" }, explorer.setAxis(RECORD, STATE, "x", "size")],
  "explorer.setFacet": [{ record: RECORD, state: STATE, id: "engine" }, explorer.setFacet(RECORD, STATE, "engine")],
  "explorer.setHold": [{ record: RECORD, state: STATE, id: "engine", value: "b" }, explorer.setHold(RECORD, STATE, "engine", "b")],
  "explorer.setMeasure": [{ record: RECORD, state: STATE, measure: "bytes" }, { ...STATE, measure: "bytes" }],
  "explorer.settle": [{ record: RECORD, wanted: { measure: "none" } }, STATE],
  "explorer.viewOf": [{ record: RECORD, state: STATE }, VIEW],
  "offline.cachePrefix": [{ base: "/a" }, offline.cachePrefix("/a")],
  "offline.contentHashes": [{ files: FILES }, offline.contentHashes(FILES)],
  "offline.offlineBase": [{ base: "a" }, "/a/"],
  "offline.offlineCacheName": [{ base: "/a", files: FILES }, WORKER.cache],
  "offline.precacheList": [{ files: LISTED, options: { base: "/a", maxFileBytes: 1000 } }, offline.precacheList(LISTED, { base: "/a", maxFileBytes: 1000 })],
  "offline.registerScript": [{ base: "/a" }, offline.registerScript("/a")],
  "offline.retireWorkerSource": [{ options: { home: "/" } }, offline.retireWorkerSource({ home: "/" })],
  "offline.serviceWorkerSource": [{ input: WORKER }, offline.serviceWorkerSource(WORKER)],
  "offline.webManifest": [{ options: SHELL, base: "/a" }, offline.webManifest(SHELL, "/a")],
  "react.folderLabel": [{ folder: "getting-started" }, "Getting started"],
  "react.parseContentKey": [{ key: "../../content/docs/a/b.mdx" }, { section: "docs", file: "a/b" }],
  "react.parsePageMeta": [{ data: META, fallbackTitle: "x" }, react.parsePageMeta(META, "x")],
  "react.readThemeColors": [{}, COLORS],
  "react.resolveTheme": [{ theme: "auto", systemPrefersDark: true }, "dark"],
  "react.seriesColor": [{ colors: COLORS, index: 0 }, COLORS.series[0]],
  "react.slugOf": [{ file: "monitors/index" }, "monitors"],
  "react.themeLabel": [{ theme: "dark" }, react.themeLabel("dark")],
  "vite.buildInfo": [{ version: "1.2.3", env: { GITHUB_SHA: "0123456789" }, now: NOW }, { sha: "0123456", date: "2026-01-02", version: "1.2.3" }],
  "vite.siteBase": [{ env: { SITE_BASE: "/a" } }, "/a/"],
  "vite.themeScript": [{ storageKey: "</script>" }, vite.themeScript("</script>")],
};

const ENTRIES = { chrome, config, explorer, offline, react, vite };
const MANIFESTS = {
  chrome: sitePagesChromeManifest,
  config: sitePagesConfigManifest,
  explorer: sitePagesExplorerManifest,
  offline: sitePagesOfflineManifest,
  react: sitePagesReactManifest,
  vite: sitePagesViteManifest,
};
const DECISIONS = unwrapped.homes as unknown as Readonly<Record<string, Readonly<Record<string, unknown>> | undefined>>;

describe("the generated procedures of the entries of @mark1russell7/site-pages", () => {
  it.each(Object.entries(CASES))("sitePages.%s gives the value of its function", async (name, [input, value]) => {
    expect(value).toBeDefined();
    expect(await call(name, input)).toEqual(asJson(value));
  });

  it("have a case for each procedure", () => {
    const names = Object.values(MANIFESTS).flatMap(({ procedures }) => procedures.map(({ path }) => path.slice(1).join(".")));
    expect(names.sort()).toEqual(Object.keys(CASES).sort());
    expect(names).toHaveLength(40);
  });

  it.each(Object.keys(ENTRIES) as (keyof typeof ENTRIES)[])("have a procedure or a decision for each function of /%s", (entry) => {
    const { procedures, exempt, others } = MANIFESTS[entry];
    const classes = new Set<string>(others.classes);
    const functions = Object.entries(ENTRIES[entry]).filter(([name, value]) => typeof value === "function" && !classes.has(name)).map(([name]) => name);
    const decided = Object.keys(DECISIONS[`@mark1russell7/site-pages/${entry}`] ?? {});
    expect([...procedures.map(({ name }) => name), ...decided].sort()).toEqual(functions.sort());
    expect(exempt.map(({ name }) => name).sort()).toEqual(decided.sort());
  });

  it("read no file and write nothing. Only the parts of a build read the environment", () => {
    for (const { procedures } of Object.values(MANIFESTS)) {
      for (const { effects, name } of procedures) {
        const reads = { buildInfo: ["clock", "env"], siteBase: ["env"] }[name] ?? [];
        expect(effects, name).toEqual({ reads, writes: [] });
      }
    }
  });

  it("do not give the time of a commit, because its input can be an option of git", async () => {
    expect(sitePagesViteManifest.exempt.map(({ name }) => name)).toContain("commitTime");
    await expect(call("vite.commitTime", { env: { GITHUB_SHA: "--output=x" } })).rejects.toThrow();
  });

  it("explore a record with only calls: a panel for each engine, and its numbers", async () => {
    const { record } = await call<{ record: unknown }>("explorer.openRecord", { value: JSON.stringify(DATA) });
    const first = await call("explorer.setAxis", { record, state: await call("explorer.settle", { record }), slot: "x", id: "size" });
    const state = await call("explorer.setFacet", { record, state: first, id: "engine" });
    const view = await call<{ panels: unknown[] }>("explorer.viewOf", { record, state });
    expect(view.panels).toHaveLength(2);
    const table = await call<{ rows: unknown[] }>("explorer.numberTable", { view, panel: view.panels[1] });
    expect(table.rows).toHaveLength(3);
    expect(await call("explorer.openRecord", { value: "{" })).toMatchObject({ ok: false });
  });

  it("give a new cache name exactly when the content of a file changes", async () => {
    await fc.assert(
      fc.asyncProperty(fc.string({ maxLength: 20 }), fc.string({ maxLength: 20 }), async (a, b) => {
        const name = (content: string): Promise<string> => call<string>("offline.offlineCacheName", { base: "/a", files: [{ url: "/a/", content }] });
        expect((await name(a)) === (await name(b))).toBe(a === b);
      }),
      { seed: seedOf("site-pages: the name of a cache"), numRuns: 100 },
    );
  });
});

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "@procedures/site-pages, the other entries",
    registry,
    capture: captureTelemetry(),
    cases: [
      { path: ["sitePages", "react", "folderLabel"], input: { folder: "secret-folder" }, secret: "secret-folder" },
      { path: ["sitePages", "chrome", "hashText"], input: { hash: 3, name: "secret-hash" }, error: "VALIDATION_ERROR", secret: "secret-hash" },
    ],
  },
);
