---
"@procedures/rtc": patch
---

A call in the browser connects also when one signal is lost with no error. A connection that stays in the state `new` for 5 seconds gets one more offer, with new ICE names, and again until the connection is there. Each offer has a number in its signal, and an answer has the number of its offer, so a late answer to an old offer changes nothing. An older page gives no number, and its signals work as before. A counter and log records tell of each second offer and of each failure of a call. New exports: `NEW_WAIT` and `newWait()`. PATCH: an additive change before 1.0.0.
