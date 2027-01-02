---
"@procedures/speech": patch
---

Speech to text as a live stream: a person talks, and the text of each sentence comes while the sound goes on.

- `speech.live.start`, `speech.live.push`, `speech.live.follow` and `speech.live.stop` are the four procedures.
- `speech.live.follow` streams an event when a person starts to speak, and an event with the text of each sentence.
- A lost, repeated or early chunk does not change the text. A follow that starts again in less than two minutes after a cut connection loses no sentence.
- The histogram `procedures.speech.live.delay` has the wait for the text of each sentence.
- The entry `./parse` has the cut of a sound into sentences (`createSentenceCutter`), for a browser.

PATCH: new procedures and exports before 1.0.0, and no change of an old one.
