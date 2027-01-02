---
"@procedures/speech": patch
---

A spoken talk: a voice says an answer while the answer still arrives, and a new sentence stops it.

- The new entry `@procedures/speech/talk` has `runTalk`. The host gives the words of the person, the answer, the voice and the player.
- The voice pauses when a person starts to speak. A sound with no words lets it go on, and a new sentence starts the next turn.
- Each turn gives its text, the sentences that the person heard, and its end: `done`, `stopped` or `failed`.
- The histogram `procedures.speech.talk.delay` has the wait from the end of a sentence to the first sound. Each turn is one span.
- `createSpokenCutter` gives the complete sentences of a text that arrives in parts.
- The histogram `procedures.speech.talk.duration` has each turn with its end.
- `speech.say` cuts a list at its items. The number of an item and an initial stay with the text after them, so "1." is no longer a sound of its own.

PATCH: a new entry before 1.0.0, and no change of an old one.
