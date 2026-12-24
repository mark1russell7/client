// The manifest of @mark1russell7/site-pages 0.9.9, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/site-pages",
  "version": "0.9.9",
  "entry": "./react",
  "namespace": [
    "sitePages",
    "react"
  ],
  "$defs": {
    "FrontmatterResult": {
      "type": "object",
      "properties": {
        "meta": {
          "$ref": "#/$defs/PageMeta"
        },
        "errors": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The list is empty when the frontmatter is correct."
        }
      },
      "required": [
        "meta",
        "errors"
      ]
    },
    "PageMeta": {
      "type": "object",
      "properties": {
        "title": {
          "type": "string",
          "description": "The full title of the page. The heading, the document title and the search results show it."
        },
        "nav": {
          "type": "string",
          "description": "A short name for the sidebar and for the links to the previous and the next pages. The default is the title."
        },
        "description": {
          "type": "string",
          "description": "One or two sentences. The page header, the meta description and the search results show it."
        },
        "order": {
          "type": "number",
          "description": "The position of the page in its section. A lower number comes first. A folder shows at its lowest number."
        },
        "status": {
          "enum": [
            "draft",
            "final"
          ]
        },
        "layout": {
          "const": "wide",
          "description": "The value `wide` gives the article the width of the table of contents too."
        }
      },
      "required": [
        "title",
        "description",
        "order"
      ]
    },
    "ResolvedTheme": {
      "enum": [
        "dark",
        "light"
      ]
    },
    "ThemeColors": {
      "type": "object",
      "properties": {
        "series": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The categorical colors of the series, in a fixed order."
        },
        "page": {
          "type": "string"
        },
        "surface": {
          "type": "string"
        },
        "surfaceSunken": {
          "type": "string"
        },
        "ink": {
          "type": "string"
        },
        "inkSecondary": {
          "type": "string"
        },
        "inkMuted": {
          "type": "string"
        },
        "rule": {
          "type": "string"
        },
        "ruleStrong": {
          "type": "string"
        },
        "grid": {
          "type": "string"
        },
        "accent": {
          "type": "string"
        },
        "accentWash": {
          "type": "string"
        },
        "mark": {
          "type": "string"
        },
        "chartGrid": {
          "type": "string"
        },
        "chartAxis": {
          "type": "string"
        },
        "status": {
          "type": "object",
          "properties": {
            "good": {
              "type": "string"
            },
            "goodInk": {
              "type": "string"
            },
            "warning": {
              "type": "string"
            },
            "warningInk": {
              "type": "string"
            },
            "critical": {
              "type": "string"
            },
            "criticalInk": {
              "type": "string"
            },
            "neutral": {
              "type": "string"
            }
          },
          "required": [
            "good",
            "goodInk",
            "warning",
            "warningInk",
            "critical",
            "criticalInk",
            "neutral"
          ]
        }
      },
      "required": [
        "series",
        "page",
        "surface",
        "surfaceSunken",
        "ink",
        "inkSecondary",
        "inkMuted",
        "rule",
        "ruleStrong",
        "grid",
        "accent",
        "accentWash",
        "mark",
        "chartGrid",
        "chartAxis",
        "status"
      ]
    }
  },
  "procedures": [
    {
      "name": "folderLabel",
      "path": [
        "sitePages",
        "react",
        "folderLabel"
      ],
      "description": "This function gives the label of a folder: `getting-started` gives `Getting started`.",
      "params": [
        "folder"
      ],
      "input": {
        "type": "object",
        "properties": {
          "folder": {
            "type": "string"
          }
        },
        "required": [
          "folder"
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
      "name": "parseContentKey",
      "path": [
        "sitePages",
        "react",
        "parseContentKey"
      ],
      "description": "This function gives the section and the file of a glob key: `../../content/docs/a/b.mdx` gives `docs` and `a/b`.",
      "params": [
        "key"
      ],
      "input": {
        "type": "object",
        "properties": {
          "key": {
            "type": "string"
          }
        },
        "required": [
          "key"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "object",
            "properties": {
              "section": {
                "type": "string"
              },
              "file": {
                "type": "string"
              }
            },
            "required": [
              "section",
              "file"
            ]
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
    },
    {
      "name": "parsePageMeta",
      "path": [
        "sitePages",
        "react",
        "parsePageMeta"
      ],
      "description": "This function examines the frontmatter of a page. For an incorrect field, the result uses a safe value (the file name as the title, the end of the section as the order) and marks the page as a draft, so the page still shows.",
      "params": [
        "data",
        "fallbackTitle"
      ],
      "input": {
        "type": "object",
        "properties": {
          "data": {},
          "fallbackTitle": {
            "type": "string"
          }
        },
        "required": [
          "data",
          "fallbackTitle"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/FrontmatterResult"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "readThemeColors",
      "path": [
        "sitePages",
        "react",
        "readThemeColors"
      ],
      "description": "This function reads the color tokens from the computed style of `root`, the root element of the document when `root` is not given. With no document, it gives the light colors.",
      "params": [
        "root"
      ],
      "input": {
        "type": "object",
        "properties": {},
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ThemeColors"
      },
      "omitted": [
        "root"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "resolveTheme",
      "path": [
        "sitePages",
        "react",
        "resolveTheme"
      ],
      "description": "This function gives the theme that shows for `theme`, when the system asks for a dark theme or not.",
      "params": [
        "theme",
        "systemPrefersDark"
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
          },
          "systemPrefersDark": {
            "type": "boolean"
          }
        },
        "required": [
          "theme",
          "systemPrefersDark"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ResolvedTheme"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "seriesColor",
      "path": [
        "sitePages",
        "react",
        "seriesColor"
      ],
      "description": "This function gives the categorical color of the series at `index` (0 is the first series). The colors do not cycle: each series after the last color gets the last color, so a chart puts extra series into one group \"Other\".",
      "params": [
        "colors",
        "index"
      ],
      "input": {
        "type": "object",
        "properties": {
          "colors": {
            "$ref": "#/$defs/ThemeColors"
          },
          "index": {
            "type": "number"
          }
        },
        "required": [
          "colors",
          "index"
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
      "name": "slugOf",
      "path": [
        "sitePages",
        "react",
        "slugOf"
      ],
      "description": "This function gives the slug of a content file: `index` gives an empty text, and `monitors/index` gives `monitors`.",
      "params": [
        "file"
      ],
      "input": {
        "type": "object",
        "properties": {
          "file": {
            "type": "string"
          }
        },
        "required": [
          "file"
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
      "name": "themeLabel",
      "path": [
        "sitePages",
        "react",
        "themeLabel"
      ],
      "description": "This function gives the name of a theme for a button.",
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
      "name": "Callout",
      "reason": "output-not-json",
      "detail": "type: (props: any) => ReactNode | Promise<ReactNode>"
    },
    {
      "name": "ContentRegistryProvider",
      "reason": "input-not-json",
      "detail": "arg0.registry: an object with the method sections"
    },
    {
      "name": "PageFooter",
      "reason": "function-parameter",
      "detail": "arg0.page.load: () => Promise<M>"
    },
    {
      "name": "PreferenceStoreProvider",
      "reason": "input-not-json",
      "detail": "arg0.store: an object with the method get"
    },
    {
      "name": "SectionSidebar",
      "reason": "function-parameter",
      "detail": "arg0.items.pages.load: () => Promise<M>"
    },
    {
      "name": "SiteLinkProvider",
      "reason": "output-not-json",
      "detail": "type: (props: any) => ReactNode | Promise<ReactNode>"
    },
    {
      "name": "Tab",
      "reason": "output-not-json",
      "detail": "type: (props: any) => ReactNode | Promise<ReactNode>"
    },
    {
      "name": "TableOfContents",
      "reason": "output-not-json",
      "detail": "type: (props: any) => ReactNode | Promise<ReactNode>"
    },
    {
      "name": "Tabs",
      "reason": "output-not-json",
      "detail": "type: (props: any) => ReactNode | Promise<ReactNode>"
    },
    {
      "name": "ThemeProvider",
      "reason": "input-not-json",
      "detail": "arg0.store: an object with the method get"
    },
    {
      "name": "ThemeToggle",
      "reason": "output-not-json",
      "detail": "type: (props: any) => ReactNode | Promise<ReactNode>"
    },
    {
      "name": "createBrowserPreferenceStore",
      "reason": "output-not-json",
      "detail": "an object with the method get"
    },
    {
      "name": "createContentRegistry",
      "reason": "function-parameter",
      "detail": "entries.load: () => Promise<M>"
    },
    {
      "name": "createMemoryPreferenceStore",
      "reason": "output-not-json",
      "detail": "an object with the method get"
    },
    {
      "name": "useContentRegistry",
      "reason": "output-not-json",
      "detail": "an object with the method sections"
    },
    {
      "name": "usePreferenceStore",
      "reason": "output-not-json",
      "detail": "an object with the method get"
    },
    {
      "name": "useSiteLinks",
      "reason": "output-not-json",
      "detail": "Link: ComponentClass<SiteLinkProps, any>"
    },
    {
      "name": "useStoredFlag",
      "reason": "output-not-json",
      "detail": "(value: boolean) => void"
    },
    {
      "name": "useTheme",
      "reason": "output-not-json",
      "detail": "setTheme: (theme: \"auto\" | \"light\" | \"dark\") => void"
    },
    {
      "name": "useThemeColors",
      "reason": "overlay",
      "detail": "It is a component or a hook of React. It works only in the render of a page."
    }
  ],
  "others": {
    "classes": [],
    "values": 2,
    "types": 28
  }
};
