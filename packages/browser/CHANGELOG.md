# @procedures/browser

## 0.77.3

### Patch Changes

- cfec49f: The packages use the shared functions of `@procedures/shell` for the start of a program and for a lock file.
  
  - schtasks and tailscale read the error code of a start, and not its text. An output with the same words is no failed start.
  - PowerShell and pdf use `programNotFound` of `@procedures/shell/cli`. It reads the error code of a start first.
  - The schedule store uses the lock of `@procedures/shell/lock`. It takes over at once the lock of a process that stopped. Before, it waited for the age of the lock. A change whose lock another process took gives the error `LOCKED` and does not write.
  - The browser search uses only the absolute folders of `PATH`.
  - The span of a git push or fetch has the code of the start error.
  - `@procedures/client/observed` has the function `createDurationHistograms`.
  
  One point is deprecated: each value of the `env` of a `NetworkGitCommand` is a text. In a later version, a value can be undefined, which removes the variable of the host.
  
  PATCH: repairs and one new optional export, before 1.0.0.
- Updated dependencies [8222ce9]
- Updated dependencies [a3cf3ce]
- Updated dependencies [cfec49f]
- Updated dependencies [8222ce9]
  - @procedures/http@0.77.4
  - @procedures/shell@0.79.0

## 0.77.2

### Patch Changes

- 0403197: A browser that does not end on SIGTERM gets SIGKILL after a grace, and the close of the session waits for its end. Before, such a browser continued to run.
- Updated dependencies [965ab80]
- Updated dependencies [0403197]
  - @procedures/http@0.77.2
  - @procedures/shell@0.78.0

## 0.77.1

### Patch Changes

- 28ba78a: The atomic write of a file has one home, the entry `./atomic` of `@mark1russell7/files`.
  
  - `@procedures/fs/files` exports `writeFileAtomic()` and `writeFileAtomicSync()` from the home. The names and the options are the same.
  - A close of the temporary file that fails does not close the same descriptor two times.
  - The file stores of `@procedures/store` and the kept tiles of `@procedures/geo` use the function of the home. The program store now flushes its file to the disk before the rename.
  - An archive, a download of S3, a shot of a page and a copy of a database try the last rename again while Windows holds the target.
- Updated dependencies [68695ef]
- Updated dependencies [68695ef]
  - @procedures/http@0.77.1

## 0.77.0

### Patch Changes

- Updated dependencies [ffefde2]
- Updated dependencies [06c78a4]
  - @procedures/shell@0.77.0
  - @procedures/http@0.77.0

## 0.76.6

### Patch Changes

- @procedures/shell@0.76.6
  - @procedures/http@0.76.6

## 0.76.5

### Patch Changes

- 539495b: Add `watchNetwork`: the wait for a quiet network that does not count the streams of a page. The option `isStream` of `takeShots` uses it, so a page with an open stream does not take its whole time limit.
- 5a84abf: The range of each package of this repository in `dependencies` is a caret range (`^`), and not one exact version. An app that installs two packages of this repository can then get one copy of a shared package.
  
  `lib.new` gives a new package the caret range too, and `lib.audit` tells the correct link for each kind of dependency.
  
  A replacement text comes from a function, so a value with a pattern such as `$&` stays as it is.
- Updated dependencies [5a84abf]
- Updated dependencies [539495b]
  - @procedures/http@0.76.5
  - @procedures/shell@0.76.5

## 0.76.4

### Patch Changes

- Updated dependencies [4bf7336]
  - @procedures/shell@0.76.4
  - @procedures/http@0.76.4

## 0.76.3

### Patch Changes

- 105a502: `takeShots(plan, options)` takes the screenshots of many pages of one site, in one browser of Playwright, and `findEdge(options)` finds Microsoft Edge only.
  
  A shot that fails keeps its old file. The result has each failure with its cause, and the plan is one span with one child for each shot.
- Updated dependencies [105a502]
  - @procedures/shell@0.76.3
  - @procedures/http@0.76.3

## 0.76.2

### Patch Changes

- @procedures/shell@0.76.2
  - @procedures/http@0.76.2

## 0.76.1

### Patch Changes

- @procedures/shell@0.76.1
  - @procedures/http@0.76.1

## 0.76.0

### Patch Changes

- @procedures/shell@0.76.0
  - @procedures/http@0.76.0

## 0.75.1

### Patch Changes

- @procedures/shell@0.75.1
  - @procedures/http@0.75.1

## 0.75.0

### Patch Changes

- Updated dependencies [05a2b6a]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
  - @procedures/shell@0.75.0
  - @procedures/http@0.75.0

## 0.74.1

### Patch Changes

- Updated dependencies [17acd86]
  - @procedures/shell@0.74.1
  - @procedures/http@0.74.1

## 0.74.0

### Minor Changes

- 20898a9: A render starts the next found browser one time when a browser makes no file. During an update, Edge ends with the exit code 0 and makes no file, though Chrome works with the same flags. The field `noFileFrom` of the result names the browser that made no file. When the two browsers fail, the error names each one and its cause.
  
  A browser that `executable`, `PDF_BROWSER` or `CHROME_PATH` names gets no second try. The new function `findBrowsers` gives each found browser in the order of `findBrowser`. It has the new optional option `realPath`.
  
  A MINOR: a new export, a new optional option and a new optional field. The calls of before keep their result.

### Patch Changes

- b161e9f: A table column of the type `file`: a cell holds media documents.
  
  - A cell of the type `file` is a list of names of media documents. The datastore refuses each other value.
  - The procedures `datastore.file.list` and `datastore.file.read` give the files of a cell and their bytes. The rights of a file are the rights of its row. The host gives them with the new option `files` of `createDatastoreModule`.
  - The new entry `@procedures/datastore/file-cell` is the client part: the upload after a drop, the value of the cell, the read of a file, and the types that a page can open.
  - The store of `@procedures/media/store` has the method `open`. It gives the status of a document to a host with no owner token.
  - `@procedures/browser` exports `CdpConnection`, for a test that drops a file or clicks.
  - The right `tables.read` of an app permits the two new procedures.
  
  A patch: the rule for 0.x gives a PATCH for a new feature.
- 20898a9: New: `launchChromium(chromium, options)` starts the bundled Chromium of Playwright, then the browser of the system. When no browser starts, its `BrowserLaunchError` names the build that Playwright wants, the installed builds and the system browser. `chromiumBuilds` and `playwrightBrowsersFolder` give the parts of that answer.
- 20898a9: `renderScreenshot` and `renderScreenshotBytes` give the page the width that `size` asks for. Before, the flag `--window-size` set the size, and a page of 390 px had the layout of approximately 500 px, because the window of a browser has a minimum width. The size comes from the Chrome DevTools Protocol, as for `session.screenshot`.
  
  New, with the old behavior as the default: the option `launcher` of a screenshot, the options `budget` and `errorPage` of `session.screenshot`, and one command span for each browser of a session. A session keeps the scale of the flag `--force-device-scale-factor`. `@procedures/shell/command` exports `startCommandSpan` for a program that a package starts with `spawnProgram`.
  
  Deprecated: `screenshotArgs`, and the option `runner` of a screenshot. With `runner`, the flags still set the size.
- Updated dependencies [c8c697b]
- Updated dependencies [20898a9]
- Updated dependencies [20898a9]
  - @procedures/shell@0.74.0
  - @procedures/http@0.74.0

## 0.73.0

### Patch Changes

- @procedures/shell@0.73.0
  - @procedures/http@0.73.0

## 0.72.0

### Patch Changes

- Updated dependencies [6ec35b3]
  - @procedures/shell@0.72.0
  - @procedures/http@0.72.0

## 0.71.5

### Patch Changes

- @procedures/shell@0.71.5
  - @procedures/http@0.71.5

## 0.71.4

### Patch Changes

- @procedures/shell@0.71.4
  - @procedures/http@0.71.4

## 0.71.3

### Patch Changes

- @procedures/shell@0.71.3
  - @procedures/http@0.71.3

## 0.71.2

### Patch Changes

- @procedures/shell@0.71.2
  - @procedures/http@0.71.2

## 0.71.1

### Patch Changes

- @procedures/shell@0.71.1
  - @procedures/http@0.71.1

## 0.71.0

### Patch Changes

- Updated dependencies [51b59ce]
- Updated dependencies [9cfa8af]
  - @procedures/shell@0.71.0
  - @procedures/http@0.71.0

## 0.70.11

### Patch Changes

- @procedures/shell@0.70.11
  - @procedures/http@0.70.11

## 0.70.10

### Patch Changes

- @procedures/shell@0.70.10
  - @procedures/http@0.70.10

## 0.70.9

### Patch Changes

- @procedures/shell@0.70.9
  - @procedures/http@0.70.9

## 0.70.8

### Patch Changes

- @procedures/shell@0.70.8
  - @procedures/http@0.70.8

## 0.70.7

### Patch Changes

- @procedures/shell@0.70.7
  - @procedures/http@0.70.7

## 0.70.6

### Patch Changes

- @procedures/shell@0.70.6
  - @procedures/http@0.70.6

## 0.70.5

### Patch Changes

- @procedures/shell@0.70.5
  - @procedures/http@0.70.5

## 0.70.4

### Patch Changes

- @procedures/shell@0.70.4
  - @procedures/http@0.70.4

## 0.70.3

### Patch Changes

- @procedures/shell@0.70.3
  - @procedures/http@0.70.3

## 0.70.2

### Patch Changes

- @procedures/shell@0.70.2
  - @procedures/http@0.70.2

## 0.70.1

### Patch Changes

- Updated dependencies [1aff15d]
  - @procedures/shell@0.70.1
  - @procedures/http@0.70.1

## 0.70.0

### Patch Changes

- @procedures/shell@0.70.0
  - @procedures/http@0.70.0

## 0.69.10

### Patch Changes

- Updated dependencies [cce6d48]
  - @procedures/shell@0.69.10
  - @procedures/http@0.69.10

## 0.69.9

### Patch Changes

- @procedures/shell@0.69.9
  - @procedures/http@0.69.9

## 0.69.8

### Patch Changes

- @procedures/shell@0.69.8
  - @procedures/http@0.69.8

## 0.69.7

### Patch Changes

- @procedures/shell@0.69.7
  - @procedures/http@0.69.7

## 0.69.6

### Patch Changes

- @procedures/shell@0.69.6
  - @procedures/http@0.69.6

## 0.69.5

### Patch Changes

- @procedures/shell@0.69.5
  - @procedures/http@0.69.5

## 0.69.4

### Patch Changes

- 140afd7: `pdfPageCount` scans the bytes of the file, and only the top level of each dictionary becomes a string. Before, it made one latin1 string of the whole file, so a PDF of more than approximately 512 MB gave the error `ERR_STRING_TOO_LONG`. A test holds each string of the read under 1 KB for a file with 8 MB of stream data.
- @procedures/shell@0.69.4
  - @procedures/http@0.69.4

## 0.69.3

### Patch Changes

- Updated dependencies [2db33f1]
  - @procedures/http@0.69.3
  - @procedures/shell@0.69.3

## 0.69.2

### Patch Changes

- @procedures/shell@0.69.2
  - @procedures/http@0.69.2

## 0.69.1

### Patch Changes

- @procedures/shell@0.69.1
  - @procedures/http@0.69.1

## 0.69.0

### Patch Changes

- @procedures/shell@0.69.0
  - @procedures/http@0.69.0

## 0.68.19

### Patch Changes

- @procedures/shell@0.68.19
  - @procedures/http@0.68.19

## 0.68.18

### Patch Changes

- @procedures/shell@0.68.18
  - @procedures/http@0.68.18

## 0.68.17

### Patch Changes

- @procedures/shell@0.68.17
  - @procedures/http@0.68.17

## 0.68.16

### Patch Changes

- d3e6749: The new function `openBrowserSession()` starts one headless browser for many pages. `withBrowserSession()` also closes the browser after its work, also after an error. Each page opens in a new tab over the Chrome DevTools Protocol, and the tab closes after its file. `session.printPdf()` prints a page with the settings of `renderPdf()`. `session.screenshot()` takes a picture of a page.
  
  `session.launches` gives the number of browsers that the session started. With a session, a print of 143 pages starts 1 browser, not 143 browsers.
- @procedures/shell@0.68.16
  - @procedures/http@0.68.16

## 0.68.15

### Patch Changes

- @procedures/shell@0.68.15
  - @procedures/http@0.68.15

## 0.68.14

### Patch Changes

- @procedures/shell@0.68.14
  - @procedures/http@0.68.14

## 0.68.13

### Patch Changes

- @procedures/shell@0.68.13
  - @procedures/http@0.68.13

## 0.68.12

### Patch Changes

- Updated dependencies [382be9d]
  - @procedures/shell@0.68.12
  - @procedures/http@0.68.12

## 0.68.11

### Patch Changes

- @procedures/shell@0.68.11
  - @procedures/http@0.68.11

## 0.68.10

### Patch Changes

- Updated dependencies [a47f3df]
- Updated dependencies [c2899fe]
  - @procedures/http@0.68.10
  - @procedures/shell@0.68.10

## 0.68.9

### Patch Changes

- @procedures/shell@0.68.9
  - @procedures/http@0.68.9

## 0.68.8

### Patch Changes

- @procedures/shell@0.68.8
  - @procedures/http@0.68.8

## 0.68.7

### Patch Changes

- 24073a8: On Windows, `findBrowser` finds Chrome and Chromium before Edge (issue #756). Edge 158 on Windows exits with the code 0 and makes no PDF file, so `renderPdf` failed on a host with Edge and Chrome. The `PATH` search of Windows also gives `chrome.exe` before `msedge.exe`. `PDF_BROWSER` and `CHROME_PATH` still come first.
- @procedures/shell@0.68.7
  - @procedures/http@0.68.7

## 0.68.6

### Patch Changes

- @procedures/shell@0.68.6
  - @procedures/http@0.68.6

## 0.68.5

### Patch Changes

- @procedures/shell@0.68.5
  - @procedures/http@0.68.5

## 0.68.4

### Patch Changes

- @procedures/shell@0.68.4
  - @procedures/http@0.68.4

## 0.68.3

### Patch Changes

- @procedures/shell@0.68.3
  - @procedures/http@0.68.3

## 0.68.2

### Patch Changes

- @procedures/shell@0.68.2
  - @procedures/http@0.68.2

## 0.68.1

### Patch Changes

- 57017a0: The new function `pdfPageCount(bytes)` gives the number of pages of a PDF file. It reads the page tree of the last trailer, the plain objects, and the object streams with no filter or with the filter `/FlateDecode`. Its time and memory grow linearly with the size of the file. A print gate uses it to make sure that each sheet of a document fits on one page.
- @procedures/shell@0.68.1
  - @procedures/http@0.68.1

## 0.68.0

### Patch Changes

- @procedures/shell@0.68.0
  - @procedures/http@0.68.0

## 0.67.0

### Patch Changes

- @procedures/shell@0.67.0
  - @procedures/http@0.67.0

## 0.66.0

### Patch Changes

- @procedures/shell@0.66.0
  - @procedures/http@0.66.0

## 0.65.0

### Patch Changes

- @procedures/shell@0.65.0
  - @procedures/http@0.65.0

## 0.64.0

### Patch Changes

- @procedures/shell@0.64.0
  - @procedures/http@0.64.0

## 0.63.0

### Patch Changes

- @procedures/shell@0.63.0
  - @procedures/http@0.63.0

## 0.62.1

### Patch Changes

- @procedures/shell@0.62.1
  - @procedures/http@0.62.1

## 0.62.0

### Patch Changes

- @procedures/shell@0.62.0
  - @procedures/http@0.62.0

## 0.61.0

### Patch Changes

- @procedures/shell@0.61.0
  - @procedures/http@0.61.0

## 0.60.1

### Patch Changes

- Updated dependencies [d472a8b]
  - @procedures/shell@0.60.1
  - @procedures/http@0.60.1

## 0.60.0

### Patch Changes

- Updated dependencies [7250ac5]
  - @procedures/shell@0.60.0
  - @procedures/http@0.60.0

## 0.59.1

### Patch Changes

- @procedures/shell@0.59.1
  - @procedures/http@0.59.1

## 0.59.0

### Patch Changes

- @procedures/shell@0.59.0
  - @procedures/http@0.59.0

## 0.58.2

### Patch Changes

- @procedures/shell@0.58.2
  - @procedures/http@0.58.2

## 0.58.1

### Patch Changes

- @procedures/shell@0.58.1
  - @procedures/http@0.58.1

## 0.58.0

### Patch Changes

- @procedures/shell@0.58.0
  - @procedures/http@0.58.0

## 0.57.0

### Patch Changes

- @procedures/shell@0.57.0
  - @procedures/http@0.57.0

## 0.56.0

### Patch Changes

- 7498bc1: `@procedures/http` has a local forward proxy that applies the host policy to each request of another program. `@procedures/browser` uses it for the new option `hostPolicy` of each render. The change adds names and is backward compatible, so it is a patch.
  
  - `startPolicyProxy({ policy, onRefusal })` starts the proxy on `127.0.0.1`, on a free port. It gives `host`, `port`, `url`, `refusals`, `requests` and `close()`.
  - The proxy takes `CONNECT` tunnels and plain requests with an absolute `http:` URL. It examines each host with `checkHost`, and connects only to the checked addresses.
  - A refused host gets the status 403. `refusals` keeps the first `MAX_PROXY_REFUSALS` refusals, and `onRefusal` gets each refusal.
  - The options `hostPolicy` and `onHostRefusal` of each render start the proxy for the run, and stop it at the end, also after an error.
  - `policyProxyArgs(proxyUrl)` gives the flags of the browser: the proxy, the bypass rule `<-loopback>`, no QUIC, no UDP for WebRTC and no DNS look-up.
  - With `hostPolicy`, a flag of `args` that can undo these flags gives an error before the browser starts.
  - A Chrome or Edge policy of the computer (`ProxySettings` or `ProxyMode`) replaces `--proxy-server` with no error. Thus a render of an `http:` or `https:` URL fails when the proxy gets no request.
  - `@procedures/browser` now depends on `@procedures/http`.
- 13996cf: An automated dependency update changes the shipped files, so this PATCH ships them.
- Updated dependencies [7498bc1]
- Updated dependencies [13996cf]
  - @procedures/http@0.56.0
  - @procedures/shell@0.56.0

## 0.55.2

### Patch Changes

- a86b44f: `@procedures/browser` finds and reads the bookmarks files of the profiles of Chrome, Edge and Chromium, and gives a screenshot as bytes. The change adds names and is backward compatible, so it is a patch.
  
  - `browserDataFolders(platform, env, home, browsers)` gives the folder of the user data of each browser on each platform.
  - `findBookmarkFiles(folders, files)` finds the files `Bookmarks` and `AccountBookmarks` of each profile, with the names of the profiles.
  - Each file has its browser and its size. Its id is `<browser>:<profile folder>:<file name>`, so the files of two browsers have different ids.
  - `readBookmarkFile(file, files, options)` reads and parses a file. It refuses a file over `MAX_BOOKMARKS_BYTES` before the read.
  - `parseChromeBookmarks(value, options)` reads the JSON of a bookmarks file. It gives the folders with their sites, and a problem for each part that it cannot read.
  - The new entry `@procedures/browser/bookmarks` has the parser and its types, with no Node built-in. A page can use it.
  - `renderScreenshotBytes(options)` gives the picture as a `Uint8Array`. It removes its temporary folder, also after an error.
  - Each render removes its work folder through one helper. A removal that fails does not hide the result or the error of the render. Without `output`, the file is in its own temporary folder.
- @procedures/shell@0.55.2

## 0.55.1

### Patch Changes

- @procedures/shell@0.55.1

## 0.55.0

### Patch Changes

- Updated dependencies [2918e97]
  - @procedures/shell@0.55.0

## 0.54.1

### Patch Changes

- a3efa7e: The new package `@procedures/browser` is the home of the renders of a page with a Chromium browser that is already installed. It has `findBrowser`, one headless run for each render, `renderPdf` and the new `renderScreenshot`.
  
  - `renderScreenshot` loads an address, an HTML text or an HTML file in a window of a given size. It writes a PNG, JPEG or WebP picture of the window. The extension of the output sets the format.
  - It accepts only an `http:`, `https:` or `file:` address, so a flag cannot get into the argv of the browser.
  - The headless run is written one time. The two renders give only their flags and the check of their file.
  
  `@procedures/pdf` gives the same names again from `@procedures/browser`, so no caller breaks. Its procedure `pdf.render` does not change.
  
  PATCH: before 1.0.0, a new package and a new feature raise PATCH. The exports and the behavior of `@procedures/pdf` do not change.
- @procedures/shell@0.54.1
