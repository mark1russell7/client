// The manifest of @mark1russell7/service 0.15.2, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/service",
  "version": "0.15.2",
  "entry": "./scope",
  "namespace": [
    "service",
    "scope"
  ],
  "$defs": {},
  "procedures": [
    {
      "name": "readTimeout",
      "path": [
        "service",
        "scope",
        "readTimeout"
      ],
      "description": "This function reads the header `timeout-ms`: the time in milliseconds, or `undefined` when it is absent or not a whole number.",
      "params": [
        "headers"
      ],
      "input": {
        "type": "object",
        "properties": {
          "headers": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "anyOf": [
                {
                  "type": "string"
                },
                {
                  "type": "array",
                  "items": {
                    "type": "string"
                  }
                }
              ]
            }
          }
        },
        "required": [
          "headers"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "number"
          },
          {
            "type": "null"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    }
  ],
  "exempt": [
    {
      "name": "bind",
      "reason": "output-not-json",
      "detail": "key.meet: a function"
    },
    {
      "name": "rootScope",
      "reason": "output-not-json",
      "detail": "signal: AbortSignal"
    },
    {
      "name": "scopeKey",
      "reason": "overlay",
      "detail": "Each key is a new object, and only its own process can use it."
    },
    {
      "name": "timeoutHeaders",
      "reason": "input-not-json",
      "detail": "scope: an object with the method remaining"
    }
  ],
  "others": {
    "classes": [
      "ScopeCloseError",
      "ScopeError"
    ],
    "values": 3,
    "types": 9
  }
};
