/**
 * The comparison of voices by ear: the check of the list of voices, and the page that a person listens to. This file is
 * pure. `voices.ts` runs the engines.
 */

import { random, seedOf } from "@mark1russell7/rigor-generators";
import { escapeHtml } from "@mark1russell7/text";

/** One voice of the comparison. The list of voices is a JSON file of the host. */
export interface VoiceEntry {
  readonly name: string;
  /** The argv of one sentence. `{out}` is the WAV file to write. With `{text}`, the sentence is an argument, else it is the standard input. */
  readonly command: readonly string[];
  /** The license of the program, for example `GPL-3.0`. */
  readonly engineLicense: string;
  /** The license of the voice. It can differ from the license of the program. */
  readonly voiceLicense: string;
  /** The page with the two licenses. */
  readonly source: string;
}

/** The fewest voices of a comparison. */
export const MIN_VOICES = 3;

/** The sentences of the comparison: a short answer, numbers, a question, a name with a file, and a long sentence. */
export const SENTENCES: readonly string[] = [
  "Yes, the build is green.",
  "Three of 14 checks failed, and the last run took 2.5 minutes.",
  "Do you want me to start the release now?",
  "I changed the file config.json, and Ana has the review.",
  "The first step is complete, so I can go on with the second one, but it needs a key that only you can give.",
];

/** This function reads the list of voices, or throws an error that names each fault. A voice with no license cannot win, so it cannot start. */
export function readVoices(json: string): VoiceEntry[] {
  const list: unknown = JSON.parse(json);
  if (!Array.isArray(list) || list.length < MIN_VOICES) throw new RangeError(`the list needs ${MIN_VOICES} voices or more`);
  const faults = list.flatMap((entry: Partial<Record<keyof VoiceEntry, unknown>> | null, index) => {
    const bad = (["name", "engineLicense", "voiceLicense", "source"] as const).filter((key) => typeof entry?.[key] !== "string" || entry[key] === "").map((key) => `it has no ${key}`);
    if (typeof entry?.source === "string" && !/^https:\/\//.test(entry.source)) bad.push("its source is no https address");
    const command = entry?.command;
    if (!Array.isArray(command) || command.length === 0 || !command.every((part) => typeof part === "string")) bad.push("its command is no list of texts");
    else if (!command.some((part: string) => part.includes("{out}"))) bad.push("its command has no {out}");
    return bad.map((fault) => `voice ${index + 1}: ${fault}`);
  });
  const names = list.map((entry: VoiceEntry | null) => entry?.name);
  if (new Set(names).size !== names.length) faults.push("two voices have the same name");
  if (faults.length > 0) throw new RangeError(faults.join("; "));
  return list as VoiceEntry[];
}

/** What a run measured for one voice. */
export interface VoiceResult {
  readonly name: string;
  readonly engineLicense: string;
  readonly voiceLicense: string;
  readonly source: string;
  /** The median time from the start of the program to its complete sound, in seconds. */
  readonly waitSeconds: number;
  /** The median time of the program for one second of sound. A value above 1 is too slow for a talk. */
  readonly timeForOneSecond: number;
  /** The sound of each sentence, as the base64 of a WAV file, in the order of `SENTENCES`. */
  readonly sounds: readonly string[];
}

/** This function gives the order of the voices for each sentence. The order has a seed, and it differs, so a person cannot learn the place of a voice. */
export function blindOrders(voices: number, sentences: number, seed: string): number[][] {
  const r = random(seedOf(`voice order ${seed}`));
  return Array.from({ length: sentences }, () => r.shuffle(Array.from({ length: voices }, (_, index) => index)));
}

/** The script of the page. It counts the picks, and it shows the names only after a pick for each sentence. */
const SCRIPT = `
const facts = JSON.parse(document.getElementById("facts").textContent);
document.getElementById("show").addEventListener("click", () => {
  const picks = [...document.querySelectorAll("fieldset")].map((set) => set.querySelector("input:checked")?.value);
  const out = document.getElementById("result");
  if (picks.includes(undefined)) { out.textContent = "Pick one voice for each sentence first."; return; }
  const rows = facts.map((voice, index) => ({ ...voice, picks: picks.filter((pick) => Number(pick) === index).length })).sort((a, b) => b.picks - a.picks);
  out.textContent = rows.map((v) => v.picks + " of " + picks.length + ": " + v.name + ". Wait " + v.waitSeconds.toFixed(2) + " s, " + v.timeForOneSecond.toFixed(2) + " s for one second of sound. Engine " + v.engineLicense + ", voice " + v.voiceLicense + ", " + v.source).join("\\n");
});`;

/** This function gives the page of a comparison as one file. It loads nothing, so it opens from a disk. */
export function voicePage(results: readonly VoiceResult[], seed: string): string {
  const facts = JSON.stringify(results.map(({ sounds: _sounds, ...rest }) => rest)).replaceAll("<", "\\u003c");
  const sets = blindOrders(results.length, SENTENCES.length, seed).map((order, sentence) => {
    const sounds = order.map(
      (voice, place) =>
        `<p><label><input type="radio" name="s${sentence}" value="${voice}"> Sound ${place + 1}</label> <audio controls preload="none" src="data:audio/wav;base64,${escapeHtml(results[voice]!.sounds[sentence]!)}"></audio></p>`,
    );
    return `<fieldset><legend>${escapeHtml(SENTENCES[sentence]!)}</legend>${sounds.join("")}</fieldset>`;
  });
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Compare the voices</title>
<style>:root{color-scheme:light dark}body{font:1rem/1.5 system-ui;max-width:42rem;margin:auto;padding:1rem}fieldset{margin:1rem 0}audio{width:100%}button{font:inherit;padding:.6rem 1rem}#result{white-space:pre-wrap}</style></head>
<body><h1>Which voice sounds the most real?</h1><p>Pick the best sound for each sentence. The order changes, and the names come at the end.</p>
${sets.join("\n")}
<button id="show" type="button">Show the names</button><p id="result" role="status"></p>
<script type="application/json" id="facts">${facts}</script><script>${SCRIPT}</script></body></html>
`;
}
