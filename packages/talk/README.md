# @procedures/talk

This package gives talks by voice with a person: a dialog of turns, an order from a menu, and a helper with prepared notes.

A talk is code and data. A language model can read the words of a person, and it writes no sentence and no price.

## Entries

| Entry | Contents | Runs in |
| --- | --- | --- |
| `.` | The procedures `talk.start` and `talk.turn`, the order talk and the notes talk. | each platform |
| `./module` | The module of the procedures. | each platform |
| `./dialog` | `runDialog()`: the turns over a stream of texts and a voice. | each platform |
| `./browser` | `startVoiceTalk()`: a talk with a microphone and the procedures of `@procedures/speech`. | the browser |
| `./worklet` | `registerMicrophone()`: the processor of the microphone for an `AudioWorklet`. | the browser |

## A talk on a host

```ts
import { createRegistry } from "@procedures/client";
import { createSpeechModule } from "@procedures/speech";
import { createOrderTalk, createTalkModule, readMenu } from "@procedures/talk";

const menu = readMenu({
  format: "talk-menu/1",
  name: "Sample Cafe",
  money: { unit: "USD", digits: 2, whole: ["dollar", "dollars"], part: ["cent", "cents"] },
  items: [{ id: "tea", name: "tea", sizes: [{ id: "small", name: "small", price: 250 }, { id: "large", name: "large", price: 325 }], options: ["lemon"] }],
  options: [{ id: "lemon", name: "lemon", price: 40 }],
});
createRegistry(createSpeechModule(), createTalkModule({ talks: { cafe: createOrderTalk({ menu }) } }));
```

- `talk.start` gives the first state and the greeting. `talk.turn` takes the state and a text, and gives the sentences and the next state.
- The state goes with each call, so the host keeps nothing. The host checks each state that comes back.
- A caller can change its own state. A shop that takes real orders must keep the state on its host.

## The order

- An order holds ids and counts, and no price. `receiptOf()` calculates each price from the menu.
- Each price is a whole number of the smallest coin, so each sum is exact.
- The code writes each sentence from the menu and the order. The talk reads the full order back, with each price and the total.
- The order is complete only after the person hears all of it and says yes. A change after the read-back starts a new read-back.
- `unheard` of `talk.turn` is the count of the last sentences that the person did not hear. A yes before the total starts a new read-back.
- An item, a size or an option that the menu does not have changes nothing, and the talk tells the reason.

`understandOrder()` reads the words of a person with rules. It knows the words of the menu and a small set of English verbs.

`understandWithModel()` asks a language model through `llm.structured` of `@procedures/llm`. A local model is enough.

- The model gives acts with ids. Its instruction has no price, and the schema of its answer has no field for a price or a sentence.
- When the model fails or is too slow, the rules read the text.

## A helper with prepared notes

`createNotesTalk()` gives a helper for a meeting. It is silent until a person says its name. Then it says the note that agrees best with the question.

A question is about a note when it has a word of its title or of its `words`. The helper says only the text of a note. With no note about the question, it says that it has none.

## The dialog

- The person has the right of way: the voice stops at once when the person starts to speak.
- A sound with no words, for example a cough, also stops the voice. The voice then says the rest.
- A chunk of sound whose call fails goes again with the same number. A cut stream of events starts again after the last event.
- The voice waits while a sound of the person has no text yet.
- `startVoiceTalk()` takes a node of Web Audio as its source. The demo and its test use a microphone. No test connects it to a call.

## The demo

The demo takes the order of a pizza shop that does not exist. All the names and prices are made up, and no order goes to a shop.

1. Install whisper.cpp with a model, and a voice. The README of `@procedures/speech` tells how the search finds them.
2. Build the packages: `pnpm --filter "@procedures/talk..." build`.
3. Start the demo: `pnpm --filter @procedures/talk demo`.
4. Open the address that it prints, and push "Start with the microphone".

- Wear headphones when the shop hears itself. The browser takes the echo out of most sounds, and not out of all of them.
- Use a browser that changes the sample rate of a microphone, for example Chromium. Firefox can refuse a microphone at 16 kHz.
- `--engine` and `--voice` choose the voice. `--model http://127.0.0.1:8080` lets a local `llama-server` read the order.
- With no speech engine, type the order into the page.
- The page can call only the procedures of the talk. It cannot start a program of the host.

## Telemetry

- Each call has the span and the metrics of `@procedures/client`.
- The counter `procedures.talk.turns` counts the turns by the kind of the talk and by the outcome: `said`, `silent` or `done`.
- The counter and the log record `procedures.talk.model.failed` tell that the rules read a text because the model failed.
- A page has its own signals. `procedures.talk.wait` is the time from a text of the person to the first sound of the answer.
- `procedures.talk.interruptions` counts the sentences that the person cut, and `procedures.talk.retries` counts the calls that go again.
- `procedures.talk.ends` counts the ends of the talks of a page: `done`, `stopped` or `failed` with `error.type`.
- No signal holds a text of the person, a state or the name of a talk.
