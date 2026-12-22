---
"@procedures/browser": patch
---

New: `launchChromium(chromium, options)` starts the bundled Chromium of Playwright, then the browser of the system. When no browser starts, its `BrowserLaunchError` names the build that Playwright wants, the installed builds and the system browser. `chromiumBuilds` and `playwrightBrowsersFolder` give the parts of that answer.
