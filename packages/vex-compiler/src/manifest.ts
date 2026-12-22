// The manifest of @mark1russell7/vex-compiler 0.20.5, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/vex-compiler",
  "version": "0.20.5",
  "entry": "./module",
  "namespace": [
    "vex",
    "compiler"
  ],
  "$defs": {},
  "procedures": [],
  "exempt": [
    {
      "name": "emitModule",
      "reason": "overlay",
      "detail": "The hand-written procedure vex.compiler.emitModule covers it: it names its domains."
    },
    {
      "name": "emitSheetModule",
      "reason": "overlay",
      "detail": "The hand-written procedure vex.compiler.emitSheetModule covers it: it names its domains, and its columns are a record."
    },
    {
      "name": "functionText",
      "reason": "function-parameter",
      "detail": "f: (...a: never[]) => unknown"
    }
  ],
  "others": {
    "classes": [],
    "values": 0,
    "types": 4
  }
};
