/**
 * The generated procedures of the other entries of `@mark1russell7/text`: `text.<entry>.<function>`.
 *
 * `wrap.json` lists the entries, and `node scripts/wraps.ts generate` writes one manifest for each entry
 * in `src/manifests`. The root entry of the home has its manifest in `src/manifest.ts`.
 */

import * as base64 from "@mark1russell7/text/base64";
import * as bm25 from "@mark1russell7/text/bm25";
import * as cases from "@mark1russell7/text/case";
import * as chain from "@mark1russell7/text/chain";
import * as classNames from "@mark1russell7/text/class-names";
import * as css from "@mark1russell7/text/css";
import * as english from "@mark1russell7/text/english";
import * as englishSearch from "@mark1russell7/text/english-search";
import * as html from "@mark1russell7/text/html";
import * as join from "@mark1russell7/text/join";
import * as length from "@mark1russell7/text/length";
import * as lines from "@mark1russell7/text/lines";
import * as links from "@mark1russell7/text/links";
import * as order from "@mark1russell7/text/order";
import * as parts from "@mark1russell7/text/parts";
import * as passage from "@mark1russell7/text/passage";
import * as plainText from "@mark1russell7/text/plain-text";
import * as plural from "@mark1russell7/text/plural";
import * as redact from "@mark1russell7/text/redact";
import * as references from "@mark1russell7/text/references";
import * as search from "@mark1russell7/text/search";
import * as shell from "@mark1russell7/text/shell";
import * as space from "@mark1russell7/text/space";
import * as template from "@mark1russell7/text/template";
import * as typo from "@mark1russell7/text/typo";
import * as unicode from "@mark1russell7/text/unicode";
import * as wordIndex from "@mark1russell7/text/word-index";
import type { AnyProcedure } from "@procedures/client";
import { exportsModule, type ExportsManifest } from "@procedures/compiler";
import { manifest as base64Manifest } from "./manifests/base64.js";
import { manifest as bm25Manifest } from "./manifests/bm25.js";
import { manifest as caseManifest } from "./manifests/case.js";
import { manifest as chainManifest } from "./manifests/chain.js";
import { manifest as classNamesManifest } from "./manifests/class-names.js";
import { manifest as cssManifest } from "./manifests/css.js";
import { manifest as englishManifest } from "./manifests/english.js";
import { manifest as englishSearchManifest } from "./manifests/english-search.js";
import { manifest as htmlManifest } from "./manifests/html.js";
import { manifest as joinManifest } from "./manifests/join.js";
import { manifest as lengthManifest } from "./manifests/length.js";
import { manifest as linesManifest } from "./manifests/lines.js";
import { manifest as linksManifest } from "./manifests/links.js";
import { manifest as orderManifest } from "./manifests/order.js";
import { manifest as partsManifest } from "./manifests/parts.js";
import { manifest as passageManifest } from "./manifests/passage.js";
import { manifest as plainTextManifest } from "./manifests/plain-text.js";
import { manifest as pluralManifest } from "./manifests/plural.js";
import { manifest as printManifest } from "./manifests/print.js";
import { manifest as redactManifest } from "./manifests/redact.js";
import { manifest as referencesManifest } from "./manifests/references.js";
import { manifest as searchManifest } from "./manifests/search.js";
import { manifest as shellManifest } from "./manifests/shell.js";
import { manifest as spaceManifest } from "./manifests/space.js";
import { manifest as templateManifest } from "./manifests/template.js";
import { manifest as typoManifest } from "./manifests/typo.js";
import { manifest as unicodeManifest } from "./manifests/unicode.js";
import { manifest as vectorManifest } from "./manifests/vector.js";
import { manifest as wordIndexManifest } from "./manifests/word-index.js";

/** The manifest and the functions of each entry that has a procedure. */
const WRAPPED: readonly (readonly [manifest: ExportsManifest, functions: Readonly<Record<string, unknown>>])[] = [
  [base64Manifest, base64],
  [bm25Manifest, bm25],
  [caseManifest, cases],
  [chainManifest, chain],
  [classNamesManifest, classNames],
  [cssManifest, css],
  [englishManifest, english],
  [englishSearchManifest, englishSearch],
  [htmlManifest, html],
  [joinManifest, join],
  [lengthManifest, length],
  [linesManifest, lines],
  [linksManifest, links],
  [orderManifest, order],
  [partsManifest, parts],
  [passageManifest, passage],
  [plainTextManifest, plainText],
  [pluralManifest, plural],
  [redactManifest, redact],
  [referencesManifest, references],
  [searchManifest, search],
  [shellManifest, shell],
  [spaceManifest, space],
  [templateManifest, template],
  [typoManifest, typo],
  [unicodeManifest, unicode],
  [wordIndexManifest, wordIndex],
];

/**
 * The manifest of each entry of the home other than the root. The entries `./print` and `./vector`
 * have no procedure, and their manifests give the reason for each function.
 */
export const textEntryManifests: readonly ExportsManifest[] = [...WRAPPED.map(([manifest]) => manifest), printManifest, vectorManifest];

/** The generated procedures `text.<entry>.<function>`, for example `text.bm25.bm25Rank`. */
export const textEntryProcedures: readonly AnyProcedure[] = WRAPPED.flatMap(([manifest, functions]) => exportsModule(manifest, functions, { name: "@procedures/text" }).procedures);
