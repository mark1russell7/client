// The manifest of polite-crawler 0.7.14, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "polite-crawler",
  "version": "0.7.14",
  "entry": "./html",
  "namespace": [
    "crawler",
    "html"
  ],
  "$defs": {
    "PageExtract": {
      "type": "object",
      "properties": {
        "title": {
          "type": "string"
        },
        "description": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ]
        },
        "text": {
          "type": "string"
        },
        "fullText": {
          "type": "string",
          "description": "When the reader cut `text` to its maximum, this text is the whole visible text in the order of the page. A quote past the cut is still in it. Otherwise this value is undefined."
        },
        "jsonld": {
          "type": "array",
          "items": {
            "type": "object",
            "properties": {},
            "additionalProperties": {}
          },
          "description": "These are the JSON-LD objects of the page, with each `@graph` made flat."
        },
        "links": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/PageLink"
          }
        },
        "lang": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ]
        },
        "visibleChars": {
          "type": "number"
        },
        "embedded": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "These are the names of the application states that the HTML holds (Next.js, Nuxt, Apollo)."
        },
        "needsRender": {
          "type": "boolean",
          "description": "This value is true when the page shows almost nothing without its scripts."
        },
        "renderReason": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ]
        },
        "canonical": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "This URL is the `<link rel=\"canonical\">` of the page when it is on the same site, or null."
        },
        "feeds": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "These URLs are the RSS and Atom feeds that the page links with `<link rel=\"alternate\">`, 10 or fewer. They can be on a different site. `extractPage` always gives them. The field is optional, so a `PageExtract` of version 0.1.1 stays correct."
        },
        "redirect": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "This URL is the target of a `<meta http-equiv=\"refresh\">` that sends the reader on in 5 seconds or less."
        },
        "blocked": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "This value names the bot check or the firewall that sent its page in place of the content, for example \"Cloudflare\". A crawler must not open a browser to get past it."
        },
        "notes": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "These notes tell what the reader left out, for example a JSON-LD block that it cannot read."
        }
      },
      "required": [
        "title",
        "description",
        "text",
        "jsonld",
        "links",
        "lang",
        "visibleChars",
        "embedded",
        "needsRender",
        "renderReason",
        "canonical",
        "redirect",
        "blocked",
        "notes"
      ]
    },
    "PageLink": {
      "type": "object",
      "properties": {
        "href": {
          "type": "string"
        },
        "text": {
          "type": "string"
        }
      },
      "required": [
        "href",
        "text"
      ]
    }
  },
  "procedures": [
    {
      "name": "extractPage",
      "path": [
        "crawler",
        "html",
        "extractPage"
      ],
      "params": [
        "html",
        "pageUrl"
      ],
      "input": {
        "type": "object",
        "properties": {
          "html": {
            "type": "string"
          },
          "pageUrl": {
            "type": "string"
          }
        },
        "required": [
          "html",
          "pageUrl"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/PageExtract"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "readJsonLd",
      "path": [
        "crawler",
        "html",
        "readJsonLd"
      ],
      "description": "This function reads the JSON-LD blocks and makes arrays and `@graph` flat. It repairs a comma before a closing bracket, a raw line break in a string and two values in one block. It ignores a block that it cannot repair.",
      "params": [
        "sources"
      ],
      "input": {
        "type": "object",
        "properties": {
          "sources": {
            "type": "array",
            "items": {
              "type": "string"
            }
          }
        },
        "required": [
          "sources"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "object",
          "properties": {},
          "additionalProperties": {}
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "typesOf",
      "path": [
        "crawler",
        "html",
        "typesOf"
      ],
      "description": "This function gives the types that a JSON-LD object declares, without the schema.org prefix.",
      "params": [
        "record"
      ],
      "input": {
        "type": "object",
        "properties": {
          "record": {
            "type": "object",
            "properties": {},
            "additionalProperties": {}
          }
        },
        "required": [
          "record"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "string"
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
      "name": "bodyEncoding",
      "reason": "overlay",
      "detail": "The procedure crawler.text.bodyEncoding covers it: the two entries export one function."
    },
    {
      "name": "canonicalUrl",
      "reason": "overlay",
      "detail": "The procedure crawler.urls.canonicalUrl covers it: the two entries export one function."
    },
    {
      "name": "decodeBody",
      "reason": "overlay",
      "detail": "The procedure crawler.text.decodeBody covers it: the two entries export one function."
    },
    {
      "name": "visibleText",
      "reason": "function-parameter",
      "detail": "root.remove: () => void"
    }
  ],
  "others": {
    "classes": [],
    "values": 0,
    "types": 3
  }
};
