/// <reference lib="dom" />
/** The page of the demo: a talk by voice with the microphone, or the same talk with typed text. */

import { Client, WebSocketTransport } from "@procedures/client/browser";
import type { OrderView } from "@procedures/talk";
import { SOUND_RATE, startVoiceTalk, type VoiceTalk, type VoiceTurn } from "@procedures/talk/browser";

const part = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const [lines, items, total, order, state, call, talk, form, text] = [part("lines"), part("items"), part("total"), part("order"), part("state"), part<HTMLButtonElement>("call"), part<HTMLSelectElement>("talk"), part<HTMLFormElement>("type"), part<HTMLInputElement>("text")];

const client = new Client({ transport: new WebSocketTransport({ url: `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws` }), throwOnError: true });
const STATES = { listening: "I listen", hearing: "You talk", thinking: "One moment", speaking: "I talk. Talk to stop me" } as const;

function line(words: string, me: boolean): void {
  const item = document.createElement("li");
  item.textContent = words;
  if (me) item.className = "me";
  lines.append(item);
  item.scrollIntoView({ block: "nearest" });
}

function show({ heard, say, view }: VoiceTurn): void {
  if (heard !== undefined) line(heard, true);
  for (const sentence of say) line(sentence, false);
  const now = view as OrderView | undefined;
  order.hidden = now === undefined;
  if (now === undefined) return;
  items.replaceChildren(
    ...now.lines.map((each) => {
      const item = document.createElement("li");
      const price = document.createElement("span");
      price.textContent = each.total;
      item.append(each.text, price);
      return item;
    }),
  );
  total.textContent = now.total;
}

const failed = (error: unknown): void => {
  state.textContent = `The talk stopped: ${error instanceof Error ? error.message : "an unknown error"}`;
};

let voice: VoiceTalk | undefined;
call.addEventListener("click", () => void toggle().catch(failed));
async function toggle(): Promise<void> {
  if (voice !== undefined) return voice.stop();
  call.disabled = true;
  // A talk by voice ends the typed talk before it
  next(clear);
  await turns;
  let audio: AudioContext | undefined;
  let stream: MediaStream | undefined;
  const release = async (): Promise<void> => {
    for (const track of stream?.getTracks() ?? []) track.stop();
    await audio?.close();
    call.disabled = false;
    call.textContent = "Start with the microphone";
  };
  try {
    audio = new AudioContext({ sampleRate: SOUND_RATE });
    // The browser takes the voice of the page out of the sound, so the shop does not hear itself
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    const context = audio;
    voice = await startVoiceTalk({
      client,
      talk: talk.value,
      audio: context,
      source: context.createMediaStreamSource(stream),
      microphone: (name) => new AudioWorkletNode(context, name) as never,
      workletUrl: "/worklet.js",
      listen: { language: "en" },
      onTurn: show,
      onState: (now) => (state.textContent = STATES[now]),
    });
  } catch (error) {
    await release();
    throw error;
  }
  call.disabled = false;
  call.textContent = "Stop";
  try {
    await voice.ended;
    state.textContent = "The talk ended";
  } finally {
    voice = undefined;
    await release();
  }
}

// The same talk with typed text, for a computer with no speech engine
interface Answer extends VoiceTurn {
  readonly state: unknown;
}
let typed: unknown;
// One turn at a time: each turn starts from the state of the turn before
let turns: Promise<void> = Promise.resolve();
const next = (step: () => Promise<void> | void): void => void (turns = turns.then(step).catch(failed));
function clear(): void {
  typed = undefined;
  lines.replaceChildren();
  order.hidden = true;
}
talk.addEventListener("change", () => next(clear));
form.addEventListener("submit", (event) => {
  event.preventDefault();
  const words = text.value.trim();
  if (words === "" || voice !== undefined || call.disabled) return;
  text.value = "";
  const name = talk.value;
  next(async () => {
    typed ??= ((await client.call({ service: "talk", operation: "start" }, { talk: name })) as Answer).state;
    const answer = (await client.call({ service: "talk", operation: "turn" }, { talk: name, state: typed, text: words })) as Answer;
    show({ ...answer, heard: words });
    typed = answer.done ? undefined : answer.state;
    state.textContent = answer.done ? "The order is complete" : "Ready";
  });
});
