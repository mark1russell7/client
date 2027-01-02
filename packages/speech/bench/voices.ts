/**
 * The comparison of the voice engines: the wait for the first sound and the real-time factor of each one, through the
 * procedure `speech.say`.
 *
 * - Each round says the two texts with each engine, and the order of the engines turns each round.
 * - The first sound is the time from the call to the first WAV file. It has the load of the model in it.
 * - The real-time factor is the time of the run, divided by the length of its sound. Less than 1 is faster than speech.
 * - The sounds of the first round stay in the folder of `--out`, for the comparison by ear.
 *
 * `notes/speech-voices-workflow.patch` holds the workflow that runs this program with the three engines.
 *
 * node packages/speech/bench/voices.ts --out <folder> [--rounds 5] --engine piper=<program>=<voice.onnx> --engine kokoro=<program>=<model.onnx>
 */
import { mkdirSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { availableParallelism, cpus } from "node:os";
import { dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { createRegistry, invokePath } from "@procedures/client";
import { createSpeechModule, type SpeechSayItem, type VoiceEngineName } from "@procedures/speech";
import { median } from "@mark1russell7/rigor-statistics";

/** The format of the record. */
const FORMAT = "speech-voices-run/1";

/** The texts of a talk on the phone: a short answer and a long one. */
const TEXTS = {
  short: "Two large pizzas. Anything else?",
  long: "Let me read that back. You have two large pizzas with mushrooms and olives. You have one green salad with no onions. The total is forty six dollars and fifty cents. It is ready in about twenty five minutes. Is that correct?",
};

/** The first sound of an answer on the phone must come in this time. */
const FIRST_SOUND_LIMIT = 2;

const ENGINES: readonly string[] = ["piper", "kokoro", "kitten"] satisfies VoiceEngineName[];

const { values } = parseArgs({ options: { out: { type: "string" }, rounds: { type: "string", default: "5" }, engine: { type: "string", multiple: true, default: [] } } });
if (values.out === undefined || values.engine.length === 0) throw new Error("voices: the options --out and --engine are necessary");
const out = resolve(values.out);
mkdirSync(out, { recursive: true });
const rounds = Number(values.rounds);
if (!Number.isInteger(rounds) || rounds < 1) throw new Error("voices: --rounds is a number from 1");

/** The bytes of the files of a voice. The voices of Piper can share one folder, so only the two files of the voice count. */
function bytesOf(engine: string, voice: string): number {
  if (engine === "piper") return statSync(voice).size + statSync(`${voice}.json`).size;
  return readdirSync(dirname(voice), { recursive: true, withFileTypes: true }).reduce((sum, file) => sum + (file.isFile() ? statSync(join(file.parentPath, file.name)).size : 0), 0);
}

const engines = values.engine.map((text) => {
  const [name = "", program = "", voice = ""] = text.split("=");
  if (!ENGINES.includes(name) || program === "" || voice === "") throw new Error("voices: give --engine as <piper, kokoro or kitten>=<program>=<voice file>");
  const registry = createRegistry(createSpeechModule({ say: { engine: name as VoiceEngineName, executable: resolve(program) } }));
  return { name, voiceFile: resolve(voice), registry, bytes: bytesOf(name, resolve(voice)) };
});

interface Run {
  readonly engine: string;
  readonly text: keyof typeof TEXTS;
  readonly round: number;
  readonly firstSound: number;
  readonly total: number;
  readonly sound: number;
}

/** This function says one text, and gives its times in seconds. */
async function runOf(engine: (typeof engines)[number], text: keyof typeof TEXTS, round: number): Promise<Run> {
  const started = performance.now();
  const output = await invokePath(["speech", "say"], { text: TEXTS[text], voiceFile: engine.voiceFile }, { registry: engine.registry });
  if (output.kind !== "stream") throw new Error("speech.say gave no stream");
  let firstSound = 0;
  let sound = 0;
  for await (const item of output.items as AsyncIterable<SpeechSayItem>) {
    if (item.index === 0) firstSound = (performance.now() - started) / 1000;
    sound += item.seconds;
    if (round === 0) writeFileSync(join(out, `${engine.name}-${text}-${item.index}.wav`), Buffer.from(item.audio, "base64"));
  }
  return { engine: engine.name, text, round, firstSound, total: (performance.now() - started) / 1000, sound };
}

const runs: Run[] = [];
for (let round = 0; round < rounds; round += 1) {
  for (let at = 0; at < engines.length; at += 1) {
    for (const text of ["short", "long"] as const) runs.push(await runOf(engines[(at + round) % engines.length]!, text, round));
  }
}

const rows = engines.map(({ name, bytes }) => {
  const own = (text: string): Run[] => runs.filter((run) => run.engine === name && run.text === text);
  const middle = (list: readonly Run[], value: (run: Run) => number): number => median(list.map(value));
  return { engine: name, megabytes: bytes / 1e6, firstSound: middle(own("short"), (run) => run.firstSound), realTimeFactor: middle(own("long"), (run) => run.total / run.sound) };
});
const cpu = cpus()[0]?.model ?? "unknown";
writeFileSync(join(out, "voices.json"), `${JSON.stringify({ format: FORMAT, cpu, cores: availableParallelism(), rounds, texts: TEXTS, rows, runs }, null, 2)}\n`);

const fast = rows.filter((row) => row.firstSound <= FIRST_SOUND_LIMIT && row.realTimeFactor < 1);
const report = [
  `The medians of ${rounds} rounds on ${cpu} with ${availableParallelism()} cores.`,
  "",
  "| Engine | Voice files | First sound | Real-time factor |",
  "|---|---|---|---|",
  ...rows.map((row) => `| ${row.engine} | ${row.megabytes.toFixed(0)} MB | ${row.firstSound.toFixed(2)} s | ${row.realTimeFactor.toFixed(2)} |`),
  "",
  `Fast enough for a talk (first sound in ${FIRST_SOUND_LIMIT} s, and faster than speech): ${fast.length === 0 ? "no engine" : fast.map((row) => row.engine).join(", ")}. A person chooses the best sound of these by ear.`,
];
process.stdout.write(`${report.join("\n")}\n`);
