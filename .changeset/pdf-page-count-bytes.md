---
"@procedures/browser": patch
---

`pdfPageCount` scans the bytes of the file, and only the top level of each dictionary becomes a string. Before, it made one latin1 string of the whole file, so a PDF of more than approximately 512 MB gave the error `ERR_STRING_TOO_LONG`. A test holds each string of the read under 1 KB for a file with 8 MB of stream data.
