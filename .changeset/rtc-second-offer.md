---
"@procedures/rtc": patch
---

A call connects also when one signal is lost.

- A connection that stays in the state `new` for 5 seconds makes a new offer. The impolite side is first, and the polite side waits 2 seconds more. Before, a lost offer or a lost answer left the connection in the state `new`.
- When the offer or the answer of an ICE restart is lost, the next restart makes a new offer. Before, that side waited for an answer with no end.
- The new functions `onNewWait` and `newWait`, the type `NewConnection` and the constant `NEW_WAIT` hold the rule.
- A candidate that comes before its offer waits for the next description, and it gives no error.
- A copy of an offer gets the same answer again.
- `onDescription` ignores an answer when no offer is open. Before, the browser refused such an answer, and the call showed an error.

PATCH: a repair and new exports, before 1.0.0.
