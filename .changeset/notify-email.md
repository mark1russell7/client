---
"@procedures/notify": patch
---

Email: `notify.email.send` sends a plain text message through an SMTP server. The entry `./email` builds the message (RFC 5322, UTF-8, encoded words, a base64 body) and refuses a line break in a header value. The entry `./email-smtp` sends it with nodemailer. A failure is a value with a kind: `connection`, `timeout`, `throttled`, `auth`, `refused` or `invalid`. The password comes from an environment variable that starts with `SMTP_` or `MAIL_`.
