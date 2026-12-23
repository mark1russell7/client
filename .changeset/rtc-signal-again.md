---
"@procedures/rtc": patch
---

A join of a call starts with one offer, from the impolite side. Before, the two sides made an offer at the same time, and the polite side rolled back its own offer. In Chromium on a loaded computer, the polite side then sometimes gave no ICE candidate, and the two connections stayed in the state `new`, with no error. The polite side makes the first offer when none comes for `OFFER_WAIT`, a new export of `@procedures/rtc/browser`.

A call also sends a signal again when its relay call fails, for example on a cut connection. Before, the call dropped the signal, and a lost offer or answer stopped the connection. The waits are the new export `SIGNAL_WAITS`. A refused signal does not go again. A second copy of an offer or an answer, from a sender that lost the reply, does nothing.
