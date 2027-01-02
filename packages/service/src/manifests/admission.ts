// The manifest of @mark1russell7/service 0.15.8, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/service",
  "version": "0.15.8",
  "entry": "./admission",
  "namespace": [
    "service",
    "admission"
  ],
  "$defs": {},
  "procedures": [
    {
      "name": "wholeCost",
      "path": [
        "service",
        "admission",
        "wholeCost"
      ],
      "description": "This function rounds each amount up to a whole count. A cost from a fitted law is not whole, and a lease needs whole counts.",
      "params": [
        "amounts"
      ],
      "input": {
        "type": "object",
        "properties": {
          "amounts": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "type": "number"
            }
          }
        },
        "required": [
          "amounts"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "properties": {},
        "additionalProperties": {
          "type": "number"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    }
  ],
  "exempt": [
    {
      "name": "openAdmission",
      "reason": "overlay",
      "detail": "The result holds `tryTake: (cost: Readonly<Record<string, number>>) => Shed | Admitted`. JSON cannot carry it."
    },
    {
      "name": "runAdmitted",
      "reason": "overlay",
      "detail": "It needs a function in its input: `admission.tryTake: (cost: Readonly<Record<string, number>>) => Shed | Admitted`."
    }
  ],
  "others": {
    "classes": [],
    "values": 0,
    "types": 9
  }
};
