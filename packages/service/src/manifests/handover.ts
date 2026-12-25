// The manifest of @mark1russell7/service 0.15.2, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/service",
  "version": "0.15.2",
  "entry": "./handover",
  "namespace": [
    "service",
    "handover"
  ],
  "$defs": {},
  "procedures": [
    {
      "name": "isHandoverMessage",
      "path": [
        "service",
        "handover",
        "isHandoverMessage"
      ],
      "description": "This function tells if a value is a handover message. It reads only the fields of the protocol.",
      "params": [
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {}
        },
        "required": [
          "value"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "boolean"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    }
  ],
  "exempt": [
    {
      "name": "askSwap",
      "reason": "overlay",
      "detail": "It sends a message on the IPC channel of its own process. It gives no data to another caller."
    },
    {
      "name": "handoverReady",
      "reason": "overlay",
      "detail": "It sends a message on the IPC channel of its own process. It gives no data to another caller."
    },
    {
      "name": "heldListen",
      "reason": "output-not-json",
      "detail": "the function that it gives: server: an object with the method emit"
    },
    {
      "name": "portHolder",
      "reason": "input-not-json",
      "detail": "options.listeners.signal: AbortSignal"
    },
    {
      "name": "whenAlone",
      "reason": "overlay",
      "detail": "It waits for a message on the IPC channel of its own process. It gives no data to another caller."
    }
  ],
  "others": {
    "classes": [],
    "values": 2,
    "types": 13
  }
};
