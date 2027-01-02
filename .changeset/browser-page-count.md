---
"@procedures/browser": patch
---

`pdfPageCount` gives the correct count of a PDF file with an attached PDF file.

- The length of a stream can be a reference to a number object. The function reads that number, also from an object stream and also when it comes after the stream. Before, the function gave the page count of the attached file, with no error.
- When the function does not find the length, and the data of the stream has an object with a stream, it gives an error.

PATCH: a repair of a wrong count, before 1.0.0.
