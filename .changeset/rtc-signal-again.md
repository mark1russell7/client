---
"@procedures/rtc": patch
---

A call sends a signal again when its relay call fails, for example on a cut connection. Before, the call dropped the signal. One lost offer or answer kept the connection in the state `new`, with no end. The waits are the new export `SIGNAL_WAITS` of `@procedures/rtc/browser`. A refused signal does not go again. A second copy of an offer or an answer, from a sender that lost the reply, does nothing.
