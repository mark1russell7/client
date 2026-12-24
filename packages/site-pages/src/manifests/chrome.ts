// The manifest of @mark1russell7/site-pages 0.9.9, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/site-pages",
  "version": "0.9.9",
  "entry": "./chrome",
  "namespace": [
    "sitePages",
    "chrome"
  ],
  "$defs": {},
  "procedures": [
    {
      "name": "followingTheme",
      "path": [
        "sitePages",
        "chrome",
        "followingTheme"
      ],
      "description": "This function gives the theme after `theme` in the sequence of the clicks: auto, light, dark, then auto.",
      "params": [
        "theme"
      ],
      "input": {
        "type": "object",
        "properties": {
          "theme": {
            "enum": [
              "auto",
              "dark",
              "light"
            ]
          }
        },
        "required": [
          "theme"
        ],
        "additionalProperties": false
      },
      "output": {
        "enum": [
          "auto",
          "dark",
          "light"
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "hashText",
      "path": [
        "sitePages",
        "chrome",
        "hashText"
      ],
      "description": "This function gives the text of the hash of an address, with no `#`, decoded. A malformed hash, for example `#100%`, gives its raw text. The function does not throw.",
      "params": [
        "hash"
      ],
      "input": {
        "type": "object",
        "properties": {
          "hash": {
            "type": "string"
          }
        },
        "required": [
          "hash"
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
      "name": "parseTheme",
      "path": [
        "sitePages",
        "chrome",
        "parseTheme"
      ],
      "description": "This function reads a theme from a text, for example a stored value. A value that is not `light` or `dark` gives `auto`.",
      "params": [
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {
            "anyOf": [
              {
                "type": "null"
              },
              {
                "type": "string"
              }
            ]
          }
        },
        "required": [
          "value"
        ],
        "additionalProperties": false
      },
      "output": {
        "enum": [
          "auto",
          "dark",
          "light"
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "rovingIndex",
      "path": [
        "sitePages",
        "chrome",
        "rovingIndex"
      ],
      "description": "This function gives the index of the next item after an arrow key, in a group of `count` items. The index wraps at each end. A key that is not an arrow of the axis gives `undefined`, and so does an empty group. An index outside the group goes to the first item on a step forward, and to the last item on a step back.",
      "params": [
        "key",
        "index",
        "count",
        "axis"
      ],
      "input": {
        "type": "object",
        "properties": {
          "key": {
            "type": "string"
          },
          "index": {
            "type": "number"
          },
          "count": {
            "type": "number"
          },
          "axis": {
            "enum": [
              "both",
              "horizontal",
              "vertical"
            ]
          }
        },
        "required": [
          "key",
          "index",
          "count"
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
      "name": "applyTheme",
      "reason": "overlay",
      "detail": "It reads or changes the document of a browser page. A host of procedures has no document."
    },
    {
      "name": "byId",
      "reason": "output-not-json",
      "detail": "offsetParent.attributes: an object with the method getNamedItem"
    },
    {
      "name": "copyText",
      "reason": "input-not-json",
      "detail": "button.form.elements: an object with the method namedItem"
    },
    {
      "name": "copyToClipboard",
      "reason": "overlay",
      "detail": "It reads or changes the document of a browser page. A host of procedures has no document."
    },
    {
      "name": "currentTheme",
      "reason": "overlay",
      "detail": "It reads or changes the document of a browser page. A host of procedures has no document."
    },
    {
      "name": "followHash",
      "reason": "function-parameter",
      "detail": "listener: (text: string) => void"
    },
    {
      "name": "h",
      "reason": "input-not-json",
      "detail": "children.childNodes: an object with the method item"
    },
    {
      "name": "nextTheme",
      "reason": "overlay",
      "detail": "It reads or changes the document of a browser page. A host of procedures has no document."
    },
    {
      "name": "setThemeAttribute",
      "reason": "overlay",
      "detail": "It reads or changes the document of a browser page. A host of procedures has no document."
    },
    {
      "name": "setupTheme",
      "reason": "input-not-json",
      "detail": "button.form.elements: an object with the method namedItem"
    },
    {
      "name": "showBuild",
      "reason": "input-not-json",
      "detail": "element.offsetParent.attributes: an object with the method getNamedItem"
    },
    {
      "name": "svg",
      "reason": "input-not-json",
      "detail": "children.childNodes: an object with the method item"
    },
    {
      "name": "watchOffline",
      "reason": "function-parameter",
      "detail": "listener: (state: \"none\" | \"outside\" | \"saving\" | \"ready\" | \"failed\") => void"
    }
  ],
  "others": {
    "classes": [
      "Segmented"
    ],
    "values": 4,
    "types": 8
  }
};
