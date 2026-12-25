---
"@procedures/archive": patch
---

The list of a tar or tar.gz archive is `listTarEntries` of `@mark1russell7/files/archive`, and the local reader is gone. The list refuses an archive that two tar programs read in two ways. An error of one entry now names the entry. The limit of bytes of an extract also counts the extended headers of the archive, which hold long names.
