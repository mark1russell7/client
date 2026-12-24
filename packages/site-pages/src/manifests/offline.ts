// The manifest of @mark1russell7/site-pages 0.9.9, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/site-pages",
  "version": "0.9.9",
  "entry": "./offline",
  "namespace": [
    "sitePages",
    "offline"
  ],
  "$defs": {
    "OfflineFile": {
      "type": "object",
      "properties": {
        "path": {
          "type": "string"
        },
        "bytes": {
          "type": "number"
        }
      },
      "required": [
        "path",
        "bytes"
      ]
    },
    "OfflineIcon": {
      "type": "object",
      "properties": {
        "src": {
          "type": "string",
          "description": "The URL of the icon. A path with no `/` at the start is a path from the site home."
        },
        "sizes": {
          "type": "string",
          "description": "The sizes, for example `192x192`, or `any` for an SVG file."
        },
        "type": {
          "type": "string",
          "description": "The media type, for example `image/png` or `image/svg+xml`."
        },
        "purpose": {
          "enum": [
            "any",
            "maskable",
            "monochrome"
          ]
        }
      },
      "required": [
        "src",
        "sizes",
        "type"
      ]
    },
    "PrecacheList": {
      "type": "object",
      "properties": {
        "urls": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "skipped": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/SkippedFile"
          }
        }
      },
      "required": [
        "urls",
        "skipped"
      ]
    },
    "RetireWorkerOptions": {
      "type": "object",
      "properties": {
        "home": {
          "type": "string",
          "description": "The address that each open window of the scope goes to after the worker leaves, for example `/`. It is a path from the root of the origin. Without it, each window stays on its page, and the next visit goes to the network. Give it only when the pages of the scope are gone for the visitor. Each window then leaves its page."
        }
      }
    },
    "ServiceWorkerInput": {
      "type": "object",
      "properties": {
        "base": {
          "type": "string",
          "description": "The path of the site home, for example `/` or `/client/`."
        },
        "cache": {
          "type": "string",
          "description": "The name of the cache, from `offlineCacheName`."
        },
        "urls": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The URL paths that the worker keeps, from `precacheList`."
        },
        "pageWaitMs": {
          "type": "number",
          "description": "The time in milliseconds that a navigation to a kept page waits for the network. The default is `PAGE_WAIT_MS`."
        },
        "hashes": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "string"
          },
          "description": "The content hash of each kept URL, from `contentHashes`. Without a hash, the worker downloads the URL at each install."
        }
      },
      "required": [
        "base",
        "cache",
        "urls"
      ]
    },
    "SkippedFile": {
      "type": "object",
      "properties": {
        "path": {
          "type": "string"
        },
        "reason": {
          "type": "string"
        }
      },
      "required": [
        "path",
        "reason"
      ]
    },
    "WebManifest": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string"
        },
        "short_name": {
          "type": "string"
        },
        "description": {
          "type": "string"
        },
        "start_url": {
          "type": "string"
        },
        "scope": {
          "type": "string"
        },
        "display": {
          "const": "standalone"
        },
        "theme_color": {
          "type": "string"
        },
        "background_color": {
          "type": "string"
        },
        "icons": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/OfflineIcon"
          }
        }
      },
      "required": [
        "name",
        "short_name",
        "start_url",
        "scope",
        "display",
        "icons"
      ]
    },
    "WebManifestOptions": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string",
          "description": "The name of the app on the screen of the phone."
        },
        "shortName": {
          "type": "string",
          "description": "The short name, under the icon. The default is the name."
        },
        "description": {
          "type": "string"
        },
        "themeColor": {
          "type": "string",
          "description": "The color of the bar of the app, a CSS color."
        },
        "backgroundColor": {
          "type": "string",
          "description": "The color of the screen before the first paint, a CSS color."
        },
        "icons": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/OfflineIcon"
          }
        }
      },
      "required": [
        "name"
      ]
    }
  },
  "procedures": [
    {
      "name": "cachePrefix",
      "path": [
        "sitePages",
        "offline",
        "cachePrefix"
      ],
      "description": "This function gives the prefix of the names of the caches of a base. The worker removes an old cache only when it has this prefix.",
      "params": [
        "base"
      ],
      "input": {
        "type": "object",
        "properties": {
          "base": {
            "type": "string"
          }
        },
        "required": [
          "base"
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
      "name": "contentHashes",
      "path": [
        "sitePages",
        "offline",
        "contentHashes"
      ],
      "description": "This function gives the content hash of each kept file, by its URL path. A hash is the first 16 hexadecimal digits of the SHA-256 hash of the content. A new worker copies a file with the same hash from the old cache, and does not download it again.",
      "params": [
        "files"
      ],
      "input": {
        "type": "object",
        "properties": {
          "files": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "url": {
                  "type": "string"
                },
                "content": {
                  "anyOf": [
                    {
                      "type": "string"
                    },
                    {
                      "type": "array",
                      "items": {
                        "type": "integer",
                        "minimum": 0,
                        "maximum": 255
                      },
                      "x-procedures-codec": "typed-array",
                      "x-procedures-typed-array": "Uint8Array"
                    }
                  ]
                }
              },
              "required": [
                "url",
                "content"
              ]
            }
          }
        },
        "required": [
          "files"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "properties": {},
        "additionalProperties": {
          "type": "string"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "offlineBase",
      "path": [
        "sitePages",
        "offline",
        "offlineBase"
      ],
      "description": "This function gives the base with one `/` at the start and one `/` at the end.",
      "params": [
        "base"
      ],
      "input": {
        "type": "object",
        "properties": {
          "base": {
            "type": "string"
          }
        },
        "required": [
          "base"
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
      "name": "offlineCacheName",
      "path": [
        "sitePages",
        "offline",
        "offlineCacheName"
      ],
      "description": "This function gives the name of the cache of a build. The name has a prefix with the base. Then it has the first 16 hexadecimal digits of the SHA-256 hash of the kept files. A change of a kept file gives a new name. The worker of the new build then removes the old cache of the same base, and only that cache.",
      "params": [
        "base",
        "files"
      ],
      "input": {
        "type": "object",
        "properties": {
          "base": {
            "type": "string"
          },
          "files": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "url": {
                  "type": "string"
                },
                "content": {
                  "anyOf": [
                    {
                      "type": "string"
                    },
                    {
                      "type": "array",
                      "items": {
                        "type": "integer",
                        "minimum": 0,
                        "maximum": 255
                      },
                      "x-procedures-codec": "typed-array",
                      "x-procedures-typed-array": "Uint8Array"
                    }
                  ]
                }
              },
              "required": [
                "url",
                "content"
              ]
            }
          }
        },
        "required": [
          "base",
          "files"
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
      "name": "precacheList",
      "path": [
        "sitePages",
        "offline",
        "precacheList"
      ],
      "description": "This function gives the list of the files that the service worker keeps. The list has the URL path of each file, in order. These files stay out: a source map, the worker, and a file with a dot at the start of a name in its path. A file larger than the limit and a file that a pattern of `exclude` matches also stay out.",
      "params": [
        "files",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "files": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/OfflineFile"
            }
          },
          "options": {
            "type": "object",
            "properties": {
              "base": {
                "type": "string",
                "description": "The path of the site home, for example `/` or `/client/`."
              },
              "maxFileBytes": {
                "type": "number",
                "description": "The limit of the size of one kept file. The default is `MAX_FILE_BYTES`."
              }
            },
            "required": [
              "base"
            ],
            "additionalProperties": false,
            "description": "The procedure does not take options.exclude: it is not JSON."
          }
        },
        "required": [
          "files",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/PrecacheList"
      },
      "omitted": [
        "options.exclude"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "registerScript",
      "path": [
        "sitePages",
        "offline",
        "registerScript"
      ],
      "description": "This function gives the script that registers the service worker, for a `<script type=\"module\">` of a page. A failure goes to `console.warn`, because a browser with no service worker shows the page as usual.",
      "params": [
        "base"
      ],
      "input": {
        "type": "object",
        "properties": {
          "base": {
            "type": "string"
          }
        },
        "required": [
          "base"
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
      "name": "retireWorkerSource",
      "path": [
        "sitePages",
        "offline",
        "retireWorkerSource"
      ],
      "description": "This function gives the source of a worker that removes the offline copy of its scope. A host serves it at the address of the worker script of a site that is gone, or that the visitor must not open.",
      "params": [
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "options": {
            "$ref": "#/$defs/RetireWorkerOptions"
          }
        },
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
      "name": "serviceWorkerSource",
      "path": [
        "sitePages",
        "offline",
        "serviceWorkerSource"
      ],
      "description": "This function gives the source of the service worker. The worker keeps each URL of the list when it installs. A page of a folder (a path that ends with `/`) is its `index.html`.",
      "params": [
        "input"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/ServiceWorkerInput"
          }
        },
        "required": [
          "input"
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
      "name": "webManifest",
      "path": [
        "sitePages",
        "offline",
        "webManifest"
      ],
      "description": "This function gives the web manifest of the site: the app starts at the site home, and its scope is the site home.",
      "params": [
        "options",
        "base"
      ],
      "input": {
        "type": "object",
        "properties": {
          "options": {
            "$ref": "#/$defs/WebManifestOptions"
          },
          "base": {
            "type": "string"
          }
        },
        "required": [
          "options",
          "base"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/WebManifest"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    }
  ],
  "exempt": [
    {
      "name": "siteOffline",
      "reason": "output-not-json",
      "detail": "an object with the method configResolved"
    }
  ],
  "others": {
    "classes": [],
    "values": 11,
    "types": 14
  }
};
