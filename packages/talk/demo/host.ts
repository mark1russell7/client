/** The host of the demo: one listener with the page, the speech procedures and the talks. */

import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createLlmModule } from "@procedures/llm/module";
import { createProcedureHost, LOCAL_LISTENER_KNOBS, staticFace, type ProcedureHost } from "@procedures/peer";
import { createRegistry, ms, seconds, type ProcedureModule } from "@procedures/client";
import { service, type ServiceBuilder } from "@mark1russell7/service";
import { createSpeechModule, type SpeechHostOptions } from "@procedures/speech";
import { createTalkModule } from "@procedures/talk";
import { build } from "esbuild";
import { demoTalks } from "./talks.ts";

/** The procedures that the page can call. The page cannot start a program or read a file of the host. */
const PAGE_CALLS = ["talk.start", "talk.turn", "speech.live.start", "speech.live.push", "speech.live.follow", "speech.live.stop", "speech.say"];

/** The page loads only its own files, and calls only its own host. */
const POLICY = "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; media-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

/** The settings of the demo. */
export interface DemoOptions {
  readonly port: number;
  readonly speech?: SpeechHostOptions | undefined;
  /** The address of a server with the Messages API, for example `llama-server` on this computer. Without it, rules read the order. */
  readonly modelUrl?: string | undefined;
  /** Modules that come before the modules of the demo, for example a made-up shell of a test. */
  readonly modules?: readonly ProcedureModule[] | undefined;
}

/** A demo host that is ready to run. */
export interface Demo {
  readonly host: ProcedureHost;
  /** The service of the host, with the times of its checks and of its stop. */
  readonly service: ServiceBuilder;
  /** This method removes the built page. */
  close(): Promise<void>;
}

/** This function builds the page into a temporary folder, and gives the host. */
export async function createDemo({ port, speech, modelUrl, modules = [] }: DemoOptions): Promise<Demo> {
  const root = await mkdtemp(join(tmpdir(), "talk-demo-"));
  const file = (name: string): string => fileURLToPath(new URL(name, import.meta.url));
  await build({
    entryPoints: { page: file("page.ts"), worklet: "@procedures/talk/worklet" },
    bundle: true,
    format: "esm",
    target: "es2022",
    platform: "browser",
    conditions: ["browser"],
    minify: true,
    outdir: root,
    absWorkingDir: file("."),
    logLevel: "error",
  });
  for (const name of ["index.html", "page.css"]) await writeFile(join(root, name), await readFile(file(name)));
  const registry = createRegistry(
    ...modules,
    createSpeechModule(speech),
    createTalkModule(demoTalks(modelUrl !== undefined)),
    // A local server needs no key, and the key of the computer must not go to it
    ...(modelUrl === undefined ? [] : [createLlmModule({ baseUrl: modelUrl, fallback: false, env: { LOCAL_MODEL_KEY: "local" }, apiKeyEnv: "LOCAL_MODEL_KEY" })]),
  );
  const host = createProcedureHost({
    name: "talk-demo",
    registry,
    faces: { http: { expose: PAGE_CALLS }, ws: { expose: PAGE_CALLS }, page: staticFace({ root, headers: { "Content-Security-Policy": POLICY }, fallback: false }) },
    listen: [{ port, knobs: LOCAL_LISTENER_KNOBS }],
  });
  const declared = host.declare(
    service("talk-demo")
      .readiness({ type: "debounce", interval: seconds(5), failAfter: 3, recoverAfter: 1 })
      .liveness({ type: "window", failAfter: seconds(45) })
      .startup(seconds(30))
      .phase("fail readiness", ms(10))
      .phase("stop intake", ms(200))
      .phase("drain", seconds(1))
      .phase("close transports", ms(200))
      .phase("stop the poller", ms(100))
      .phase("tear down dependencies", ms(500))
      .phase("close the health server", ms(100))
      .cooperativeWindow(ms(500))
      .onRepeatSignal("ignore"),
  );
  return { host, service: declared, close: () => rm(root, { recursive: true, force: true }) };
}
