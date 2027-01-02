/**
 * The demo: a person orders from a made-up pizza shop by voice, in a browser on this computer.
 *
 * node packages/talk/demo/server.ts [--port 4180] [--voice en_US-joe-medium] [--engine piper] [--model http://127.0.0.1:8080]
 *
 * The search of `@procedures/speech` finds whisper.cpp, its model, the voice engine and the voice. With no engine, the page
 * still takes typed text.
 */

import { parseArgs } from "node:util";
import type { VoiceEngineName } from "@procedures/speech";
import { createDemo } from "./host.ts";

const { values } = parseArgs({
  options: {
    port: { type: "string", default: "4180" },
    voice: { type: "string", default: "en_US-joe-medium" },
    engine: { type: "string", default: "piper" },
    model: { type: "string" },
  },
});
const demo = await createDemo({ port: Number(values.port), speech: { say: { voice: values.voice, engine: values.engine as VoiceEngineName } }, modelUrl: values.model });
try {
  const life = await demo.service.run();
  const { address } = demo.host.info.endpoints().find((endpoint) => endpoint.type === "http")!;
  // With the port 0, the system gives a free port
  process.stdout.write(`The demo is on http://localhost:${new URL(address).port}/\n`);
  await life.done;
} finally {
  await demo.close();
}
