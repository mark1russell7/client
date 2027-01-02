/**
 * The demo from the sound of a person to the complete order: a real host, a real WebSocket, and made-up engines. The sound is
 * a tone for each sentence, and the made-up speech engine gives the next text of the script.
 */

import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { Lifecycle } from "@mark1russell7/service";
import { fakeProcess } from "@mark1russell7/service/testing";
import { Client, WebSocketTransport } from "@procedures/client/browser";
import { fakeShell } from "@procedures/shell/testing";
import { afterAll, beforeAll, expect, it } from "vitest";
import { createDemo, type Demo } from "../demo/host.ts";
import { SOUND_RATE, startVoiceTalk, type AudioContextLike, type PlayerLike, type VoiceTurn } from "../src/browser.js";
import type { OrderView } from "../src/index.js";

const folder = mkdtempSync(join(tmpdir(), "talk-demo-test-"));
const voiceFile = join(folder, "voice", "model.onnx");
mkdirSync(join(dirname(voiceFile), "espeak-ng-data"), { recursive: true });
mkdirSync(join(folder, "models"));
mkdirSync(join(folder, "runs"));
for (const name of ["voice/model.onnx", "voice/voices.bin", "voice/tokens.txt", "models/ggml-base.bin", "sherpa", "whisper-cli"]) writeFileSync(join(folder, name), "made up");

const PERSON = ["Two small pepperoni pizzas and a cola.", "Make that two colas.", "That's all.", "Yes."];
const said: string[] = [];
let heard = 0;

/** A WAV file with a short silence. */
function wav(): Buffer {
  const head = Buffer.alloc(44 + 480);
  head.write("RIFF", 0, "latin1");
  head.writeUInt32LE(36 + 480, 4);
  head.write("WAVEfmt ", 8, "latin1");
  [16, 1 | (1 << 16), 24_000, 48_000, 2 | (16 << 16)].forEach((value, at) => head.writeUInt32LE(value, 16 + at * 4));
  head.write("data", 36, "latin1");
  head.writeUInt32LE(480, 40);
  return head;
}

const shell = fakeShell(({ args }) => {
  const output = args.find((arg) => arg.startsWith("--output-filename="));
  if (output !== undefined) {
    said.push(args.at(-1)!);
    writeFileSync(output.slice("--output-filename=".length), wav());
    return {};
  }
  const text = PERSON[heard++]!;
  writeFileSync(`${args[args.indexOf("-of") + 1]!}.json`, JSON.stringify({ result: { language: "en" }, transcription: [{ offsets: { from: 0, to: 900 }, text: ` ${text}`, tokens: [{ text, p: 0.9 }] }] }));
  return {};
});

let demo: Demo;
let life: Lifecycle;
let origin: string;
beforeAll(async () => {
  demo = await createDemo({
    port: 0,
    modules: [shell.module],
    speech: { executable: join(folder, "whisper-cli"), modelFolders: [join(folder, "models")], tempFolder: join(folder, "runs"), env: {}, say: { engine: "kokoro", executable: join(folder, "sherpa"), tempFolder: join(folder, "runs"), env: {} } },
  });
  life = await demo.service.run({ process: fakeProcess() });
  origin = new URL(demo.host.info.endpoints().find((endpoint) => endpoint.type === "http")!.address).origin;
}, 60_000);
afterAll(async () => {
  await life?.shutdown("the test ended");
  await life?.done;
  await demo?.close();
  rmSync(folder, { recursive: true, force: true });
});

it("gives the page and its scripts with a strict policy", async () => {
  const page = await fetch(`${origin}/`, { headers: { Accept: "text/html" } });
  expect(page.status).toBe(200);
  expect(page.headers.get("content-security-policy")).toContain("default-src 'none'");
  const html = await page.text();
  for (const [, path] of html.matchAll(/(?:src|href)="(\/[^"]+)"/g)) expect([path, (await fetch(origin + path)).status]).toEqual([path, 200]);
  expect(await (await fetch(`${origin}/worklet.js`)).text()).toContain("procedures-talk-microphone");
  // Each part that the script of the page looks for is in the page
  const script = readFileSync(new URL("../demo/page.ts", import.meta.url), "utf8");
  for (const [, id] of script.matchAll(/part(?:<\w+>)?\("(\w+)"\)/g)) expect(html).toContain(`id="${id}"`);
});

it("does not let the page start a program or read a file of the host", async () => {
  const client = new Client({ transport: new WebSocketTransport({ url: `${origin.replace("http", "ws")}/ws` }) });
  for (const [name, operation] of [["shell", "run"], ["shell", "exec"], ["speech", "transcribe"], ["speech", "voices"]] as const) await expect(client.call({ service: name, operation }, { command: "id" })).rejects.toThrow();
  expect(heard).toBe(0);
  await client.close?.();
});

it("takes an order by voice, with one change", async () => {
  const client = new Client({ transport: new WebSocketTransport({ url: `${origin.replace("http", "ws")}/ws` }) });
  const port: { onmessage: ((event: { readonly data: Float32Array }) => void) | null } = { onmessage: null };
  const audio: AudioContextLike = {
    sampleRate: SOUND_RATE,
    destination: undefined,
    audioWorklet: { addModule: async () => undefined },
    decodeAudioData: async (data) => expect(Buffer.from(data).toString("latin1", 0, 4)).toBe("RIFF"),
    createBufferSource: () => {
      const player = { buffer: undefined, onended: null, connect: () => undefined, disconnect: () => undefined, stop: () => undefined, start: () => void setImmediate(() => (player.onended as () => void)()) } as PlayerLike;
      return player;
    },
  };
  const turns: VoiceTurn[] = [];
  let sentences = 0;
  /** The person says one sentence: a tone of 1 s, and then no sound. */
  const speak = (): void => {
    const tone = (from: number): Float32Array => Float32Array.from({ length: 1600 }, (_, at) => (from >= 3 && from < 13 ? 0.13 * Math.sin((2 * Math.PI * 220 * at) / SOUND_RATE) : 0));
    for (let part = 0; part < 24; part += 1) port.onmessage?.({ data: tone(part) });
  };
  const talk = await startVoiceTalk({
    client,
    talk: "pizza",
    audio,
    source: { connect: () => undefined, disconnect: () => undefined },
    microphone: () => ({ port, connect: () => undefined, disconnect: () => undefined }),
    workletUrl: "/worklet.js",
    listen: { language: "en" },
    voice: { voiceFile, engine: "kokoro" },
    onTurn: (turn) => turns.push(turn),
    onState: (state) => {
      // The person speaks when the shop has said all of its sentences
      if (state === "listening" && sentences < PERSON.length && turns.length > sentences) setImmediate(() => (sentences++, speak()));
    },
  });
  await talk.ended;
  expect(turns.map((turn) => turn.heard)).toEqual([undefined, ...PERSON]);
  const last = turns.at(-1)!;
  expect(last.done).toBe(true);
  expect(last.view as OrderView).toEqual({ lines: [{ line: 1, text: "2 small pepperoni pizzas", total: "$21.00" }, { line: 2, text: "2 colas", total: "$4.50" }], total: "$25.50" });
  // The voice said each sentence of the talk, and no other text
  expect(said.join(" ")).toBe(turns.flatMap((turn) => turn.say).join(" "));
  expect(said.join(" ")).toContain("The total is 25 dollars and 50 cents.");
  await client.close?.();
}, 30_000);
