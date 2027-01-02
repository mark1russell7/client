/** The flags that each headless start of this package has. */

/** The flags of a start that loads one page with no window and no sound. */
export const HEADLESS_FLAGS: readonly string[] = [
  "--headless",
  "--disable-gpu",
  "--no-first-run",
  "--no-default-browser-check",
  "--hide-scrollbars",
  "--mute-audio",
  // These flags stop a part of the traffic that is not of the page. Google Chrome still asks its maker for the time, the sign-in and the search
  "--disable-background-networking",
  "--disable-component-update",
  "--disable-sync",
];

/** This function gives the headless flags and the flag of the profile. A separate profile keeps the run apart from a browser that the user has open. */
export function headlessFlags(profile: string): string[] {
  return [...HEADLESS_FLAGS, `--user-data-dir=${profile}`];
}
