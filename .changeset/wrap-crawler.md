---
"@procedures/crawler": patch
---

A new wrap made from the types of its home: `@procedures/crawler` has the functions of `polite-crawler`. It reads robots.txt, HTML, opening hours, sitemaps and the headers of an answer.

Nine procedures are written by hand. `crawler.open` opens a crawler on a folder and gives its handle. `crawler.fetch`, `crawler.crawl` and `crawler.discover` read the web politely. `crawler.find`, `crawler.read`, `crawler.verify`, `crawler.versions` and `crawler.diff` read the pages that the crawler keeps. `createCrawlerModule({ open })` takes the function of the host that opens a crawler.

PATCH: before 1.0.0, a backward-compatible feature raises PATCH. The new package adds procedures and changes no procedure of another package.
