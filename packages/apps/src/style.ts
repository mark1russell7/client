/**
 * The style and the instructions of an app: two optional fields of the `app/1` manifest.
 *
 * - `theme` has an accent, a font and corners. Each value is an id of a list here, so a manifest has no color value and no CSS.
 * - A host gives each id its tokens, for example custom properties for light and for dark. `themeTokens` joins the tokens of a theme.
 * - `instructions` is a text that an agent reads before it changes the app.
 *
 * The module has no I/O.
 */

/** The choices of each part of a theme, in the order of a form. A theme with no value for a part keeps the style of the host. */
export const THEME_CHOICES = {
  accent: [
    { id: "blue", title: "Blue" },
    { id: "green", title: "Green" },
    { id: "violet", title: "Violet" },
    { id: "amber", title: "Amber" },
    { id: "red", title: "Red" },
  ],
  font: [
    { id: "condensed", title: "Condensed" },
    { id: "mono", title: "Mono" },
  ],
  corners: [
    { id: "square", title: "Square" },
    { id: "round", title: "Round" },
  ],
} as const;

/** A part of a theme. */
export type ThemePart = keyof typeof THEME_CHOICES;

/** The parts of a theme, in the order of a form. */
export const THEME_PARTS: readonly ThemePart[] = ["accent", "font", "corners"];

/** The id of a choice of a part. */
export type ThemeId<Part extends ThemePart> = (typeof THEME_CHOICES)[Part][number]["id"];

/** The theme of an app: one id for each part that is not the style of the host. A theme has one part at least. */
export type AppTheme = { readonly [Part in ThemePart]?: ThemeId<Part> };

/** The most characters of the instructions of an app. */
export const MAX_INSTRUCTIONS = 4000;

/**
 * This function gives the problem of a text of instructions in words, or `undefined` for a good text. It has the rule of the manifest.
 * A host uses it for instructions with no manifest, for example the text of one person. `checkApp` examines the text of a manifest.
 */
export function instructionsProblem(text: unknown): string | undefined {
  if (typeof text !== "string" || text.trim() === "") return "The instructions are a text that is not empty.";
  // The limit of the manifest counts characters, and a character can have two units.
  const size = [...text].length;
  return size > MAX_INSTRUCTIONS ? `The instructions have ${size} characters, and the limit is ${MAX_INSTRUCTIONS}.` : undefined;
}

/** The tokens of a host: the custom properties of each choice of each part, by their names. */
export type ThemeTokens = { readonly [Part in ThemePart]: Readonly<Record<ThemeId<Part>, Readonly<Record<string, string>>>> };

/** This function gives the custom properties of a theme from the tokens of the host. No theme gives no property. */
export function themeTokens(theme: AppTheme | undefined, tokens: ThemeTokens): Readonly<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const part of THEME_PARTS) {
    const id = theme?.[part];
    const choices: Readonly<Record<string, Readonly<Record<string, string>>>> = tokens[part];
    if (id !== undefined && Object.hasOwn(choices, id)) Object.assign(out, choices[id]);
  }
  return out;
}
