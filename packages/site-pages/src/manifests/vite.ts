// The manifest of @mark1russell7/site-pages 0.9.9, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/site-pages",
  "version": "0.9.9",
  "entry": "./vite",
  "namespace": [
    "sitePages",
    "vite"
  ],
  "$defs": {
    "BuildInfo": {
      "type": "object",
      "properties": {
        "sha": {
          "type": "string",
          "description": "The first 7 characters of the commit, or `local` for a build outside CI."
        },
        "date": {
          "type": "string",
          "description": "The date of the build, as `YYYY-MM-DD`."
        },
        "version": {
          "type": "string",
          "description": "The version of the package. A site without a version does not set it."
        }
      },
      "required": [
        "sha",
        "date"
      ]
    }
  },
  "procedures": [
    {
      "name": "buildInfo",
      "path": [
        "sitePages",
        "vite",
        "buildInfo"
      ],
      "description": "This function gives the data of a build. Outside CI, `GITHUB_SHA` is not set, and `sha` is `local`.",
      "params": [
        "version",
        "env",
        "now"
      ],
      "input": {
        "type": "object",
        "properties": {
          "version": {
            "type": "string"
          },
          "env": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "type": "string"
            }
          },
          "now": {
            "type": "string",
            "format": "date-time",
            "x-procedures-codec": "date"
          }
        },
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/BuildInfo"
      },
      "effects": {
        "reads": [
          "clock",
          "env"
        ],
        "writes": []
      }
    },
    {
      "name": "siteBase",
      "path": [
        "sitePages",
        "vite",
        "siteBase"
      ],
      "description": "This function gives the `base` of Vite from `SITE_BASE`, with one `/` at the start and at the end (refer to `normalizeBase`). The Pages workflow sets that variable to `/<name>`. A local build has no such variable, and gets `/`.",
      "params": [
        "env"
      ],
      "input": {
        "type": "object",
        "properties": {
          "env": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "type": "string"
            }
          }
        },
        "additionalProperties": false
      },
      "output": {
        "type": "string"
      },
      "effects": {
        "reads": [
          "env"
        ],
        "writes": []
      }
    },
    {
      "name": "themeScript",
      "path": [
        "sitePages",
        "vite",
        "themeScript"
      ],
      "description": "This function gives the script that sets the saved theme before the first paint, so a dark page does not show white for a moment. The script reads `storageKey`, as `applyTheme` writes it.",
      "params": [
        "storageKey"
      ],
      "input": {
        "type": "object",
        "properties": {
          "storageKey": {
            "type": "string"
          }
        },
        "required": [
          "storageKey"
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
      "name": "commitTime",
      "reason": "overlay",
      "detail": "It gives a variable of its input to git as an argument, and an argument that starts with two dashes is an option of git."
    },
    {
      "name": "rehypeScrollCue",
      "reason": "overlay",
      "detail": "It changes the tree of its input in place, and it gives no result. A call through JSON changes only a copy."
    },
    {
      "name": "siteKpi",
      "reason": "output-not-json",
      "detail": "an object with the method generateBundle"
    },
    {
      "name": "siteShell",
      "reason": "output-not-json",
      "detail": "an object with the method config"
    },
    {
      "name": "siteStamps",
      "reason": "output-not-json",
      "detail": "transformIndexHtml: an object with the method handler"
    }
  ],
  "others": {
    "classes": [],
    "values": 2,
    "types": 15
  }
};
