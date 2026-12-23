/**
 * The plain functions of a publish: the new needs of the draft, and the card of a shared link. The module has no I/O.
 *
 * - An app has a draft for its writers and a live version for its readers. A publish makes one version live.
 * - A publish names each need that the live version does not have. Thus no need goes live without a word of a person.
 * - The card of an app is the title, the icon and the picture of a shared link. The format `app/1` has no field for an icon or a picture, so the live version holds the card.
 *   The title comes from the manifest.
 */

import { extraNeeds } from "../needs.js";
import type { AppManifest, AppNeeds } from "../types.js";
import type { ManifestProblem } from "./history.js";

/** The card of an app for a shared link: its title, and an icon and a picture, or null for none. */
export interface AppCard {
  /** The title of the app at the publish. */
  readonly title: string;
  /** One or two characters, for example an emoji. */
  readonly icon: string | null;
  /** The path of the host to an image. */
  readonly picture: string | null;
}

/** The card part of the input of a publish. A value replaces the last one, null removes it, and no value keeps it. */
export interface CardInput {
  /** The new icon. */
  readonly icon?: string | null | undefined;
  /** The new picture. */
  readonly picture?: string | null | undefined;
}

/** The most characters of an icon: one emoji can have many code points. */
const ICON_MAX = 16;

/** The most characters of the address of a picture. */
const PICTURE_MAX = 300;

/** The address of a picture: a path of the host, with the extension of an image. An SVG file can hold a script, so it is not in the list. */
const PICTURE_PATH = /^\/(?!\/)[A-Za-z0-9._~%/-]+\.(?:png|jpe?g|webp|gif|avif)$/i;

/** This function gives the problem of an icon, or undefined for a good icon: one or two characters, with no space and no control character. */
export function iconProblem(icon: string): string | undefined {
  const seen = icon.length > ICON_MAX ? Number.POSITIVE_INFINITY : [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(icon)].length;
  if (seen < 1 || seen > 2) return "An icon is one or two characters, for example an emoji.";
  return /[\s\p{Cc}]/u.test(icon) ? "An icon has no space and no control character." : undefined;
}

/** This function gives the problem of the address of a picture, or undefined for a good address. */
export function pictureProblem(picture: string): string | undefined {
  if (picture.length <= PICTURE_MAX && PICTURE_PATH.test(picture) && !picture.split("/").includes("..")) return undefined;
  return "A picture is a path of the host to a PNG, JPEG, WebP, GIF or AVIF file, for example /files/stock.png. An address of another host is not a picture.";
}

/**
 * This function gives the card of a publish. The title comes from the manifest. The icon and the picture come from the input, or from the last card.
 *
 * @param manifest - The manifest that goes live.
 * @param input - The card part of the input of the publish.
 * @param last - The card of the last publish, or null for the first one.
 */
export function cardOf(manifest: AppManifest, input: CardInput, last: AppCard | null): { readonly card: AppCard } | { readonly problems: readonly ManifestProblem[] } {
  const icon = input.icon === undefined ? (last?.icon ?? null) : input.icon;
  const picture = input.picture === undefined ? (last?.picture ?? null) : input.picture;
  const problems = [
    { pointer: "/icon", message: icon === null ? undefined : iconProblem(icon) },
    { pointer: "/picture", message: picture === null ? undefined : pictureProblem(picture) },
  ].flatMap(({ pointer, message }) => (message === undefined ? [] : [{ pointer, message }]));
  return problems.length > 0 ? { problems } : { card: { title: manifest.identity.title, icon, picture } };
}

/** One need of a manifest as a text: `power:<line>:<name>`, `app:<name>@<range>` or `right:<right>`. */
export type NeedKey = string;

/** This function gives the keys of the needs of a manifest: the powers, then the apps, then the rights. */
export function needKeys(needs: AppNeeds): NeedKey[] {
  return [
    ...Object.entries(needs.powers as Readonly<Record<string, readonly string[]>>).flatMap(([line, names]) => names.map((name) => `power:${line}:${name}`)),
    ...needs.apps.map((app) => `app:${app.name}@${app.version}`),
    ...(needs.rights ?? []).map((right) => `right:${right}`),
  ];
}

/**
 * This function gives the needs of the draft that the live version does not have. An app that is not live has no needs.
 * A wider version range of an app is a new need too, because the key has the range.
 */
export const newNeeds = (draft: AppManifest, live: AppManifest | null): NeedKey[] => needKeys(extraNeeds(draft, live?.needs));

/** This function gives each new need that a publish does not name, with the words of its refusal. */
export function unnamedNeeds(added: readonly NeedKey[], named: readonly string[]): { readonly key: NeedKey; readonly message: string }[] {
  const known = new Set(named);
  return added.filter((key) => !known.has(key)).map((key) => ({ key, message: `This publish gives the live app a new need. Examine it, then publish again with ${JSON.stringify(key)} in "needs".` }));
}
