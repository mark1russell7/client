// The manifest of polite-crawler 0.7.14, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "polite-crawler",
  "version": "0.7.14",
  "entry": "./urls",
  "namespace": [
    "crawler",
    "urls"
  ],
  "$defs": {},
  "procedures": [
    {
      "name": "cacheKeyOf",
      "path": [
        "crawler",
        "urls",
        "cacheKeyOf"
      ],
      "description": "This function gives the cache key of a URL: its canonical form. A text that is not a URL stays as it is. The crawler and `reindex` use the same key, so a rebuilt index answers the same requests.",
      "params": [
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {
            "type": "string"
          }
        },
        "required": [
          "value"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "string"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "canonicalUrl",
      "path": [
        "crawler",
        "urls",
        "canonicalUrl"
      ],
      "description": "This function gives one URL for each page: a lowercase host, and no fragment, tracking parameters, empty query or default port. It decodes the escapes of unreserved characters.",
      "params": [
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {
            "type": "string"
          }
        },
        "required": [
          "value"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "string"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "siteOf",
      "path": [
        "crawler",
        "urls",
        "siteOf"
      ],
      "description": "This function gives the site of a host name: the name in lowercase, with no final dot and no `www.` at the start. Thus `www.example.com` and `example.com` are one site.",
      "params": [
        "host"
      ],
      "input": {
        "type": "object",
        "properties": {
          "host": {
            "type": "string"
          }
        },
        "required": [
          "host"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "string"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    }
  ],
  "exempt": [
    {
      "name": "scopeTest",
      "reason": "input-not-json",
      "detail": "starts: URL"
    }
  ],
  "others": {
    "classes": [],
    "values": 0,
    "types": 1
  }
};
