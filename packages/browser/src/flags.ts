/** The flags that each headless start of this package has. */

/** The flags of a start that loads one page with no window, no sound and no request of its own. */
export const HEADLESS_FLAGS: readonly string[] = [
  "--headless",
  "--disable-gpu",
  "--no-first-run",
  "--no-default-browser-check",
  "--hide-scrollbars",
  "--mute-audio",
  // The browser then sends no request to the services of its maker: these requests are not requests of the page
  "--disable-background-networking",
  "--disable-component-update",
  "--disable-sync",
];

/** This function gives the headless flags and the flag of the profile. A separate profile keeps the run apart from a browser that the user has open. */
export function headlessFlags(profile: string): string[] {
  return [...HEADLESS_FLAGS, `--user-data-dir=${profile}`];
}
