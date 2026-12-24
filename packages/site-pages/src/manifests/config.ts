// The manifest of @mark1russell7/site-pages 0.9.9, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/site-pages",
  "version": "0.9.9",
  "entry": "./config",
  "namespace": [
    "sitePages",
    "config"
  ],
  "$defs": {
    "SiteConfig": {
      "type": "object",
      "properties": {
        "build": {
          "type": "string",
          "description": "The command that builds the site. It is the one necessary key, with `out`."
        },
        "out": {
          "type": "string",
          "description": "The folder of the built site."
        },
        "env": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "string"
          },
          "description": "The environment variables of the build. `{owner}` and `{repo}` change in each value."
        },
        "github-token": {
          "type": "boolean",
          "description": "`true` gives the build the token of the job as `GITHUB_TOKEN`."
        },
        "node-version": {
          "type": "string",
          "description": "The Node.js version of the build."
        },
        "node-version-file": {
          "type": "string",
          "description": "A file with the Node.js version, for example `.nvmrc`. It replaces `node-version`."
        },
        "site-pages": {
          "type": "boolean",
          "description": "`true` adds the Releases page and the Status page."
        },
        "site-pages-version": {
          "type": "string",
          "description": "The npm version of site-pages for its pages. Empty uses the template commit."
        },
        "roadmap": {
          "type": "string",
          "description": "The roadmap file of the Status page, for example `docs/ROADMAP.md`."
        },
        "base": {
          "type": "string",
          "description": "The base path of the site, for example `/{repo}/`."
        },
        "packages": {
          "type": "string",
          "description": "The npm packages of the Releases page, with commas between them."
        },
        "changesets": {
          "type": "string",
          "description": "The folder of the changesets of the Status page."
        },
        "group": {
          "type": "string",
          "description": "The group of the pages of the site."
        },
        "css": {
          "type": "string",
          "description": "A style file of the site for the pages of site-pages."
        },
        "site-name": {
          "type": "string",
          "description": "The name of the site in the bar and in the titles."
        },
        "data-only": {
          "type": "boolean",
          "description": "`true` writes only the data files of the pages, with no HTML."
        },
        "data-stamps": {
          "type": "string",
          "description": "A file of data stamps, for the freshness gate."
        },
        "site-check": {
          "type": "boolean",
          "description": "`true` checks the pages in a browser at each width."
        },
        "site-check-pages": {
          "type": "string",
          "description": "The pages of the site check, with commas between them."
        },
        "site-check-widths": {
          "type": "string",
          "description": "The widths of the site check, with commas between them."
        },
        "site-check-probe": {
          "type": "string",
          "description": "A probe script of the site check."
        },
        "site-check-bare-errors": {
          "type": "string",
          "description": "What a text with the shape of an error outside an error view does: `fail` or `report`. Empty reads `sitePages.bareErrors` of package.json."
        },
        "site-check-wide-font": {
          "type": "string",
          "description": "What a view that fits only in its own fonts, not in a wide font, does: `fail`, `report` or `off`. Empty reads `sitePages.wideFont` of package.json."
        },
        "site-check-playwright": {
          "type": "string",
          "description": "The Playwright version of the site check."
        },
        "playwright-browsers": {
          "type": "string",
          "description": "The Playwright browsers of the build, with spaces between them. The action `setup-playwright` installs them before the build."
        },
        "playwright-command": {
          "type": "string",
          "description": "The command that runs the Playwright CLI of the repository, for the install of `playwright-browsers`."
        },
        "site-bar": {
          "type": "boolean",
          "description": "`true` gives each page the bar of the site."
        },
        "site-bar-pages": {
          "type": "string",
          "description": "The pages of the bar, with commas between them."
        },
        "site-bar-npm": {
          "type": "string",
          "description": "The npm name of the package of the site, for the npm link of the bar."
        },
        "scroll-cue": {
          "type": "boolean",
          "description": "`true` gives each code block the scroll cue."
        },
        "indexnow-key": {
          "type": "string",
          "description": "A key of IndexNow. After each deploy that is not scheduled, the URLs go to the engines."
        }
      },
      "required": [
        "build",
        "out",
        "env",
        "github-token",
        "node-version",
        "node-version-file",
        "site-pages",
        "site-pages-version",
        "roadmap",
        "base",
        "packages",
        "changesets",
        "group",
        "css",
        "site-name",
        "data-only",
        "data-stamps",
        "site-check",
        "site-check-pages",
        "site-check-widths",
        "site-check-probe",
        "site-check-bare-errors",
        "site-check-wide-font",
        "site-check-playwright",
        "playwright-browsers",
        "playwright-command",
        "site-bar",
        "site-bar-pages",
        "site-bar-npm",
        "scroll-cue",
        "indexnow-key"
      ]
    },
    "SiteConfigInput": {
      "type": "object",
      "properties": {
        "file": {
          "type": "string",
          "description": "The text of .github/site.json, or undefined when the repository has no such file."
        },
        "path": {
          "type": "string",
          "description": "The path of the file, for the messages."
        },
        "inputs": {
          "type": "object",
          "properties": {},
          "additionalProperties": {},
          "description": "The inputs of the workflow (toJSON(inputs)), or undefined when the workflow has no old inputs."
        },
        "repository": {
          "type": "string",
          "description": "The repository, \"owner/name\"."
        }
      },
      "required": [
        "path",
        "repository"
      ]
    },
    "SiteConfigResult": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "config": {
              "$ref": "#/$defs/SiteConfig"
            },
            "source": {
              "enum": [
                "file",
                "inputs"
              ]
            }
          },
          "required": [
            "config",
            "source"
          ]
        },
        {
          "type": "object",
          "properties": {
            "error": {
              "type": "string"
            }
          },
          "required": [
            "error"
          ]
        }
      ]
    }
  },
  "procedures": [
    {
      "name": "fillRepository",
      "path": [
        "sitePages",
        "config",
        "fillRepository"
      ],
      "description": "This function puts the owner and the name of the repository in for {owner} and {repo}.",
      "params": [
        "value",
        "repository"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {
            "type": "string"
          },
          "repository": {
            "type": "string"
          }
        },
        "required": [
          "value",
          "repository"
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
      "name": "inputsGiven",
      "path": [
        "sitePages",
        "config",
        "inputsGiven"
      ],
      "description": "This function gives the keys of the site config that the inputs of a workflow give with a value other than the default. The input `env` of `reusable-pages.yml` is a JSON string, and `\"{}\"` or an empty string is its default.",
      "params": [
        "inputs"
      ],
      "input": {
        "type": "object",
        "properties": {
          "inputs": {
            "type": "object",
            "properties": {},
            "additionalProperties": {}
          }
        },
        "required": [
          "inputs"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "enum": [
            "base",
            "build",
            "changesets",
            "css",
            "data-only",
            "data-stamps",
            "env",
            "github-token",
            "group",
            "indexnow-key",
            "node-version",
            "node-version-file",
            "out",
            "packages",
            "playwright-browsers",
            "playwright-command",
            "roadmap",
            "scroll-cue",
            "site-bar",
            "site-bar-npm",
            "site-bar-pages",
            "site-check",
            "site-check-bare-errors",
            "site-check-pages",
            "site-check-playwright",
            "site-check-probe",
            "site-check-wide-font",
            "site-check-widths",
            "site-name",
            "site-pages",
            "site-pages-version"
          ]
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "resolveSiteConfig",
      "path": [
        "sitePages",
        "config",
        "resolveSiteConfig"
      ],
      "description": "This function gives the site config of a repository from its file, or from the old inputs when it has no file. The workflow uses only the file. Thus a repository with the file gets an error for a site input that is not its default.",
      "params": [
        "input"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/SiteConfigInput"
          }
        },
        "required": [
          "input"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/SiteConfigResult"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    }
  ],
  "exempt": [],
  "others": {
    "classes": [],
    "values": 2,
    "types": 6
  }
};
