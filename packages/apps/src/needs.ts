/**
 * The rule of the needs of a proposal of an agent, as plain functions. Each host of apps refuses the same extra needs.
 *
 * An agent proposes a change of an app, and a person decides. The agent writes the manifest, so it can write any need.
 *
 * - The rule: the proposal of an agent adds no need beyond the needs of the saved app. A person adds a need.
 * - A need is one name in a line of the powers, one dependency on an app, or one right.
 * - A new app and a removed app have no needs. A host that keeps the versions of a removed app gives no saved needs for it.
 * - The shapes and the operations of a manifest admit no need, because the agent writes them too.
 * - Two dependencies are the same need only with the same name and version range. A wider range (`^1.2.0` to `*`) is extra.
 *
 * A host applies the rule to an agent only, at the proposal and again at the decide, on the changes that the person keeps.
 * The functions have no I/O. Give them a manifest with no `schema` problem of `checkApp`.
 */

import type { AppManifest, AppNeeds } from "./types.js";

/** The needs of a manifest that the saved app does not have. Each list holds only the extra names. */
export type ExtraNeeds = Required<AppNeeds>;

/** The result of `checkNeeds`. */
export interface NeedsCheck {
  /** This value is true when the manifest has no extra need. */
  readonly ok: boolean;
  /** The least needs: each need of the manifest that the saved app has too. */
  readonly least: AppNeeds;
  /** The needs of the manifest that the saved app does not have. */
  readonly extra: ExtraNeeds;
  /** The words of the refusal, when the manifest has an extra need. */
  readonly message?: string;
}

/** No needs: the needs of a new app and of a removed app. */
export const NO_NEEDS: AppNeeds = Object.freeze({ powers: Object.freeze({}), apps: Object.freeze([]) });

/** This function gives the lines of the powers, each with its names. */
const linesOf = (powers: AppNeeds["powers"]): [string, readonly string[]][] => Object.entries(powers as Readonly<Record<string, readonly string[]>>);

/**
 * This function gives the needs that the saved app has (`kept` true), or the needs that it does not have (`kept` false).
 * A line with no name left goes away, because the schema of `app/1` accepts no empty line.
 */
function needsWhere(needs: AppNeeds, saved: AppNeeds, kept: boolean): ExtraNeeds {
  // A map reads no key of a prototype, so a line with the name `constructor` is only a line.
  const savedLines = new Map(linesOf(saved.powers).map(([power, names]) => [power, new Set(names)]));
  const savedRights = new Set(saved.rights);
  const lines = linesOf(needs.powers).flatMap(([power, names]) => {
    const left = names.filter((name) => (savedLines.get(power)?.has(name) ?? false) === kept);
    return left.length > 0 ? [[power, left] as const] : [];
  });
  return {
    // `fromEntries` makes an own key of each name, also of `__proto__`. Thus no line goes away without a word.
    powers: Object.fromEntries(lines),
    apps: needs.apps.filter((app) => saved.apps.some((one) => one.name === app.name && one.version === app.version) === kept),
    rights: (needs.rights ?? []).filter((right) => savedRights.has(right) === kept),
  };
}

/**
 * This function gives the least needs of a manifest for an agent: each need of the manifest that the saved app has too.
 * The order is the order of the manifest.
 *
 * @param manifest - The manifest of the proposal.
 * @param saved - The needs of the saved app. Give none for a new app or a removed app.
 */
export function leastNeeds(manifest: Pick<AppManifest, "needs">, saved: AppNeeds = NO_NEEDS): AppNeeds {
  const { powers, apps, rights } = needsWhere(manifest.needs, saved, true);
  return { powers, apps, ...(manifest.needs.rights === undefined ? {} : { rights }) };
}

/**
 * This function gives the needs of a manifest that the saved app does not have.
 *
 * @param manifest - The manifest of the proposal.
 * @param saved - The needs of the saved app. Give none for a new app or a removed app.
 */
export function extraNeeds(manifest: Pick<AppManifest, "needs">, saved: AppNeeds = NO_NEEDS): ExtraNeeds {
  return needsWhere(manifest.needs, saved, false);
}

/** This function gives a manifest with its least needs in the place of its needs. */
export function narrowed(manifest: AppManifest, saved: AppNeeds = NO_NEEDS): AppManifest {
  return { ...manifest, needs: leastNeeds(manifest, saved) };
}

/** This function gives the number of the extra needs. */
export function extraCount(extra: ExtraNeeds): number {
  return linesOf(extra.powers).reduce((sum, [, names]) => sum + names.length, extra.apps.length + extra.rights.length);
}

/** This function tells if there is an extra need. */
export function hasExtraNeeds(extra: ExtraNeeds): boolean {
  return extraCount(extra) > 0;
}

/** This function gives the words of the extra needs for a refusal: each need, then the rule. */
export function extraNeedsText(extra: ExtraNeeds): string {
  const list = [
    ...linesOf(extra.powers).flatMap(([power, names]) => names.map((name) => `the power "${power}" for "${name}"`)),
    ...extra.apps.map((app) => `the app "${app.name}" at version "${app.version}"`),
    ...extra.rights.map((right) => `the right "${right}"`),
  ];
  return `${list.join(", ")}. An agent gives an app only the needs of the saved app. A new app and a removed app have none. A person adds a need.`;
}

/**
 * This function examines the needs of a proposal of an agent against the needs of the saved app.
 *
 * ```ts
 * const { ok, message } = checkNeeds(proposed, saved?.needs);
 * ```
 *
 * @param manifest - The manifest of the proposal.
 * @param saved - The needs of the saved app. Give none for a new app or a removed app.
 */
export function checkNeeds(manifest: Pick<AppManifest, "needs">, saved: AppNeeds = NO_NEEDS): NeedsCheck {
  const extra = extraNeeds(manifest, saved);
  const ok = !hasExtraNeeds(extra);
  return { ok, least: leastNeeds(manifest, saved), extra, ...(ok ? {} : { message: extraNeedsText(extra) }) };
}
