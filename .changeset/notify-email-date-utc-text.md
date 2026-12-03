---
"@procedures/notify": patch
---

`emailDate` gets the date of a mail header from `utcText` of `@mark1russell7/algebra/clock`, the home of civil time. For an instant that is not finite, or not in the years 1900 to 9999, `emailDate` and `emailRaw` throw a `RangeError`. Before, the message got the header `Date: Invalid Date`. `sendEmail` gives such an instant as a failure of the kind `invalid`, and does not call the transport.
