// The manifest of @mark1russell7/site-pages 0.9.9, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/site-pages",
  "version": "0.9.9",
  "entry": ".",
  "namespace": [
    "sitePages"
  ],
  "$defs": {
    "BoardIssue": {
      "type": "object",
      "properties": {
        "number": {
          "type": "number"
        },
        "title": {
          "type": "string"
        },
        "url": {
          "type": "string"
        },
        "author": {
          "type": "string"
        },
        "createdAt": {
          "type": "string"
        },
        "updatedAt": {
          "type": "string"
        },
        "labels": {
          "type": "array",
          "items": {
            "type": "string"
          }
        }
      },
      "required": [
        "number",
        "title",
        "url",
        "author",
        "createdAt",
        "updatedAt",
        "labels"
      ]
    },
    "BoardItem": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "title": {
          "type": "string"
        },
        "status": {
          "type": "string",
          "description": "The text of the Status cell, as the roadmap has it."
        },
        "statusClass": {
          "$ref": "#/$defs/StatusClass"
        },
        "owner": {
          "type": "string"
        },
        "area": {
          "type": "string"
        },
        "needs": {
          "type": "string",
          "description": "The IDs that the item needs, as the roadmap has them."
        },
        "section": {
          "type": "string",
          "description": "The nearest heading above the table, as plain text."
        },
        "line": {
          "type": "number",
          "description": "The line of the row in the roadmap file."
        },
        "links": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Link"
          }
        }
      },
      "required": [
        "id",
        "title",
        "status",
        "statusClass",
        "section",
        "line",
        "links"
      ]
    },
    "BoardPullRequest": {
      "type": "object",
      "properties": {
        "number": {
          "type": "number"
        },
        "title": {
          "type": "string"
        },
        "url": {
          "type": "string"
        },
        "author": {
          "type": "string"
        },
        "branch": {
          "type": "string"
        },
        "draft": {
          "type": "boolean"
        },
        "createdAt": {
          "type": "string"
        },
        "updatedAt": {
          "type": "string"
        },
        "labels": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "checks": {
          "$ref": "#/$defs/CheckState"
        }
      },
      "required": [
        "number",
        "title",
        "url",
        "author",
        "branch",
        "draft",
        "createdAt",
        "updatedAt",
        "labels",
        "checks"
      ]
    },
    "BoardSection": {
      "type": "object",
      "properties": {
        "slug": {
          "type": "string"
        },
        "label": {
          "type": "string"
        },
        "open": {
          "type": "number"
        },
        "done": {
          "type": "number"
        }
      },
      "required": [
        "slug",
        "label",
        "open",
        "done"
      ]
    },
    "BuildResult": {
      "type": "object",
      "properties": {
        "files": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The written files, as absolute paths."
        },
        "releases": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Release"
          }
        },
        "status": {
          "$ref": "#/$defs/StatusBoardData"
        }
      },
      "required": [
        "files",
        "releases",
        "status"
      ]
    },
    "CaptureOptions": {
      "type": "object",
      "properties": {
        "keepCustomProperties": {
          "type": "boolean",
          "description": "True to keep the value of each custom property (`--name: value`) in a style. Such a value is a fixed color for one theme. The default is false."
        }
      }
    },
    "ChangelogEntry": {
      "type": "object",
      "properties": {
        "commit": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "The short SHA of the commit, or null for an entry without a commit."
        },
        "text": {
          "type": "string",
          "description": "The first sentence of the entry, with its code spans."
        }
      },
      "required": [
        "commit",
        "text"
      ]
    },
    "ChangelogFault": {
      "type": "object",
      "properties": {
        "version": {
          "type": "string"
        },
        "kind": {
          "$ref": "#/$defs/ChangelogFaultKind"
        },
        "statement": {
          "type": "string",
          "description": "The first statement of the section, or an empty text when it has none."
        }
      },
      "required": [
        "version",
        "kind",
        "statement"
      ]
    },
    "ChangelogFaultKind": {
      "enum": [
        "break-unmarked",
        "mark-without-break",
        "no-statement",
        "version-kind-only"
      ]
    },
    "ChangelogFaultOptions": {
      "type": "object",
      "properties": {
        "from": {
          "type": "string",
          "description": "The oldest version to examine. Older sections can follow older habits, so a caller can leave them out."
        },
        "fixedGroup": {
          "type": "boolean",
          "description": "This option states that all the packages of a fixed group raise one version together. Then the raise of a section with no change or with only PATCH changes comes from another package. Such a section has no break fault, and a section with no change has no statement fault."
        }
      }
    },
    "ChangelogFileFault": {
      "type": "object",
      "properties": {
        "file": {
          "type": "string",
          "description": "The path of the changelog file in the repository, with `/`."
        },
        "version": {
          "type": "string"
        },
        "kind": {
          "enum": [
            "break-unmarked",
            "mark-without-break",
            "no-statement",
            "version-kind-only"
          ],
          "description": "The kind of the fault, as `changelogFaults` gives it."
        },
        "statement": {
          "type": "string",
          "description": "The first statement of the section, or an empty text when it has none."
        }
      },
      "required": [
        "file",
        "version",
        "kind",
        "statement"
      ]
    },
    "ChangelogReading": {
      "type": "object",
      "properties": {
        "from": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "The oldest version that the gate examines: the field `sitePages.changelogFrom` of the root `package.json`. It is null when the repository has no such field. Then the reading only reports."
        },
        "sections": {
          "type": "number",
          "description": "The count of the version sections of the changelogs that the reading examined."
        },
        "faults": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ChangelogFileFault"
          },
          "description": "The faults of those sections, in the order of the files."
        }
      },
      "required": [
        "from",
        "sections",
        "faults"
      ]
    },
    "ChangelogSection": {
      "type": "object",
      "properties": {
        "version": {
          "type": "string"
        },
        "heading": {
          "type": "string",
          "description": "The text of the version heading, without the `##` marks."
        },
        "entries": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ChangelogEntry"
          }
        }
      },
      "required": [
        "version",
        "heading",
        "entries"
      ]
    },
    "ChangelogSource": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string",
          "description": "The npm name of the package."
        },
        "file": {
          "type": "string",
          "description": "The path of the file in the repository, with `/`."
        },
        "markdown": {
          "type": "string"
        }
      },
      "required": [
        "name",
        "file",
        "markdown"
      ]
    },
    "CheckState": {
      "enum": [
        "failure",
        "none",
        "pending",
        "success"
      ]
    },
    "CronLine": {
      "type": "object",
      "properties": {
        "line": {
          "type": "number",
          "description": "The number of the line in the file, from 1."
        },
        "cron": {
          "type": "string",
          "description": "The cron text, with no quotes and no comment."
        }
      },
      "required": [
        "line",
        "cron"
      ]
    },
    "Crumb": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string"
        },
        "path": {
          "type": "string"
        }
      },
      "required": [
        "name",
        "path"
      ]
    },
    "DataLimit": {
      "type": "object",
      "properties": {
        "days": {
          "type": "number",
          "description": "The largest age of the data, in days."
        },
        "reason": {
          "type": "string",
          "description": "The reason for the limit, as one sentence. The page shows it."
        },
        "workflow": {
          "type": "string",
          "description": "The path of the workflow from the root of the repository. Its schedule must meet the limit."
        },
        "ruling": {
          "type": "string",
          "description": "The link to the public ruling. A limit over `MAX_LIMIT_DAYS_WITHOUT_RULING` needs it."
        },
        "startsAt": {
          "type": "string",
          "description": "The ISO time at which the age rule and the commit rule start, at most `LAST_LIMIT_START`. A site removes this field at the first green read of its workflow."
        }
      },
      "required": [
        "days",
        "reason",
        "workflow"
      ]
    },
    "DataRun": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "url": {
          "type": "string"
        },
        "date": {
          "type": "string",
          "description": "The ISO time of the start of the run."
        },
        "engines": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "string"
          },
          "description": "The version of each engine of the run, by its npm name."
        },
        "method": {
          "type": "string",
          "description": "The words for data that no CI run made, for example `lab run` or `hand count`. The page shows them in place of `run`."
        },
        "commit": {
          "type": "string",
          "description": "The full commit of the code that ran. It is not the commit that added a copy of the data. A study with a limit in force needs it."
        }
      },
      "required": [
        "id",
        "url",
        "date",
        "engines"
      ]
    },
    "DataStamps": {
      "type": "object",
      "properties": {
        "schema": {
          "const": "data-stamp/1"
        },
        "pages": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/PageStamp"
          }
        }
      },
      "required": [
        "schema",
        "pages"
      ]
    },
    "DataStampsParse": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": false
            },
            "faults": {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          },
          "required": [
            "ok",
            "faults"
          ]
        },
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": true
            },
            "stamps": {
              "$ref": "#/$defs/DataStamps"
            }
          },
          "required": [
            "ok",
            "stamps"
          ]
        }
      ]
    },
    "FailingCase": {
      "type": "object",
      "properties": {
        "page": {
          "type": "string",
          "description": "The path of the page."
        },
        "at": {
          "type": "string",
          "description": "The ISO time of the case."
        },
        "fault": {
          "type": "string",
          "description": "The first fault at that time. A case with no fault tells that the gate does not hold the page."
        }
      },
      "required": [
        "page",
        "at"
      ]
    },
    "FreshnessCheck": {
      "type": "object",
      "properties": {
        "faults": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "Each break of a rule. One fault fails the gate."
        },
        "notRun": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "Each rule that the gate could not run, with the reason."
        },
        "warnings": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "Each break before the gate fails on it, with the time from which it fails. A warning does not fail the gate."
        }
      },
      "required": [
        "faults",
        "notRun",
        "warnings"
      ]
    },
    "FreshnessOptions": {
      "type": "object",
      "properties": {
        "now": {
          "type": "string",
          "description": "The ISO time of the check."
        },
        "times": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/NpmVersionTime"
          },
          "description": "The publication times of the engines on npm."
        },
        "maxAgeDays": {
          "type": "number",
          "description": "The limit of the age. The default is `MAX_DATA_AGE_DAYS`."
        },
        "maxMinorsBehind": {
          "type": "number",
          "description": "The limit of the minor versions. The default is `MAX_MINORS_BEHIND`."
        },
        "schedules": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "anyOf": [
              {
                "type": "string"
              },
              {
                "type": "number"
              }
            ]
          },
          "description": "The schedule of each workflow of a limit. A number is the largest gap between its starts in days. A text tells why the gate cannot read it."
        },
        "workspace": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/WorkspaceVersion"
            }
          },
          "description": "The versions of each package of the repository, by its npm name. The first version is the version at the build commit. An engine with a name here is a package of the same repository, so the gate reads its version here and not on npm."
        },
        "versionGraceDays": {
          "type": "number",
          "description": "The days of grace after the commit that raised a package of the repository past the limit. The default is `VERSION_GRACE_DAYS`."
        },
        "workspaceStartsAt": {
          "type": "string",
          "description": "The start of the version rule for an engine of the same repository. The default is `WORKSPACE_RULE_START`."
        }
      },
      "required": [
        "now",
        "times"
      ]
    },
    "GitHubOpenWork": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "available": {
              "const": false
            },
            "reason": {
              "type": "string"
            }
          },
          "required": [
            "available",
            "reason"
          ]
        },
        {
          "type": "object",
          "properties": {
            "available": {
              "const": true
            },
            "pullRequests": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/BoardPullRequest"
              }
            },
            "issues": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/BoardIssue"
              }
            },
            "totals": {
              "$ref": "#/$defs/OpenWorkTotals"
            }
          },
          "required": [
            "available",
            "pullRequests",
            "issues",
            "totals"
          ]
        }
      ]
    },
    "GitHubRelease": {
      "type": "object",
      "properties": {
        "tag": {
          "type": "string"
        },
        "name": {
          "type": "string"
        },
        "body": {
          "type": "string",
          "description": "The text of the release, as Markdown."
        },
        "publishedAt": {
          "type": "string",
          "description": "The ISO date of the publication."
        },
        "url": {
          "type": "string"
        },
        "prerelease": {
          "type": "boolean"
        }
      },
      "required": [
        "tag",
        "name",
        "body",
        "publishedAt",
        "url",
        "prerelease"
      ]
    },
    "HeadOptions": {
      "type": "object",
      "properties": {
        "fallbackDescription": {
          "type": "string",
          "description": "The description of a route with no description. The default is the software description of the site."
        },
        "images": {
          "type": "boolean",
          "description": "False when the build makes no Open Graph images. Then no tag refers to an image, and the Twitter card is a summary. The default is true."
        },
        "locale": {
          "anyOf": [
            {
              "const": false
            },
            {
              "type": "string"
            }
          ],
          "description": "The value of `og:locale`, or false for no tag. The default is `en_US`."
        },
        "programmingLanguage": {
          "type": "string",
          "description": "The language of the library. The default is `TypeScript`."
        },
        "runtimePlatforms": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The platforms of the library. The default is `[\"Web browsers\"]`."
        },
        "trailingSlash": {
          "type": "boolean",
          "description": "True to give each route except the home page a slash at the end of its URL. The default is false."
        },
        "breadcrumbs": {
          "enum": [
            "parents",
            "section"
          ],
          "description": "The form of the breadcrumb trail. The default is `parents`."
        },
        "articleSection": {
          "type": "boolean",
          "description": "True to give each article the `articleSection` of its route in the structured data. The default is false."
        },
        "articleAuthor": {
          "type": "boolean",
          "description": "True to give each article the author of the site in the structured data. The default is false."
        },
        "imageAlt": {
          "type": "object",
          "description": "This function gives the text alternative of the Open Graph image of a route. One call of a pure procedure, as data, for the function (route: StaticRoute, site: SiteFacts) => string. It reads each parameter as {\"$ref\": \"<name>\"}: route, site.",
          "required": [
            "$proc"
          ],
          "properties": {
            "$proc": {
              "type": "array",
              "items": {
                "type": "string"
              },
              "minItems": 1
            },
            "input": {},
            "$when": {
              "const": "$never"
            }
          },
          "x-procedures-program": {
            "params": [
              "route",
              "site"
            ],
            "inputs": [
              {
                "$ref": "#/$defs/StaticRoute"
              },
              {
                "$ref": "#/$defs/SiteFacts"
              }
            ],
            "output": {
              "type": "string"
            }
          }
        }
      }
    },
    "HomeRouteOptions": {
      "type": "object",
      "properties": {
        "fallbackTitle": {
          "type": "string",
          "description": "The title when the template has no title element. The default is an empty text."
        },
        "heading": {
          "type": "string",
          "description": "The heading of the home page. The default is the text after the first `\": \"` of the title, else the full title."
        }
      }
    },
    "ItemGroup": {
      "type": "object",
      "properties": {
        "statusClass": {
          "$ref": "#/$defs/StatusClass"
        },
        "items": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/BoardItem"
          }
        }
      },
      "required": [
        "statusClass",
        "items"
      ]
    },
    "KpiEngine": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string",
          "description": "The name of the engine, for example its npm name."
        },
        "version": {
          "type": "string"
        }
      },
      "required": [
        "name",
        "version"
      ]
    },
    "KpiFile": {
      "type": "object",
      "properties": {
        "format": {
          "const": "kpi/1"
        },
        "project": {
          "type": "string",
          "description": "The name of the project, in lowercase words with single hyphens."
        },
        "at": {
          "type": "string",
          "description": "The ISO time of the data in UTC, and not the time of the build."
        },
        "commit": {
          "type": "string",
          "description": "The full commit of the build."
        },
        "measures": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/KpiMeasure"
          }
        },
        "engines": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/KpiEngine"
          },
          "description": "The engines that made the data. The Status page shows them."
        }
      },
      "required": [
        "format",
        "project",
        "at",
        "commit",
        "measures"
      ]
    },
    "KpiInput": {
      "type": "object",
      "properties": {
        "project": {
          "type": "string",
          "description": "The name of the project, in lowercase words with single hyphens."
        },
        "at": {
          "type": "string",
          "description": "The ISO time of the data in UTC, and not the time of the build."
        },
        "commit": {
          "type": "string",
          "description": "The full commit of the build."
        },
        "measures": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/KpiMeasure"
          }
        },
        "engines": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/KpiEngine"
          },
          "description": "The engines that made the data. The Status page shows them."
        }
      },
      "required": [
        "project",
        "at",
        "commit",
        "measures"
      ]
    },
    "KpiMeasure": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string",
          "description": "The name of the measure, in lowercase words with single hyphens."
        },
        "value": {
          "type": "number"
        },
        "unit": {
          "type": "string"
        },
        "at": {
          "type": "string",
          "description": "The ISO time of the data of this measure in UTC. Without it, the measure has the time of the file."
        },
        "notCounted": {
          "type": "string",
          "description": "The things that this count does not read, in plain words. So a 0 does not seem to tell more than the count measured."
        },
        "targets": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/KpiTarget"
          },
          "description": "The values that the project plans for this measure, each with its date. The list is in the order of the dates."
        }
      },
      "required": [
        "id",
        "value"
      ]
    },
    "KpiTarget": {
      "type": "object",
      "properties": {
        "value": {
          "type": "number",
          "description": "The planned value. It is a finite number that is not negative."
        },
        "by": {
          "type": "string",
          "description": "The date of the plan in UTC, as `YYYY-MM-DD`."
        }
      },
      "required": [
        "value",
        "by"
      ]
    },
    "Link": {
      "type": "object",
      "properties": {
        "label": {
          "type": "string"
        },
        "url": {
          "type": "string"
        }
      },
      "required": [
        "label",
        "url"
      ]
    },
    "LinkOptions": {
      "type": "object",
      "properties": {
        "file": {
          "type": "string",
          "description": "The path of the roadmap file in the repository."
        },
        "repository": {
          "type": "string",
          "description": "\"owner/name\" of the repository."
        },
        "ref": {
          "type": "string",
          "description": "The branch or the commit of the relative links. The default is \"HEAD\"."
        }
      }
    },
    "MarkdownTable": {
      "type": "object",
      "properties": {
        "section": {
          "type": "string",
          "description": "The nearest heading above the table, as plain text."
        },
        "line": {
          "type": "number",
          "description": "The line of the header."
        },
        "header": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The header names, in lowercase plain text."
        },
        "rows": {
          "type": "array",
          "items": {
            "type": "object",
            "properties": {
              "line": {
                "type": "number"
              },
              "cells": {
                "type": "array",
                "items": {
                  "type": "string"
                }
              }
            },
            "required": [
              "line",
              "cells"
            ]
          }
        }
      },
      "required": [
        "section",
        "line",
        "header",
        "rows"
      ]
    },
    "NoAgeLimit": {
      "type": "object",
      "properties": {
        "reproduce": {
          "type": "string",
          "description": "The reason that no run of the current code can reproduce the numbers."
        },
        "today": {
          "type": "string",
          "description": "The reason that the page claims nothing about today."
        }
      },
      "required": [
        "reproduce",
        "today"
      ]
    },
    "NpmVersionTime": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string"
        },
        "version": {
          "type": "string"
        },
        "date": {
          "type": "string"
        }
      },
      "required": [
        "name",
        "version",
        "date"
      ]
    },
    "OgFamilies": {
      "type": "object",
      "properties": {
        "sans": {
          "type": "string"
        },
        "mono": {
          "type": "string"
        }
      },
      "required": [
        "sans",
        "mono"
      ]
    },
    "OgFontFiles": {
      "type": "object",
      "properties": {
        "sans": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "mono": {
          "type": "array",
          "items": {
            "type": "string"
          }
        }
      },
      "required": [
        "sans",
        "mono"
      ]
    },
    "OpenWorkTotals": {
      "type": "object",
      "properties": {
        "pullRequests": {
          "type": "number"
        },
        "issues": {
          "type": "number"
        }
      },
      "required": [
        "pullRequests",
        "issues"
      ]
    },
    "PageHtmlOptions": {
      "type": "object",
      "properties": {
        "themeToggle": {
          "type": "string",
          "description": "The selector of the theme button. A prerendered page hides it until the app shows its own HTML. The button in the HTML shows the system theme and not the stored theme. The default is `[data-theme-toggle]`."
        }
      }
    },
    "PageOptions": {
      "type": "object",
      "properties": {
        "repository": {
          "type": "string",
          "description": "\"owner/name\" of the repository on GitHub."
        },
        "base": {
          "type": "string",
          "description": "The path of the site home, with a `/` at the start and at the end, for example `/client/`."
        },
        "siteName": {
          "type": "string",
          "description": "The name of the site in the header. The default is the name of the repository."
        },
        "extraCss": {
          "type": "string",
          "description": "More CSS for the page. It comes after the default CSS, so it can change each variable."
        },
        "generatedAt": {
          "type": "string",
          "description": "The ISO time of the build."
        },
        "commit": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "The commit of the build, or null."
        },
        "icon": {
          "type": "string",
          "description": "The `href` of the icon of the page. The default is `SITE_ICON_HREF`."
        }
      },
      "required": [
        "repository",
        "base",
        "generatedAt",
        "commit"
      ]
    },
    "PageParts": {
      "type": "object",
      "properties": {
        "title": {
          "type": "string",
          "description": "The title of the page, for example \"Releases\"."
        },
        "description": {
          "type": "string"
        },
        "current": {
          "enum": [
            "releases",
            "status"
          ],
          "description": "The page of the navigation that is current."
        },
        "main": {
          "type": "string",
          "description": "The HTML of the main content."
        },
        "script": {
          "type": "string",
          "description": "The ES module of the interactions."
        }
      },
      "required": [
        "title",
        "description",
        "current",
        "main",
        "script"
      ]
    },
    "PageSnapshot": {
      "type": "object",
      "properties": {
        "body": {
          "type": "string",
          "description": "The HTML in the root element."
        },
        "links": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The style sheet links and the module preload links that the app added to the head."
        },
        "colorAttributes": {
          "type": "array",
          "items": {
            "type": "array",
            "prefixItems": [
              {
                "type": "string"
              },
              {
                "type": "string"
              }
            ],
            "minItems": 2,
            "maxItems": 2
          },
          "description": "The SVG attributes with a theme color, as pairs of an attribute and a value."
        }
      },
      "required": [
        "body",
        "links",
        "colorAttributes"
      ]
    },
    "PageStamp": {
      "type": "object",
      "properties": {
        "page": {
          "type": "string"
        },
        "runs": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/DataRun"
          },
          "description": "Each run that gives data to the page."
        },
        "inFlight": {
          "$ref": "#/$defs/DataRun",
          "description": "The run on newer engines that is in progress."
        },
        "study": {
          "const": true,
          "description": "The page shows a study of the versions of its runs. A study has a `limit` or the field `noLimit`, and the rule of the engines does not apply to it."
        },
        "limit": {
          "$ref": "#/$defs/DataLimit",
          "description": "The age limit of this page, in place of the default."
        },
        "noLimit": {
          "$ref": "#/$defs/NoAgeLimit",
          "description": "The statements of a study with no age limit."
        }
      },
      "required": [
        "page",
        "runs"
      ]
    },
    "ParsedVersion": {
      "type": "object",
      "properties": {
        "major": {
          "type": "number"
        },
        "minor": {
          "type": "number"
        },
        "patch": {
          "type": "number"
        },
        "prerelease": {
          "type": "array",
          "items": {
            "type": "string"
          }
        }
      },
      "required": [
        "major",
        "minor",
        "patch",
        "prerelease"
      ]
    },
    "PrerenderMode": {
      "enum": [
        "auto",
        "off",
        "on"
      ]
    },
    "Release": {
      "type": "object",
      "properties": {
        "version": {
          "type": "string"
        },
        "date": {
          "type": "string",
          "description": "The ISO date of the version: from the git tag, the GitHub release, npm, or the changelog commit."
        },
        "kind": {
          "$ref": "#/$defs/ReleaseKind"
        },
        "changes": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ReleaseChange"
          },
          "description": "The changes, the change with the most packages first."
        },
        "links": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Link"
          },
          "description": "The pages of the version: the GitHub release, the changelog section and the npm page."
        }
      },
      "required": [
        "version",
        "date",
        "kind",
        "changes",
        "links"
      ]
    },
    "ReleaseChange": {
      "type": "object",
      "properties": {
        "commit": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "The short SHA of the commit, or null for an entry without a commit."
        },
        "text": {
          "type": "string",
          "description": "The first sentence of the entry, as inline Markdown."
        },
        "packages": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The npm names of the packages, sorted."
        }
      },
      "required": [
        "commit",
        "text",
        "packages"
      ]
    },
    "ReleaseGap": {
      "type": "object",
      "properties": {
        "version": {
          "type": "string"
        },
        "sources": {
          "type": "array",
          "items": {
            "enum": [
              "changelog",
              "current",
              "npm"
            ]
          }
        }
      },
      "required": [
        "version",
        "sources"
      ]
    },
    "ReleaseKind": {
      "enum": [
        "first",
        "major",
        "minor",
        "patch"
      ]
    },
    "ReleaseListSources": {
      "type": "object",
      "properties": {
        "changelog": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The versions of the changelog, from `changelogVersions`."
        },
        "current": {
          "type": "string",
          "description": "The version of the package at the build."
        },
        "npm": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The versions on npm. The check ignores a prerelease, because a prerelease is not a release."
        },
        "tags": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The versions that have a tag. A release makes its tag at its end."
        },
        "versionAt": {
          "type": "string",
          "description": "The ISO time of the commit that set `current`, from `versionCommitTime`."
        }
      }
    },
    "ReleasePoint": {
      "type": "object",
      "properties": {
        "version": {
          "type": "string"
        },
        "date": {
          "type": "string"
        },
        "kind": {
          "$ref": "#/$defs/ReleaseKind"
        }
      },
      "required": [
        "version",
        "date",
        "kind"
      ]
    },
    "ReleaseReading": {
      "type": "object",
      "properties": {
        "gaps": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ReleaseGap"
          },
          "description": "The versions that the list does not show, the newest first."
        },
        "inFlight": {
          "type": "string",
          "description": "The current version when it has no tag and its commit is less than 1 day old."
        }
      },
      "required": [
        "gaps"
      ]
    },
    "ReleaseSummary": {
      "type": "object",
      "properties": {
        "versions": {
          "type": "number"
        },
        "major": {
          "type": "number"
        },
        "minor": {
          "type": "number"
        },
        "patch": {
          "type": "number"
        },
        "first": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "The date of the oldest and of the newest version, or null without a release."
        },
        "last": {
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
        "versions",
        "major",
        "minor",
        "patch",
        "first",
        "last"
      ]
    },
    "RouteKind": {
      "enum": [
        "article",
        "home",
        "page"
      ]
    },
    "RouteUrlOptions": {
      "type": "object",
      "properties": {
        "trailingSlash": {
          "type": "boolean",
          "description": "True to give each route except the home page a slash at the end, for example `<site URL>docs/api/`. GitHub Pages then serves the `index.html` of the folder with no redirect. The default is false."
        }
      }
    },
    "SiteFacts": {
      "type": "object",
      "properties": {
        "url": {
          "type": "string",
          "description": "The absolute URL of the site, with a slash at the end."
        },
        "name": {
          "type": "string",
          "description": "The name of the site."
        },
        "libraryName": {
          "type": "string",
          "description": "The npm name of the library, when it is not the site name. The structured data then gives the site name as `alternateName`."
        },
        "softwareDescription": {
          "type": "string",
          "description": "What the library does."
        },
        "repository": {
          "type": "string",
          "description": "The URL of the source repository."
        },
        "license": {
          "type": "string",
          "description": "The SPDX ID of the license, for example `MIT`."
        },
        "keywords": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "version": {
          "type": "string"
        },
        "author": {
          "anyOf": [
            {
              "type": "string"
            },
            {
              "type": "object",
              "properties": {
                "name": {
                  "type": "string"
                },
                "url": {
                  "type": "string"
                }
              },
              "required": [
                "name"
              ]
            }
          ]
        }
      },
      "required": [
        "url",
        "name",
        "softwareDescription",
        "repository",
        "license"
      ]
    },
    "SitemapEntry": {
      "type": "object",
      "properties": {
        "url": {
          "type": "string"
        },
        "lastmod": {
          "type": "string"
        }
      },
      "required": [
        "url"
      ]
    },
    "SitemapOptions": {
      "type": "object",
      "properties": {
        "lastModified": {
          "type": "string",
          "description": "The date of the last change of each entry with no `lastmod`, in ISO 8601 form. The sitemap keeps its first 10 characters, the day."
        },
        "indent": {
          "type": "string",
          "description": "The indentation of one level of the XML. The default is two spaces."
        }
      }
    },
    "StaticPageParts": {
      "type": "object",
      "properties": {
        "route": {
          "$ref": "#/$defs/StaticRoute"
        },
        "head": {
          "type": "string",
          "description": "The head tags of the route, one on each line, with no indentation (refer to `headTags`)."
        },
        "snapshot": {
          "$ref": "#/$defs/PageSnapshot"
        },
        "tokens": {
          "type": "array",
          "items": {
            "type": "array",
            "prefixItems": [
              {
                "type": "string"
              },
              {
                "type": "string"
              }
            ],
            "minItems": 2,
            "maxItems": 2
          }
        }
      },
      "required": [
        "route",
        "head"
      ]
    },
    "StaticRoute": {
      "type": "object",
      "properties": {
        "path": {
          "type": "string",
          "description": "The path after the base URL, with no slash at the two ends, for example `docs/concepts/marks`. The home page is `\"\"`."
        },
        "title": {
          "type": "string",
          "description": "The document title, for example `Marks – my-library`."
        },
        "heading": {
          "type": "string",
          "description": "The title of the page without the site name, for example `Marks`."
        },
        "description": {
          "type": "string",
          "description": "The description of the page. Without it, the head tags use the fallback description."
        },
        "kind": {
          "enum": [
            "article",
            "home",
            "page"
          ],
          "description": "The kind of the page. Without it, the route `\"\"` is the home page, and each other route is an article."
        },
        "section": {
          "type": "string",
          "description": "The group of the page, for example `Concepts`. The head tags give it as `article:section`."
        },
        "crumb": {
          "type": "string",
          "description": "The name of the page in the breadcrumbs, when it is not the heading."
        },
        "noindex": {
          "type": "boolean",
          "description": "True for a page that search engines must not keep, for example a draft. The sitemap does not list it."
        }
      },
      "required": [
        "path",
        "title",
        "heading"
      ]
    },
    "StatusBoardData": {
      "type": "object",
      "properties": {
        "generatedAt": {
          "type": "string",
          "description": "The ISO time of the build that read the data."
        },
        "commit": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "The commit of the build, or null."
        },
        "source": {
          "type": "object",
          "properties": {
            "roadmap": {
              "anyOf": [
                {
                  "type": "null"
                },
                {
                  "type": "string"
                }
              ]
            },
            "github": {
              "type": "string"
            }
          },
          "required": [
            "roadmap",
            "github"
          ],
          "description": "The roadmap file in the repository (null without a roadmap), and the repository on GitHub (\"owner/name\")."
        },
        "items": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/BoardItem"
          }
        },
        "pullRequests": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/BoardPullRequest"
          }
        },
        "issues": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/BoardIssue"
          }
        },
        "github": {
          "type": "object",
          "properties": {
            "available": {
              "type": "boolean"
            },
            "reason": {
              "type": "string"
            },
            "totals": {
              "$ref": "#/$defs/OpenWorkTotals"
            }
          },
          "required": [
            "available"
          ],
          "description": "The GitHub part. When GitHub was not available, the board shows the reason."
        },
        "kpi": {
          "$ref": "#/$defs/KpiFile",
          "description": "The content of `kpi.json`, when the site has that file."
        },
        "changelog": {
          "$ref": "#/$defs/ChangelogReading",
          "description": "The reading of the changelogs, when the repository has a changelog."
        }
      },
      "required": [
        "generatedAt",
        "commit",
        "source",
        "items",
        "pullRequests",
        "issues",
        "github"
      ]
    },
    "StatusBoardInput": {
      "type": "object",
      "properties": {
        "items": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/BoardItem"
          }
        },
        "github": {
          "$ref": "#/$defs/GitHubOpenWork",
          "description": "The result of `githubOpenWork`."
        },
        "roadmap": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "The roadmap file in the repository, or null without a roadmap."
        },
        "repository": {
          "type": "string",
          "description": "\"owner/name\" of the repository."
        },
        "commit": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ]
        },
        "generatedAt": {
          "type": "string"
        }
      },
      "required": [
        "items",
        "github",
        "roadmap",
        "repository"
      ]
    },
    "StatusClass": {
      "enum": [
        "blocked",
        "done",
        "later",
        "open",
        "progress",
        "waiting"
      ]
    },
    "TagDate": {
      "type": "object",
      "properties": {
        "tag": {
          "type": "string"
        },
        "date": {
          "type": "string"
        }
      },
      "required": [
        "tag",
        "date"
      ]
    },
    "TagVersion": {
      "type": "object",
      "properties": {
        "version": {
          "type": "string"
        },
        "package": {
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
        "version",
        "package"
      ]
    },
    "TextLayout": {
      "type": "object",
      "properties": {
        "under": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The texts that start past the left edge of the screen, each with its element and its left side, at most 5."
        },
        "overlap": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The pairs of texts that overlap, each with the two elements and the place, at most 5."
        }
      },
      "required": [
        "under",
        "overlap"
      ]
    },
    "TimelineBand": {
      "type": "object",
      "properties": {
        "start": {
          "type": "number"
        },
        "end": {
          "type": "number",
          "description": "The end of the band: the start of the next day."
        },
        "x0": {
          "type": "number"
        },
        "x1": {
          "type": "number"
        },
        "label": {
          "type": "string"
        },
        "count": {
          "type": "number"
        },
        "empty": {
          "type": "boolean"
        }
      },
      "required": [
        "start",
        "end",
        "x0",
        "x1",
        "label",
        "count",
        "empty"
      ]
    },
    "TimelineLayout_T": {
      "type": "object",
      "properties": {
        "width": {
          "type": "number"
        },
        "height": {
          "type": "number"
        },
        "plotTop": {
          "type": "number"
        },
        "plotBottom": {
          "type": "number",
          "description": "The y of the axis line."
        },
        "laneHeight": {
          "type": "number"
        },
        "lanes": {
          "type": "number"
        },
        "bands": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/TimelineBand"
          }
        },
        "marks": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/TimelineMark_T"
          },
          "description": "The marks from the oldest to the newest."
        }
      },
      "required": [
        "width",
        "height",
        "plotTop",
        "plotBottom",
        "laneHeight",
        "lanes",
        "bands",
        "marks"
      ]
    },
    "TimelineMark_T": {
      "type": "object",
      "properties": {
        "release": {
          "$ref": "#/$defs/ReleasePoint"
        },
        "time": {
          "type": "number"
        },
        "x": {
          "type": "number"
        },
        "lane": {
          "type": "number",
          "description": "The lane of the mark: 0 is the lane next to the axis."
        },
        "half": {
          "type": "number",
          "description": "The half width of the label and of the target of the pointer."
        }
      },
      "required": [
        "release",
        "time",
        "x",
        "lane",
        "half"
      ]
    },
    "TimelineOptions": {
      "type": "object",
      "properties": {
        "width": {
          "type": "number",
          "description": "The width of the SVG, in pixels."
        },
        "padX": {
          "type": "number",
          "description": "The space at each side, for the labels of the first and the last mark."
        },
        "laneHeight": {
          "type": "number"
        },
        "charWidth": {
          "type": "number",
          "description": "The width of one character of a label (12 px monospace)."
        },
        "gap": {
          "type": "number",
          "description": "The minimum space between two labels in one lane."
        },
        "emptyWeight": {
          "type": "number",
          "description": "The width of a run of days without a release, as a part of the width of a day with releases."
        }
      },
      "required": [
        "width"
      ]
    },
    "TitleFit": {
      "type": "object",
      "properties": {
        "size": {
          "type": "number",
          "description": "The first font size of the title, in pixels. Give the size of the CSS rule of the title."
        },
        "minimum": {
          "type": "number",
          "description": "The smallest font size, in pixels."
        },
        "lines": {
          "type": "number",
          "description": "The most lines of the title. The default is 3."
        },
        "lineHeight": {
          "type": "number",
          "description": "The line height of the title, as a factor of the font size."
        },
        "descriptionLines": {
          "type": "number",
          "description": "The lines of the description when the title has one line. Without it, the description keeps its CSS clamp."
        }
      },
      "required": [
        "size",
        "minimum",
        "lineHeight"
      ]
    },
    "WorkflowRunEnd": {
      "type": "object",
      "properties": {
        "status": {
          "type": "string"
        },
        "conclusion": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ]
        },
        "updated_at": {
          "type": "string"
        }
      },
      "required": [
        "status",
        "conclusion",
        "updated_at"
      ]
    },
    "WorkspaceVersion": {
      "type": "object",
      "properties": {
        "version": {
          "type": "string",
          "description": "The version in the `package.json` of the package."
        },
        "since": {
          "type": "string",
          "description": "The ISO time of the commit that set the version. It is absent when the clone does not have that commit."
        }
      },
      "required": [
        "version"
      ]
    }
  },
  "procedures": [
    {
      "name": "breadcrumbs",
      "path": [
        "sitePages",
        "breadcrumbs"
      ],
      "description": "This function gives the breadcrumb trail of a route. The home page has a trail of one step.",
      "params": [
        "route",
        "routes",
        "site",
        "form"
      ],
      "input": {
        "type": "object",
        "properties": {
          "route": {
            "$ref": "#/$defs/StaticRoute"
          },
          "routes": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/StaticRoute"
            }
          },
          "site": {
            "type": "object",
            "properties": {
              "name": {
                "type": "string",
                "description": "The name of the site."
              }
            },
            "required": [
              "name"
            ]
          },
          "form": {
            "enum": [
              "parents",
              "section"
            ]
          }
        },
        "required": [
          "route",
          "routes",
          "site"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Crumb"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "build",
      "path": [
        "sitePages",
        "build"
      ],
      "description": "This function reads the sources and writes `data/releases.json`, `data/status.json`, `releases/index.html` and `status/index.html` into the output folder. When the output folder has a `kpi.json`, the status data and the status page show it.",
      "params": [
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "options": {
            "type": "object",
            "properties": {
              "repoDir": {
                "type": "string",
                "description": "The folder of the repository. Relative paths start here."
              },
              "repository": {
                "type": "string",
                "description": "\"owner/name\" of the repository on GitHub."
              },
              "out": {
                "type": "string",
                "description": "The built output folder of the site."
              },
              "base": {
                "type": "string",
                "description": "The path of the site home, for example `/client/`."
              },
              "roadmap": {
                "type": "string",
                "description": "The roadmap file, from `repoDir`. Without it, the status page has only the GitHub part."
              },
              "packages": {
                "type": "array",
                "items": {
                  "type": "string"
                },
                "description": "The npm names or scopes for the npm dates."
              },
              "changesets": {
                "type": "string",
                "description": "The glob pattern of the changelog files."
              },
              "group": {
                "type": "string",
                "description": "The npm name of the package whose changelog gives the versions."
              },
              "token": {
                "type": "string"
              },
              "commit": {
                "anyOf": [
                  {
                    "type": "null"
                  },
                  {
                    "type": "string"
                  }
                ],
                "description": "The commit of the build."
              },
              "css": {
                "type": "string",
                "description": "A CSS file whose content each page gets after the default CSS."
              },
              "siteName": {
                "type": "string",
                "description": "The name of the site in the header of the pages."
              },
              "dataOnly": {
                "type": "boolean",
                "description": "True to write only the JSON data, without the pages."
              },
              "now": {
                "type": "string",
                "description": "The ISO time of the build. The default is the time of the call."
              }
            },
            "required": [
              "repoDir",
              "repository",
              "out",
              "base"
            ],
            "additionalProperties": false,
            "description": "The procedure does not take options.fetch, options.warn: they are not JSON."
          }
        },
        "required": [
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/BuildResult"
      },
      "async": true,
      "omitted": [
        "options.fetch",
        "options.warn"
      ],
      "effects": {
        "reads": [
          "fs",
          "process",
          "network",
          "clock"
        ],
        "writes": [
          "fs"
        ],
        "idempotent": true
      },
      "fsRoot": {
        "refuse": "its folders are fields of the input options, so the root cannot examine them"
      }
    },
    {
      "name": "buildStatusBoard",
      "path": [
        "sitePages",
        "buildStatusBoard"
      ],
      "description": "This function puts the roadmap items and the GitHub part into the shape of `status.json`.",
      "params": [
        "input"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/StatusBoardInput"
          }
        },
        "required": [
          "input"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/StatusBoardData"
      },
      "effects": {
        "reads": [
          "clock"
        ],
        "writes": []
      }
    },
    {
      "name": "captureScript",
      "path": [
        "sitePages",
        "captureScript"
      ],
      "description": "This function gives the script that captures a page. The script copies the root element and removes the scripts. It changes the theme colors in style attributes and style elements to `var(<token>)`, so the HTML follows the dark theme too. The links that the app added to the head get paths with no origin.",
      "params": [
        "tokens",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "tokens": {
            "type": "array",
            "items": {
              "type": "array",
              "prefixItems": [
                {
                  "type": "string"
                },
                {
                  "type": "string"
                }
              ],
              "minItems": 2,
              "maxItems": 2
            }
          },
          "options": {
            "$ref": "#/$defs/CaptureOptions"
          }
        },
        "required": [
          "tokens"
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
      "name": "changelogFaults",
      "path": [
        "sitePages",
        "changelogFaults"
      ],
      "description": "This function gives the faults of the version sections of a changelog, in the order of the file. A section can have two faults: one for its statement and one for its break mark.",
      "params": [
        "markdown",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "markdown": {
            "type": "string"
          },
          "options": {
            "$ref": "#/$defs/ChangelogFaultOptions"
          }
        },
        "required": [
          "markdown"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/ChangelogFault"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "changelogGateProblem",
      "path": [
        "sitePages",
        "changelogGateProblem"
      ],
      "description": "This function gives the problem of a changelog reading for the build, or null. A reading with a `from` version and a fault fails the build. A reading with no `from` version only reports.",
      "params": [
        "reading",
        "limit"
      ],
      "input": {
        "type": "object",
        "properties": {
          "reading": {
            "$ref": "#/$defs/ChangelogReading"
          },
          "limit": {
            "type": "number"
          }
        },
        "required": [
          "reading"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "null"
          },
          {
            "type": "string"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "changelogReading",
      "path": [
        "sitePages",
        "changelogReading"
      ],
      "description": "This function reads the changelog files of a repository against the rules of a version section. With a `from` version, it examines the sections of that version and newer. With null, it examines all the sections.",
      "params": [
        "changelogs",
        "from"
      ],
      "input": {
        "type": "object",
        "properties": {
          "changelogs": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "file": {
                  "type": "string"
                },
                "markdown": {
                  "type": "string"
                }
              },
              "required": [
                "file",
                "markdown"
              ]
            }
          },
          "from": {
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
          "changelogs",
          "from"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ChangelogReading"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "changelogVersions",
      "path": [
        "sitePages",
        "changelogVersions"
      ],
      "description": "This function gives the versions of the headings of a changelog, in the order of the file. Another heading is not a version.",
      "params": [
        "markdown"
      ],
      "input": {
        "type": "object",
        "properties": {
          "markdown": {
            "type": "string"
          }
        },
        "required": [
          "markdown"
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
    },
    {
      "name": "checkFreshness",
      "path": [
        "sitePages",
        "checkFreshness"
      ],
      "description": "This function applies the rules of the gate to the stamps.",
      "params": [
        "stamps",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "stamps": {
            "$ref": "#/$defs/DataStamps"
          },
          "options": {
            "$ref": "#/$defs/FreshnessOptions"
          }
        },
        "required": [
          "stamps",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/FreshnessCheck"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "checkStateOf",
      "path": [
        "sitePages",
        "checkStateOf"
      ],
      "description": "This function gives the combined check state of a commit: success, failure, pending or none.",
      "params": [
        "rollup"
      ],
      "input": {
        "type": "object",
        "properties": {
          "rollup": {
            "anyOf": [
              {
                "type": "null"
              },
              {
                "type": "object",
                "properties": {
                  "state": {
                    "anyOf": [
                      {
                        "type": "null"
                      },
                      {
                        "type": "string"
                      }
                    ]
                  }
                }
              }
            ]
          }
        },
        "required": [
          "rollup"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/CheckState"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "classCounts",
      "path": [
        "sitePages",
        "classCounts"
      ],
      "description": "This function counts the items of each class.",
      "params": [
        "items"
      ],
      "input": {
        "type": "object",
        "properties": {
          "items": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/BoardItem"
            }
          }
        },
        "required": [
          "items"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "properties": {
          "waiting": {
            "type": "number"
          },
          "blocked": {
            "type": "number"
          },
          "progress": {
            "type": "number"
          },
          "open": {
            "type": "number"
          },
          "later": {
            "type": "number"
          },
          "done": {
            "type": "number"
          }
        },
        "required": [
          "waiting",
          "blocked",
          "progress",
          "open",
          "later",
          "done"
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "colorRules",
      "path": [
        "sitePages",
        "colorRules"
      ],
      "description": "This function gives the CSS rules that give the SVG attributes of a snapshot the colors of the current theme. An SVG attribute cannot hold `var()`, so a rule with the specificity zero of `:where()` sets the CSS property. The style element comes before the style sheets of the site, so each other rule wins, as it wins over the attribute.",
      "params": [
        "attributes",
        "tokens"
      ],
      "input": {
        "type": "object",
        "properties": {
          "attributes": {
            "type": "array",
            "items": {
              "type": "array",
              "prefixItems": [
                {
                  "type": "string"
                },
                {
                  "type": "string"
                }
              ],
              "minItems": 2,
              "maxItems": 2
            }
          },
          "tokens": {
            "type": "array",
            "items": {
              "type": "array",
              "prefixItems": [
                {
                  "type": "string"
                },
                {
                  "type": "string"
                }
              ],
              "minItems": 2,
              "maxItems": 2
            }
          }
        },
        "required": [
          "attributes",
          "tokens"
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
    },
    {
      "name": "colorTokens",
      "path": [
        "sitePages",
        "colorTokens"
      ],
      "description": "This function gives the color tokens of the light theme from the CSS of the tokens, as pairs of a color and a token. It reads the first `:root` rule. A color that two tokens have is not in the list, because the color cannot tell the token.",
      "params": [
        "tokensCss"
      ],
      "input": {
        "type": "object",
        "properties": {
          "tokensCss": {
            "type": "string"
          }
        },
        "required": [
          "tokensCss"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "array",
          "prefixItems": [
            {
              "type": "string"
            },
            {
              "type": "string"
            }
          ],
          "minItems": 2,
          "maxItems": 2
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "compareVersions",
      "path": [
        "sitePages",
        "compareVersions"
      ],
      "description": "This function compares two versions by the SemVer precedence. It gives a negative number when `a` is older, a positive number when `a` is newer, and 0 for the same version. A text that is not a version comes before each version.",
      "params": [
        "a",
        "b"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "type": "string"
          },
          "b": {
            "type": "string"
          }
        },
        "required": [
          "a",
          "b"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "number"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "cronLines",
      "path": [
        "sitePages",
        "cronLines"
      ],
      "description": "This function gives each line `cron:` of a workflow. It is the one reader of these lines: the freshness gate and the rule `runner-budget` of conventions use it. It skips a comment line. It reads a quoted key, a list item, a quoted value and a comment at the end of the line.",
      "params": [
        "workflow"
      ],
      "input": {
        "type": "object",
        "properties": {
          "workflow": {
            "type": "string"
          }
        },
        "required": [
          "workflow"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/CronLine"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "dayRange",
      "path": [
        "sitePages",
        "dayRange"
      ],
      "description": "This function gives \"Oct 13–15\", or \"Sep 30–Oct 2\" over the end of a month.",
      "params": [
        "start",
        "end"
      ],
      "input": {
        "type": "object",
        "properties": {
          "start": {
            "type": "number"
          },
          "end": {
            "type": "number"
          }
        },
        "required": [
          "start",
          "end"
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
      "name": "defaultImageAlt",
      "path": [
        "sitePages",
        "defaultImageAlt"
      ],
      "description": "This function gives the default text alternative of the Open Graph image of a route.",
      "params": [
        "route",
        "site"
      ],
      "input": {
        "type": "object",
        "properties": {
          "route": {
            "$ref": "#/$defs/StaticRoute"
          },
          "site": {
            "$ref": "#/$defs/SiteFacts"
          }
        },
        "required": [
          "route",
          "site"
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
      "name": "escapeHtml",
      "path": [
        "sitePages",
        "escapeHtml"
      ],
      "description": "This function escapes a text for HTML content and for an attribute value in double quotes.",
      "params": [
        "text"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string"
          }
        },
        "required": [
          "text"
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
      "name": "failingCases",
      "path": [
        "sitePages",
        "failingCases"
      ],
      "description": "This function gives one failing case for each page, from the stamps of the site itself. The case is the first time at which the gate fails on the page. That time is one day after the limit of a run or of the run in flight. When the data is old at the start of the limit, the time is that start. The age always counts from the date of the data. For a version break of an engine of the same repository, the time is the end of its grace.",
      "params": [
        "stamps",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "stamps": {
            "$ref": "#/$defs/DataStamps"
          },
          "options": {
            "$ref": "#/$defs/FreshnessOptions"
          }
        },
        "required": [
          "stamps",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/FailingCase"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "fileUrl",
      "path": [
        "sitePages",
        "fileUrl"
      ],
      "description": "This function gives the absolute URL of a file of the site, for example `sitemap.xml` or `og/index.png`.",
      "params": [
        "siteUrl",
        "file"
      ],
      "input": {
        "type": "object",
        "properties": {
          "siteUrl": {
            "type": "string"
          },
          "file": {
            "type": "string"
          }
        },
        "required": [
          "siteUrl",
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
      "name": "firstSentence",
      "path": [
        "sitePages",
        "firstSentence"
      ],
      "description": "This function gives the first sentence of a text. A full stop, a question mark or an exclamation mark ends the sentence when a space and no lowercase letter follow it.",
      "params": [
        "text"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string"
          }
        },
        "required": [
          "text"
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
      "name": "fitTitleFunction",
      "path": [
        "sitePages",
        "fitTitleFunction"
      ],
      "description": "This function gives the source of a JavaScript function that fits a title. The function takes the title element and the description element or null. It sets the font size of the title to `size`, then makes it 2 pixels smaller until the title fits in its lines. The source uses nothing from outside its body.",
      "params": [
        "fit"
      ],
      "input": {
        "type": "object",
        "properties": {
          "fit": {
            "$ref": "#/$defs/TitleFit"
          }
        },
        "required": [
          "fit"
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
      "name": "fitTitleScript",
      "path": [
        "sitePages",
        "fitTitleScript"
      ],
      "description": "This function gives the script element of an image page that has one card. After the fonts load, the script fits the element `.title` and sets `data-ready` on the body. The image render waits for `data-ready` before its screenshot.",
      "params": [
        "fit"
      ],
      "input": {
        "type": "object",
        "properties": {
          "fit": {
            "$ref": "#/$defs/TitleFit"
          }
        },
        "required": [
          "fit"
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
      "name": "fontFaces",
      "path": [
        "sitePages",
        "fontFaces"
      ],
      "description": "This function gives one `@font-face` rule for each source of a variable font family, with the weights 200 to 800.",
      "params": [
        "family",
        "sources"
      ],
      "input": {
        "type": "object",
        "properties": {
          "family": {
            "type": "string"
          },
          "sources": {
            "type": "array",
            "items": {
              "type": "string"
            }
          }
        },
        "required": [
          "family",
          "sources"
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
      "name": "gitTagDates",
      "path": [
        "sitePages",
        "gitTagDates"
      ],
      "description": "This function gives each tag of the repository with its date. An annotated tag has its own date.",
      "params": [
        "repoDir"
      ],
      "input": {
        "type": "object",
        "properties": {
          "repoDir": {
            "type": "string"
          }
        },
        "required": [
          "repoDir"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/TagDate"
        }
      },
      "effects": {
        "reads": [
          "fs",
          "process"
        ],
        "writes": [],
        "idempotent": true
      },
      "fsRoot": {
        "paths": [
          "repoDir"
        ]
      }
    },
    {
      "name": "globFiles",
      "path": [
        "sitePages",
        "globFiles"
      ],
      "description": "This function gives the files under `root` that match a pattern, as paths with `/` that start at `root`, sorted. It does not go into `node_modules` or `.git`.",
      "params": [
        "root",
        "pattern"
      ],
      "input": {
        "type": "object",
        "properties": {
          "root": {
            "type": "string"
          },
          "pattern": {
            "type": "string"
          }
        },
        "required": [
          "root",
          "pattern"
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
        "reads": [
          "fs"
        ],
        "writes": [],
        "idempotent": true
      },
      "fsRoot": {
        "refuse": "its globs can name a folder outside the root"
      }
    },
    {
      "name": "greenRunOf",
      "path": [
        "sitePages",
        "greenRunOf"
      ],
      "description": "This function counts the runs that passed in a row, from the newest run. A run that has not ended does not count and does not break the row. Each other conclusion breaks the row, a cancelled run too. It gives null when no run ended.",
      "params": [
        "runs"
      ],
      "input": {
        "type": "object",
        "properties": {
          "runs": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/WorkflowRunEnd"
            },
            "description": "The runs, the newest first."
          }
        },
        "required": [
          "runs"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "null"
          },
          {
            "type": "object",
            "properties": {
              "value": {
                "type": "number"
              },
              "at": {
                "type": "string"
              }
            },
            "required": [
              "value",
              "at"
            ]
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "hasIconLink",
      "path": [
        "sitePages",
        "hasIconLink"
      ],
      "description": "This function tells if an HTML page has an icon link: a `link` element with the word `icon` in its `rel`. `rel=\"icon\"` and `rel=\"shortcut icon\"` count. `rel=\"apple-touch-icon\"` does not count, because a browser that reads only that link still asks for `/favicon.ico`.",
      "params": [
        "html"
      ],
      "input": {
        "type": "object",
        "properties": {
          "html": {
            "type": "string"
          }
        },
        "required": [
          "html"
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
    },
    {
      "name": "headCommit",
      "path": [
        "sitePages",
        "headCommit"
      ],
      "description": "This function gives the full SHA of `HEAD`, or null.",
      "params": [
        "repoDir"
      ],
      "input": {
        "type": "object",
        "properties": {
          "repoDir": {
            "type": "string"
          }
        },
        "required": [
          "repoDir"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "null"
          },
          {
            "type": "string"
          }
        ]
      },
      "effects": {
        "reads": [
          "fs",
          "process"
        ],
        "writes": [],
        "idempotent": true
      },
      "fsRoot": {
        "paths": [
          "repoDir"
        ]
      }
    },
    {
      "name": "headTags",
      "path": [
        "sitePages",
        "headTags"
      ],
      "description": "This function gives the head tags of a route, one tag on each line, with no indentation. The tags are the canonical URL, Open Graph, the Twitter card, the sitemap link and the JSON-LD data. A route with `noindex` also gets a `robots` tag. The template already holds the title and the description (refer to `routeHtml`).",
      "params": [
        "route",
        "routes",
        "site",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "route": {
            "$ref": "#/$defs/StaticRoute"
          },
          "routes": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/StaticRoute"
            }
          },
          "site": {
            "$ref": "#/$defs/SiteFacts"
          },
          "options": {
            "$ref": "#/$defs/HeadOptions"
          }
        },
        "required": [
          "route",
          "routes",
          "site"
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
      "name": "headingAnchor",
      "path": [
        "sitePages",
        "headingAnchor"
      ],
      "description": "This function gives the anchor of a heading on GitHub: lowercase, no punctuation, and a hyphen for each space. The anchor of \"0.13.2\" is \"0132\".",
      "params": [
        "heading"
      ],
      "input": {
        "type": "object",
        "properties": {
          "heading": {
            "type": "string"
          }
        },
        "required": [
          "heading"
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
      "name": "headingDate",
      "path": [
        "sitePages",
        "headingDate"
      ],
      "description": "This function gives the date of the oldest commit that added a version heading to a changelog, or null. The path of the changelog starts at `repoDir`.",
      "params": [
        "repoDir",
        "version",
        "file"
      ],
      "input": {
        "type": "object",
        "properties": {
          "repoDir": {
            "type": "string"
          },
          "version": {
            "type": "string"
          },
          "file": {
            "type": "string"
          }
        },
        "required": [
          "repoDir",
          "version",
          "file"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "null"
          },
          {
            "type": "string"
          }
        ]
      },
      "effects": {
        "reads": [
          "fs",
          "process"
        ],
        "writes": [],
        "idempotent": true
      },
      "fsRoot": {
        "cwd": "repoDir",
        "names": [
          "file"
        ]
      }
    },
    {
      "name": "homeRoute",
      "path": [
        "sitePages",
        "homeRoute"
      ],
      "description": "This function gives the route of the home page. The title and the description come from `index.html`, because the home page uses them too. The function decodes each character reference of the two texts.",
      "params": [
        "template",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "template": {
            "type": "string"
          },
          "options": {
            "$ref": "#/$defs/HomeRouteOptions"
          }
        },
        "required": [
          "template"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/StaticRoute"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "iconLink",
      "path": [
        "sitePages",
        "iconLink"
      ],
      "description": "This function gives the `link` element of an icon, for the `head` of a page. The default is the icon of `SITE_ICON_HREF`.",
      "params": [
        "href"
      ],
      "input": {
        "type": "object",
        "properties": {
          "href": {
            "type": "string"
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
      "name": "inlineMarkdown",
      "path": [
        "sitePages",
        "inlineMarkdown"
      ],
      "description": "This function renders inline Markdown as HTML: code spans, links, strong text and emphasis. It escapes all other text, so the result is safe.",
      "params": [
        "markdown"
      ],
      "input": {
        "type": "object",
        "properties": {
          "markdown": {
            "type": "string"
          }
        },
        "required": [
          "markdown"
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
      "name": "isShallow",
      "path": [
        "sitePages",
        "isShallow"
      ],
      "description": "This function tells if the clone is shallow. A shallow clone has not all the tags and commits.",
      "params": [
        "repoDir"
      ],
      "input": {
        "type": "object",
        "properties": {
          "repoDir": {
            "type": "string"
          }
        },
        "required": [
          "repoDir"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "boolean"
      },
      "effects": {
        "reads": [
          "fs",
          "process"
        ],
        "writes": [],
        "idempotent": true
      },
      "fsRoot": {
        "paths": [
          "repoDir"
        ]
      }
    },
    {
      "name": "jsonForScript",
      "path": [
        "sitePages",
        "jsonForScript"
      ],
      "description": "This function gives the JSON of a value for a script element. Each `<`, `>` and `&`, and each line separator U+2028 and U+2029, becomes an escape. Thus the text cannot close the element.",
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
        "type": "string"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "kindOf",
      "path": [
        "sitePages",
        "kindOf"
      ],
      "description": "This function gives the kind of a version. The oldest version of the list is \"first\". The caller tells if the version is the oldest.",
      "params": [
        "version",
        "oldest"
      ],
      "input": {
        "type": "object",
        "properties": {
          "version": {
            "type": "string"
          },
          "oldest": {
            "type": "boolean"
          }
        },
        "required": [
          "version",
          "oldest"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ReleaseKind"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "kpiFile",
      "path": [
        "sitePages",
        "kpiFile"
      ],
      "description": "This function gives the checked content of `kpi.json`. The file has only its known fields, in a fixed order.",
      "params": [
        "input",
        "now"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/KpiInput"
          },
          "now": {
            "type": "number"
          }
        },
        "required": [
          "input"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/KpiFile"
      },
      "effects": {
        "reads": [
          "clock"
        ],
        "writes": []
      }
    },
    {
      "name": "kpiProblems",
      "path": [
        "sitePages",
        "kpiProblems"
      ],
      "description": "This function gives the faults of a parsed `kpi.json`, or an empty list.",
      "params": [
        "value",
        "now"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {
            "description": "The parsed file."
          },
          "now": {
            "type": "number",
            "description": "The time of the check, in milliseconds. A time of the data after this time is a fault."
          }
        },
        "required": [
          "value"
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
        "reads": [
          "clock"
        ],
        "writes": []
      }
    },
    {
      "name": "kpiText",
      "path": [
        "sitePages",
        "kpiText"
      ],
      "description": "This function gives the text of `kpi.json`.",
      "params": [
        "file"
      ],
      "input": {
        "type": "object",
        "properties": {
          "file": {
            "$ref": "#/$defs/KpiFile"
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
      "name": "laneCenter",
      "path": [
        "sitePages",
        "laneCenter"
      ],
      "description": "This function gives the y of the center line of a lane.",
      "params": [
        "layout",
        "lane"
      ],
      "input": {
        "type": "object",
        "properties": {
          "layout": {
            "type": "object",
            "properties": {
              "plotBottom": {
                "type": "number"
              },
              "laneHeight": {
                "type": "number"
              }
            },
            "required": [
              "plotBottom",
              "laneHeight"
            ]
          },
          "lane": {
            "type": "number"
          }
        },
        "required": [
          "layout",
          "lane"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "number"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "latestAt",
      "path": [
        "sitePages",
        "latestAt"
      ],
      "description": "This function gives the newest stable version of a package on npm at a time, or undefined when npm has none.",
      "params": [
        "times",
        "name",
        "date"
      ],
      "input": {
        "type": "object",
        "properties": {
          "times": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/NpmVersionTime"
            }
          },
          "name": {
            "type": "string"
          },
          "date": {
            "type": "string"
          }
        },
        "required": [
          "times",
          "name",
          "date"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "string"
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
      "name": "linksOf",
      "path": [
        "sitePages",
        "linksOf"
      ],
      "description": "This function gives the links of a cell: each Markdown link, then each bare reference in the rest of the text. A reference is a pull request (\"PR #12\", \"#12\") or a commit hash in a code span.",
      "params": [
        "cell",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "cell": {
            "anyOf": [
              {
                "type": "null"
              },
              {
                "type": "string"
              }
            ]
          },
          "options": {
            "$ref": "#/$defs/LinkOptions"
          }
        },
        "required": [
          "cell"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Link"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "longDate",
      "path": [
        "sitePages",
        "longDate"
      ],
      "description": "This function gives \"Oct 18, 2026, 19:34 UTC\", or \"an unknown time\" for a date that is not valid.",
      "params": [
        "date"
      ],
      "input": {
        "type": "object",
        "properties": {
          "date": {
            "anyOf": [
              {
                "type": "string"
              },
              {
                "type": "number"
              }
            ]
          }
        },
        "required": [
          "date"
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
      "name": "markdownTables",
      "path": [
        "sitePages",
        "markdownTables"
      ],
      "description": "This function gives the tables of a Markdown file. Each table has its header names in lowercase plain text, the nearest heading above it, the line of its header and its rows. Fenced code is not read.",
      "params": [
        "markdown"
      ],
      "input": {
        "type": "object",
        "properties": {
          "markdown": {
            "type": "string"
          }
        },
        "required": [
          "markdown"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/MarkdownTable"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "mergeReleases",
      "path": [
        "sitePages",
        "mergeReleases"
      ],
      "description": "This function merges the release sources into one entry for each version, the newest first.",
      "params": [
        "sources"
      ],
      "input": {
        "type": "object",
        "properties": {
          "sources": {
            "type": "object",
            "properties": {
              "changelogs": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/ChangelogSource"
                }
              },
              "githubReleases": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/GitHubRelease"
                }
              },
              "tags": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/TagDate"
                }
              },
              "npm": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/NpmVersionTime"
                }
              },
              "group": {
                "type": "string",
                "description": "The npm name of the package whose changelog gives the versions, for a monorepo with one version for all its packages. Without it, each version of each source is a version."
              },
              "repository": {
                "type": "string",
                "description": "\"owner/name\" of the repository, for the links."
              },
              "ref": {
                "type": "string",
                "description": "The branch or the commit of the changelog links. The default is \"HEAD\"."
              },
              "headingDate": {
                "type": "object",
                "description": "This function gives the date of a version without another date: the commit that added its heading. One call of a pure procedure, as data, for the function (version: string, file: string) => string | null. It reads each parameter as {\"$ref\": \"<name>\"}: version, file.",
                "required": [
                  "$proc"
                ],
                "properties": {
                  "$proc": {
                    "type": "array",
                    "items": {
                      "type": "string"
                    },
                    "minItems": 1
                  },
                  "input": {},
                  "$when": {
                    "const": "$never"
                  }
                },
                "x-procedures-program": {
                  "params": [
                    "version",
                    "file"
                  ],
                  "inputs": [
                    {
                      "type": "string"
                    },
                    {
                      "type": "string"
                    }
                  ],
                  "output": {
                    "anyOf": [
                      {
                        "type": "null"
                      },
                      {
                        "type": "string"
                      }
                    ]
                  }
                }
              },
              "now": {
                "type": "string",
                "description": "The time of the build, for a version without a date. The default is the time of the call."
              }
            },
            "additionalProperties": false,
            "description": "The procedure does not take sources.warn: it is not JSON."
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
          "$ref": "#/$defs/Release"
        }
      },
      "omitted": [
        "sources.warn"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "minorsBehind",
      "path": [
        "sitePages",
        "minorsBehind"
      ],
      "description": "This function gives the count of minor versions from `used` to `latest`. A newer major version counts as no limit.",
      "params": [
        "used",
        "latest"
      ],
      "input": {
        "type": "object",
        "properties": {
          "used": {
            "type": "string"
          },
          "latest": {
            "type": "string"
          }
        },
        "required": [
          "used",
          "latest"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "number"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "normalizeBase",
      "path": [
        "sitePages",
        "normalizeBase"
      ],
      "description": "This function normalizes a base value, for example `repository` or `/repository`. The result has a slash at the start and at the end, as Vite needs. An empty value gives `/`. A full URL, for example the address of a CDN, only gets a slash at the end. A relative base of Vite, `.` or `./`, also only gets a slash at the end.",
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
      "name": "notFoundHtml",
      "path": [
        "sitePages",
        "notFoundHtml"
      ],
      "description": "This function gives the HTML of `404.html`: the app with the title `title`, a `noindex` rule and no description. The `noindex` rule tells search engines not to keep the address. The rule has the indentation of the title.",
      "params": [
        "template",
        "title"
      ],
      "input": {
        "type": "object",
        "properties": {
          "template": {
            "type": "string"
          },
          "title": {
            "type": "string"
          }
        },
        "required": [
          "template",
          "title"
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
      "name": "ogFontFaces",
      "path": [
        "sitePages",
        "ogFontFaces"
      ],
      "description": "This function gives the `@font-face` rules of the two fonts of an image page.",
      "params": [
        "fonts",
        "families"
      ],
      "input": {
        "type": "object",
        "properties": {
          "fonts": {
            "$ref": "#/$defs/OgFontFiles"
          },
          "families": {
            "$ref": "#/$defs/OgFamilies"
          }
        },
        "required": [
          "fonts"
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
      "name": "ogImageFile",
      "path": [
        "sitePages",
        "ogImageFile"
      ],
      "description": "This function gives the file of the Open Graph image of a route in the build output: `og/index.png` for the home page.",
      "params": [
        "route"
      ],
      "input": {
        "type": "object",
        "properties": {
          "route": {
            "type": "object",
            "properties": {
              "path": {
                "type": "string",
                "description": "The path after the base URL, with no slash at the two ends, for example `docs/concepts/marks`. The home page is `\"\"`."
              }
            },
            "required": [
              "path"
            ]
          }
        },
        "required": [
          "route"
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
      "name": "oldestFirst",
      "path": [
        "sitePages",
        "oldestFirst"
      ],
      "description": "This function sorts the versions from the oldest to the newest: the sequence of the marks and of the arrow keys.",
      "params": [
        "releases"
      ],
      "input": {
        "type": "object",
        "properties": {
          "releases": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/ReleasePoint"
            }
          }
        },
        "required": [
          "releases"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/ReleasePoint"
        }
      },
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "openGroups",
      "path": [
        "sitePages",
        "openGroups"
      ],
      "description": "This function gives the groups of the open items in the sequence of `OPEN_CLASSES`, without the empty groups.",
      "params": [
        "items"
      ],
      "input": {
        "type": "object",
        "properties": {
          "items": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/BoardItem"
            }
          }
        },
        "required": [
          "items"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/ItemGroup"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "originRepository",
      "path": [
        "sitePages",
        "originRepository"
      ],
      "description": "This function gives \"owner/name\" of the GitHub remote \"origin\", or null.",
      "params": [
        "repoDir"
      ],
      "input": {
        "type": "object",
        "properties": {
          "repoDir": {
            "type": "string"
          }
        },
        "required": [
          "repoDir"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "null"
          },
          {
            "type": "string"
          }
        ]
      },
      "effects": {
        "reads": [
          "fs",
          "process"
        ],
        "writes": [],
        "idempotent": true
      },
      "fsRoot": {
        "paths": [
          "repoDir"
        ]
      }
    },
    {
      "name": "pageHtml",
      "path": [
        "sitePages",
        "pageHtml"
      ],
      "description": "This function gives the HTML file of a route: the template with the title, the description and the head tags of the route. The head tags get the indentation of the title. The root element holds the prerendered HTML. With no snapshot, the root element stays empty.",
      "params": [
        "template",
        "parts",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "template": {
            "type": "string"
          },
          "parts": {
            "$ref": "#/$defs/StaticPageParts"
          },
          "options": {
            "$ref": "#/$defs/PageHtmlOptions"
          }
        },
        "required": [
          "template",
          "parts"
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
      "name": "pageShell",
      "path": [
        "sitePages",
        "pageShell"
      ],
      "description": "This function makes the complete HTML document of a page.",
      "params": [
        "parts",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "parts": {
            "$ref": "#/$defs/PageParts"
          },
          "options": {
            "$ref": "#/$defs/PageOptions"
          }
        },
        "required": [
          "parts",
          "options"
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
      "name": "parseChangelog",
      "path": [
        "sitePages",
        "parseChangelog"
      ],
      "description": "This function gives the entries of each version of a changelog, in the sequence of the file.",
      "params": [
        "markdown"
      ],
      "input": {
        "type": "object",
        "properties": {
          "markdown": {
            "type": "string"
          }
        },
        "required": [
          "markdown"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/ChangelogSection"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "parseDataStamps",
      "path": [
        "sitePages",
        "parseDataStamps"
      ],
      "description": "This function reads the content of a file of data stamps. It gives each fault of the content, so a page with no versions or no run date fails here.",
      "params": [
        "raw"
      ],
      "input": {
        "type": "object",
        "properties": {
          "raw": {}
        },
        "required": [
          "raw"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/DataStampsParse"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "parseRoadmap",
      "path": [
        "sitePages",
        "parseRoadmap"
      ],
      "description": "This function gives the items of a roadmap file, as the Status page reads them. It fails when the file has no item.",
      "params": [
        "markdown",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "markdown": {
            "type": "string"
          },
          "options": {
            "$ref": "#/$defs/LinkOptions"
          }
        },
        "required": [
          "markdown"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/BoardItem"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "parseVersion",
      "path": [
        "sitePages",
        "parseVersion"
      ],
      "description": "This function gives the parts of a version, or null when the text is not a SemVer version.",
      "params": [
        "version"
      ],
      "input": {
        "type": "object",
        "properties": {
          "version": {
            "type": "string"
          }
        },
        "required": [
          "version"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "null"
          },
          {
            "$ref": "#/$defs/ParsedVersion"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "plainText",
      "path": [
        "sitePages",
        "plainText"
      ],
      "description": "This function gives the plain text of inline Markdown: no code marks, no emphasis, the text of each link.",
      "params": [
        "markdown"
      ],
      "input": {
        "type": "object",
        "properties": {
          "markdown": {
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
          "markdown"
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
      "name": "preloadFiles",
      "path": [
        "sitePages",
        "preloadFiles"
      ],
      "description": "This function gives the files of a bundle that match one of the patterns, in the given order.",
      "params": [
        "files",
        "patterns",
        "order"
      ],
      "input": {
        "type": "object",
        "properties": {
          "files": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "order": {
            "enum": [
              "bundle",
              "patterns"
            ]
          }
        },
        "required": [
          "files"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "string"
        }
      },
      "omitted": [
        "patterns"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "prerenderMode",
      "path": [
        "sitePages",
        "prerenderMode"
      ],
      "description": "This function gives the prerender mode of a value of `SITE_PRERENDER`. The words `0`, `false`, `no` and `off` give `off`. The words `1`, `true`, `yes` and `on` give `on`. Each other value gives `fallback`.",
      "params": [
        "value",
        "fallback"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {
            "type": "string"
          },
          "fallback": {
            "enum": [
              "auto",
              "off",
              "on"
            ]
          }
        },
        "required": [
          "value"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/PrerenderMode"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "probeScript",
      "path": [
        "sitePages",
        "probeScript"
      ],
      "description": "This function gives the JavaScript of a probe in TypeScript. It removes the types, and the line `export {};` that makes the file a module for the typecheck. Each line stays at its position, so the line of an error is the line of the source. Syntax that is not only types (an `enum`, a `namespace`) causes an error.",
      "params": [
        "source"
      ],
      "input": {
        "type": "object",
        "properties": {
          "source": {
            "type": "string"
          }
        },
        "required": [
          "source"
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
      "name": "readChangelogFrom",
      "path": [
        "sitePages",
        "readChangelogFrom"
      ],
      "description": "This function gives the oldest version that the changelog gate of a repository examines: the field `sitePages.changelogFrom` of its root `package.json`. It gives null when the file or the field is not there.",
      "params": [
        "repoDir"
      ],
      "input": {
        "type": "object",
        "properties": {
          "repoDir": {
            "type": "string"
          }
        },
        "required": [
          "repoDir"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "null"
          },
          {
            "type": "string"
          }
        ]
      },
      "effects": {
        "reads": [
          "fs"
        ],
        "writes": [],
        "idempotent": true
      },
      "fsRoot": {
        "paths": [
          "repoDir"
        ]
      }
    },
    {
      "name": "readChangelogs",
      "path": [
        "sitePages",
        "readChangelogs"
      ],
      "description": "This function reads the changelog files of a repository. The npm name of each changelog comes from the `package.json` next to it, else from its folder.",
      "params": [
        "repoDir",
        "pattern"
      ],
      "input": {
        "type": "object",
        "properties": {
          "repoDir": {
            "type": "string"
          },
          "pattern": {
            "type": "string"
          }
        },
        "required": [
          "repoDir"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/ChangelogSource"
        }
      },
      "effects": {
        "reads": [
          "fs"
        ],
        "writes": [],
        "idempotent": true
      },
      "fsRoot": {
        "refuse": "its globs can name a folder outside the root"
      }
    },
    {
      "name": "readKpi",
      "path": [
        "sitePages",
        "readKpi"
      ],
      "description": "This function reads the text of a `kpi.json`.",
      "params": [
        "text",
        "now"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string"
          },
          "now": {
            "type": "number"
          }
        },
        "required": [
          "text"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/KpiFile"
      },
      "effects": {
        "reads": [
          "clock"
        ],
        "writes": []
      }
    },
    {
      "name": "readReleases",
      "path": [
        "sitePages",
        "readReleases"
      ],
      "description": "This function reads all the release sources of a repository and merges them. A failure of GitHub or npm does not stop it, but gives a warning.",
      "params": [
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "options": {
            "type": "object",
            "properties": {
              "repoDir": {
                "type": "string",
                "description": "The folder of the repository. The changelog patterns start here."
              },
              "repository": {
                "type": "string",
                "description": "\"owner/name\" of the repository on GitHub, for the GitHub releases and the links."
              },
              "token": {
                "type": "string"
              },
              "changesets": {
                "type": "string",
                "description": "The glob pattern of the changelog files. The default is `DEFAULT_CHANGELOGS`."
              },
              "packages": {
                "type": "array",
                "items": {
                  "type": "string"
                },
                "description": "The npm names or scopes for the npm dates."
              },
              "group": {
                "type": "string"
              },
              "ref": {
                "type": "string",
                "description": "The branch or the commit of the changelog links."
              },
              "now": {
                "type": "string"
              }
            },
            "required": [
              "repoDir"
            ],
            "additionalProperties": false,
            "description": "The procedure does not take options.fetch, options.warn: they are not JSON."
          }
        },
        "required": [
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Release"
        }
      },
      "async": true,
      "omitted": [
        "options.fetch",
        "options.warn"
      ],
      "effects": {
        "reads": [
          "fs",
          "process",
          "network",
          "clock"
        ],
        "writes": [],
        "idempotent": true
      },
      "fsRoot": {
        "refuse": "its folders are fields of the input options, so the root cannot examine them"
      }
    },
    {
      "name": "readStatusBoard",
      "path": [
        "sitePages",
        "readStatusBoard"
      ],
      "description": "This function reads the board of a repository on disk: the roadmap file, and the open work on GitHub.",
      "params": [
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "options": {
            "type": "object",
            "properties": {
              "repoDir": {
                "type": "string"
              },
              "roadmap": {
                "anyOf": [
                  {
                    "type": "null"
                  },
                  {
                    "type": "string"
                  }
                ],
                "description": "The path of the roadmap file from `repoDir`, with `/`. Without it, the board has only the GitHub part."
              },
              "owner": {
                "type": "string"
              },
              "repo": {
                "type": "string"
              },
              "token": {
                "type": "string"
              },
              "commit": {
                "anyOf": [
                  {
                    "type": "null"
                  },
                  {
                    "type": "string"
                  }
                ],
                "description": "The commit of the build. The relative links of the roadmap go to it."
              },
              "generatedAt": {
                "type": "string"
              }
            },
            "required": [
              "repoDir",
              "owner",
              "repo"
            ],
            "additionalProperties": false,
            "description": "The procedure does not take options.fetch: it is not JSON."
          }
        },
        "required": [
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/StatusBoardData"
      },
      "async": true,
      "omitted": [
        "options.fetch"
      ],
      "effects": {
        "reads": [
          "fs",
          "process",
          "network",
          "clock"
        ],
        "writes": [],
        "idempotent": true
      },
      "fsRoot": {
        "refuse": "its folders are fields of the input options, so the root cannot examine them"
      }
    },
    {
      "name": "releaseBodyEntries",
      "path": [
        "sitePages",
        "releaseBodyEntries"
      ],
      "description": "This function gives the changes of the text of a GitHub release: one change for each top-level list item. Fenced code is not read.",
      "params": [
        "body"
      ],
      "input": {
        "type": "object",
        "properties": {
          "body": {
            "type": "string"
          }
        },
        "required": [
          "body"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/ChangelogEntry"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "releaseLagOf",
      "path": [
        "sitePages",
        "releaseLagOf"
      ],
      "description": "This function gives the age in days of the oldest commit after a release, rounded to 2 decimals. It gives 0 when no commit follows the release.",
      "params": [
        "oldest",
        "now"
      ],
      "input": {
        "type": "object",
        "properties": {
          "oldest": {
            "type": "string",
            "description": "The commit date of the oldest commit after the release, or undefined for no commit."
          },
          "now": {
            "type": "string",
            "description": "The time of the read, as an ISO date."
          }
        },
        "required": [
          "oldest",
          "now"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "number"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "releaseReading",
      "path": [
        "sitePages",
        "releaseReading"
      ],
      "description": "This function reads a release list against its sources. An old list and a list with a missing middle version both give a gap. A version in flight gives no gap, because its release has not ended. After 1 day it gives a gap, so a failed release shows. The check covers one line of versions, so give the plain versions of one package. It does not read a page: a page that does not show its list has no gap here.",
      "params": [
        "listed",
        "sources",
        "now"
      ],
      "input": {
        "type": "object",
        "properties": {
          "listed": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "description": "The versions of the list."
          },
          "sources": {
            "$ref": "#/$defs/ReleaseListSources",
            "description": "The sources that name the versions."
          },
          "now": {
            "type": "number",
            "description": "The time of the check, in milliseconds."
          }
        },
        "required": [
          "listed",
          "sources"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ReleaseReading"
      },
      "effects": {
        "reads": [
          "clock"
        ],
        "writes": []
      }
    },
    {
      "name": "releaseSummary",
      "path": [
        "sitePages",
        "releaseSummary"
      ],
      "description": "This function counts the versions and the kinds. The first release counts as a version only.",
      "params": [
        "releases"
      ],
      "input": {
        "type": "object",
        "properties": {
          "releases": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/ReleasePoint"
            }
          }
        },
        "required": [
          "releases"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ReleaseSummary"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "releasesLead",
      "path": [
        "sitePages",
        "releasesLead"
      ],
      "description": "This function gives the lead line of the releases page, for example \"23 versions from Oct 12 to Oct 18, 2026. 7 MINOR releases and 15 PATCH releases came after the first release.\"",
      "params": [
        "releases"
      ],
      "input": {
        "type": "object",
        "properties": {
          "releases": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Release"
            }
          }
        },
        "required": [
          "releases"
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
      "name": "renderDataStamp",
      "path": [
        "sitePages",
        "renderDataStamp"
      ],
      "description": "This function gives the html line of the stamp of a page. A page shows this line with its data. The value `now` is the ISO time of the build.",
      "params": [
        "stamp",
        "now"
      ],
      "input": {
        "type": "object",
        "properties": {
          "stamp": {
            "$ref": "#/$defs/PageStamp"
          },
          "now": {
            "type": "string"
          }
        },
        "required": [
          "stamp"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "string"
      },
      "effects": {
        "reads": [
          "clock"
        ],
        "writes": []
      }
    },
    {
      "name": "renderReleasesPage",
      "path": [
        "sitePages",
        "renderReleasesPage"
      ],
      "description": "This function renders the complete releases page from the data of `releases.json`.",
      "params": [
        "releases",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "releases": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Release"
            }
          },
          "options": {
            "$ref": "#/$defs/PageOptions"
          }
        },
        "required": [
          "releases",
          "options"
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
      "name": "renderStatusPage",
      "path": [
        "sitePages",
        "renderStatusPage"
      ],
      "description": "This function renders the complete status page from the data of `status.json`.",
      "params": [
        "data",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "data": {
            "$ref": "#/$defs/StatusBoardData"
          },
          "options": {
            "$ref": "#/$defs/PageOptions"
          }
        },
        "required": [
          "data",
          "options"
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
      "name": "replaceTokenColors",
      "path": [
        "sitePages",
        "replaceTokenColors"
      ],
      "description": "This function replaces each color of a token with `var(<token>)`, in a style attribute or in a style sheet. It knows `#rgb`, `#rrggbb` and `rgb(r, g, b)`. With `keepCustomProperties`, the value of a custom property (`--name: value`) does not change, because such a value is a fixed color for one theme.",
      "params": [
        "text",
        "tokens",
        "keepCustomProperties"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string"
          },
          "tokens": {
            "type": "array",
            "items": {
              "type": "array",
              "prefixItems": [
                {
                  "type": "string"
                },
                {
                  "type": "string"
                }
              ],
              "minItems": 2,
              "maxItems": 2
            }
          },
          "keepCustomProperties": {
            "type": "boolean"
          }
        },
        "required": [
          "text",
          "tokens"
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
      "name": "resolveSiteUrl",
      "path": [
        "sitePages",
        "resolveSiteUrl"
      ],
      "description": "This function gives the absolute URL of the published site, with a slash at the end. The value comes from the environment variable `SITE_URL`. Without it, the function uses `fallback`. The function removes the query and the fragment.",
      "params": [
        "value",
        "fallback"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {
            "type": "string"
          },
          "fallback": {
            "type": "string"
          }
        },
        "required": [
          "value",
          "fallback"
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
      "name": "roadmapItems",
      "path": [
        "sitePages",
        "roadmapItems"
      ],
      "description": "This function gives the items of a roadmap file in the order of the file. It reads two forms:",
      "params": [
        "markdown",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "markdown": {
            "type": "string"
          },
          "options": {
            "$ref": "#/$defs/LinkOptions"
          }
        },
        "required": [
          "markdown"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/BoardItem"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "robotsTxt",
      "path": [
        "sitePages",
        "robotsTxt"
      ],
      "description": "This function gives the `robots.txt` file of a site. It lets all crawlers read all pages, and it gives the absolute URL of the sitemap. A crawler reads this file only at the root of a host. Thus the file applies when the site has its own domain. Below a path, the crawlers find the sitemap through the `<link rel=\"sitemap\">` of each page.",
      "params": [
        "sitemapUrl"
      ],
      "input": {
        "type": "object",
        "properties": {
          "sitemapUrl": {
            "type": "string"
          }
        },
        "required": [
          "sitemapUrl"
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
      "name": "routeFiles",
      "path": [
        "sitePages",
        "routeFiles"
      ],
      "description": "This function gives the files of one route. GitHub Pages serves `marks.html` for the path `marks`. A route that is also a folder, for example `docs/concepts`, also gets `docs/concepts/index.html`, for the path with a slash at the end. The home page is `index.html`.",
      "params": [
        "route"
      ],
      "input": {
        "type": "object",
        "properties": {
          "route": {
            "type": "object",
            "properties": {
              "path": {
                "type": "string",
                "description": "The path after the base URL, with no slash at the two ends, for example `docs/concepts/marks`. The home page is `\"\"`."
              }
            },
            "required": [
              "path"
            ]
          }
        },
        "required": [
          "route"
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
    },
    {
      "name": "routeHref",
      "path": [
        "sitePages",
        "routeHref"
      ],
      "description": "This function gives the link of a route below the base of Vite, for example `/repository/docs/api`.",
      "params": [
        "base",
        "routePath",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "base": {
            "type": "string"
          },
          "routePath": {
            "type": "string"
          },
          "options": {
            "$ref": "#/$defs/RouteUrlOptions"
          }
        },
        "required": [
          "base",
          "routePath"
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
      "name": "routeHtml",
      "path": [
        "sitePages",
        "routeHtml"
      ],
      "description": "This function gives the HTML of one route: the HTML of the app with the title and the description of the route. The app sets the two again when it starts. A search engine and a link preview read them before that. A route with no description keeps the description of the template.",
      "params": [
        "template",
        "route"
      ],
      "input": {
        "type": "object",
        "properties": {
          "template": {
            "type": "string"
          },
          "route": {
            "type": "object",
            "properties": {
              "title": {
                "type": "string",
                "description": "The document title, for example `Marks – my-library`."
              },
              "description": {
                "type": "string",
                "description": "The description of the page. Without it, the head tags use the fallback description."
              }
            },
            "required": [
              "title"
            ]
          }
        },
        "required": [
          "template",
          "route"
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
      "name": "routeKind",
      "path": [
        "sitePages",
        "routeKind"
      ],
      "description": "This function gives the kind of a route: its field `kind`, else `home` for the path `\"\"` and `article` for the others.",
      "params": [
        "route"
      ],
      "input": {
        "type": "object",
        "properties": {
          "route": {
            "type": "object",
            "properties": {
              "path": {
                "type": "string",
                "description": "The path after the base URL, with no slash at the two ends, for example `docs/concepts/marks`. The home page is `\"\"`."
              },
              "kind": {
                "enum": [
                  "article",
                  "home",
                  "page"
                ],
                "description": "The kind of the page. Without it, the route `\"\"` is the home page, and each other route is an article."
              }
            },
            "required": [
              "path"
            ]
          }
        },
        "required": [
          "route"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/RouteKind"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "routeUrl",
      "path": [
        "sitePages",
        "routeUrl"
      ],
      "description": "This function gives the absolute URL of a route. The route `\"\"` gives the site URL.",
      "params": [
        "siteUrl",
        "routePath",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "siteUrl": {
            "type": "string"
          },
          "routePath": {
            "type": "string"
          },
          "options": {
            "$ref": "#/$defs/RouteUrlOptions"
          }
        },
        "required": [
          "siteUrl",
          "routePath"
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
      "name": "safeUrl",
      "path": [
        "sitePages",
        "safeUrl"
      ],
      "description": "This function gives a URL that a link can hold, or null. It accepts `http:`, `https:` and `mailto:` URLs, and relative URLs. It refuses each other scheme, for example `javascript:`.",
      "params": [
        "url"
      ],
      "input": {
        "type": "object",
        "properties": {
          "url": {
            "type": "string"
          }
        },
        "required": [
          "url"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "null"
          },
          {
            "type": "string"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "sectionLabel",
      "path": [
        "sitePages",
        "sectionLabel"
      ],
      "description": "This function gives the label of a path segment, as a navigation shows it: `getting-started` gives `Getting started`.",
      "params": [
        "segment"
      ],
      "input": {
        "type": "object",
        "properties": {
          "segment": {
            "type": "string"
          }
        },
        "required": [
          "segment"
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
      "name": "sectionMarksBreak",
      "path": [
        "sitePages",
        "sectionMarksBreak"
      ],
      "description": "This function tells if the text of a version section marks a break. The marks are the heading `### Breaking` and the words \"has breaking changes\", for a text that goes through Changesets.",
      "params": [
        "section"
      ],
      "input": {
        "type": "object",
        "properties": {
          "section": {
            "type": "string"
          }
        },
        "required": [
          "section"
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
    },
    {
      "name": "sectionsOf",
      "path": [
        "sitePages",
        "sectionsOf"
      ],
      "description": "This function gives the sections of the items, in the sequence of the file.",
      "params": [
        "items"
      ],
      "input": {
        "type": "object",
        "properties": {
          "items": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/BoardItem"
            }
          }
        },
        "required": [
          "items"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/BoardSection"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "shortDate",
      "path": [
        "sitePages",
        "shortDate"
      ],
      "description": "This function gives \"Oct 18\": the UTC day of a time or of an ISO date.",
      "params": [
        "date"
      ],
      "input": {
        "type": "object",
        "properties": {
          "date": {
            "anyOf": [
              {
                "type": "string"
              },
              {
                "type": "number"
              }
            ]
          }
        },
        "required": [
          "date"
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
      "name": "siteAddress",
      "path": [
        "sitePages",
        "siteAddress"
      ],
      "description": "This function gives the address of a site with no scheme and no slash at the end, for example `owner.github.io/repository`.",
      "params": [
        "siteUrl"
      ],
      "input": {
        "type": "object",
        "properties": {
          "siteUrl": {
            "type": "string"
          }
        },
        "required": [
          "siteUrl"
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
      "name": "siteFonts",
      "path": [
        "sitePages",
        "siteFonts"
      ],
      "description": "This function reads the font files of an image page as data URLs. It finds each file from the folder `root`, as Node.js finds a package. Thus the image page needs no request for its fonts.",
      "params": [
        "root",
        "files"
      ],
      "input": {
        "type": "object",
        "properties": {
          "root": {
            "type": "string"
          },
          "files": {
            "$ref": "#/$defs/OgFontFiles"
          }
        },
        "required": [
          "root"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/OgFontFiles"
      },
      "async": true,
      "effects": {
        "reads": [
          "fs"
        ],
        "writes": [],
        "idempotent": true
      },
      "fsRoot": {
        "refuse": "Node.js finds the font packages also in the parent folders, which can be outside the root"
      }
    },
    {
      "name": "sitemapXml",
      "path": [
        "sitePages",
        "sitemapXml"
      ],
      "description": "This function gives the sitemap of a site (https://www.sitemaps.org/protocol.html): one entry for each absolute URL. The URLs must be below the folder of the sitemap, so the build writes the file at the root of the site. The function keeps the first entry of each URL.",
      "params": [
        "pages",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "pages": {
            "type": "array",
            "items": {
              "anyOf": [
                {
                  "type": "string"
                },
                {
                  "$ref": "#/$defs/SitemapEntry"
                }
              ]
            }
          },
          "options": {
            "$ref": "#/$defs/SitemapOptions"
          }
        },
        "required": [
          "pages"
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
        "slugOf"
      ],
      "description": "This function gives the part of a URL for a text: \"The server stack (R37)\" gives \"the-server-stack-r37\".",
      "params": [
        "text"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string"
          }
        },
        "required": [
          "text"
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
      "name": "splitRow",
      "path": [
        "sitePages",
        "splitRow"
      ],
      "description": "This function gives the cells of a table row. A \"|\" in a code span or after \"\\\" is text.",
      "params": [
        "line"
      ],
      "input": {
        "type": "object",
        "properties": {
          "line": {
            "type": "string"
          }
        },
        "required": [
          "line"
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
    },
    {
      "name": "statusClassOf",
      "path": [
        "sitePages",
        "statusClassOf"
      ],
      "description": "This function gives the class of a free-text status: done, progress, waiting, blocked, later or open. The first keyword of the text decides. A text without a keyword (\"next\", \"open\") is open.",
      "params": [
        "text"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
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
          "text"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/StatusClass"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "statusLead",
      "path": [
        "sitePages",
        "statusLead"
      ],
      "description": "This function gives the lead line of the status page, for example \"12 open roadmap items, 9 open pull requests and 0 open issues, read at Oct 19, 2026, 14:05 UTC from abc1234.\"",
      "params": [
        "data"
      ],
      "input": {
        "type": "object",
        "properties": {
          "data": {
            "$ref": "#/$defs/StatusBoardData"
          }
        },
        "required": [
          "data"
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
      "name": "structuredData",
      "path": [
        "sitePages",
        "structuredData"
      ],
      "description": "This function gives the schema.org data of a route, as JSON-LD. The home page gets the site and the library. An article gets a `TechArticle`, and another page gets a `WebPage`. Each page except the home page also gets its breadcrumbs.",
      "params": [
        "route",
        "routes",
        "site",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "route": {
            "$ref": "#/$defs/StaticRoute"
          },
          "routes": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/StaticRoute"
            }
          },
          "site": {
            "$ref": "#/$defs/SiteFacts"
          },
          "options": {
            "$ref": "#/$defs/HeadOptions"
          }
        },
        "required": [
          "route",
          "routes",
          "site"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "properties": {},
        "additionalProperties": {}
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "textLayoutProblems",
      "path": [
        "sitePages",
        "textLayoutProblems"
      ],
      "description": "This function gives the problems of a `TextLayout`, each with the way to correct it.",
      "params": [
        "layout"
      ],
      "input": {
        "type": "object",
        "properties": {
          "layout": {
            "$ref": "#/$defs/TextLayout"
          }
        },
        "required": [
          "layout"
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
    },
    {
      "name": "timelineLayout",
      "path": [
        "sitePages",
        "timelineLayout"
      ],
      "description": "This function calculates the layout of the timeline at a width.",
      "params": [
        "releases",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "releases": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/ReleasePoint"
            }
          },
          "options": {
            "$ref": "#/$defs/TimelineOptions"
          }
        },
        "required": [
          "releases",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/TimelineLayout_T"
      },
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "utcDay",
      "path": [
        "sitePages",
        "utcDay"
      ],
      "description": "This function gives the start of the UTC day of a time.",
      "params": [
        "time"
      ],
      "input": {
        "type": "object",
        "properties": {
          "time": {
            "type": "number"
          }
        },
        "required": [
          "time"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "number"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "versionCommitTime",
      "path": [
        "sitePages",
        "versionCommitTime"
      ],
      "description": "This function gives the ISO time of the last commit that changed the `version` line of a `package.json`, or null. The path of the file starts at `repoDir`. A shallow clone can give a later commit, so use the full history. A change of only the comma of that line also counts as a change of the line.",
      "params": [
        "repoDir",
        "file"
      ],
      "input": {
        "type": "object",
        "properties": {
          "repoDir": {
            "type": "string"
          },
          "file": {
            "type": "string"
          }
        },
        "required": [
          "repoDir",
          "file"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "null"
          },
          {
            "type": "string"
          }
        ]
      },
      "effects": {
        "reads": [
          "fs",
          "process"
        ],
        "writes": [],
        "idempotent": true
      },
      "fsRoot": {
        "cwd": "repoDir",
        "names": [
          "file"
        ]
      }
    },
    {
      "name": "versionOfTag",
      "path": [
        "sitePages",
        "versionOfTag"
      ],
      "description": "This function reads the version of a git tag. It knows `1.2.3`, `v1.2.3` and the tags of Changesets: `name@1.2.3` and `@scope/name@1.2.3`. It gives null for another tag.",
      "params": [
        "tag"
      ],
      "input": {
        "type": "object",
        "properties": {
          "tag": {
            "type": "string"
          }
        },
        "required": [
          "tag"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "null"
          },
          {
            "$ref": "#/$defs/TagVersion"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "woff2Source",
      "path": [
        "sitePages",
        "woff2Source"
      ],
      "description": "This function gives the `src` value of `@font-face` for the bytes of a `woff2` file: a data URL in base64.",
      "params": [
        "bytes"
      ],
      "input": {
        "type": "object",
        "properties": {
          "bytes": {
            "type": "array",
            "items": {
              "type": "integer",
              "minimum": 0,
              "maximum": 255
            },
            "x-procedures-codec": "typed-array",
            "x-procedures-typed-array": "Uint8Array"
          }
        },
        "required": [
          "bytes"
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
      "name": "writeKpi",
      "path": [
        "sitePages",
        "writeKpi"
      ],
      "description": "This function writes `kpi.json` into the built output folder of a site, and gives the path of the file.",
      "params": [
        "out",
        "input",
        "now"
      ],
      "input": {
        "type": "object",
        "properties": {
          "out": {
            "type": "string"
          },
          "input": {
            "$ref": "#/$defs/KpiInput"
          },
          "now": {
            "type": "number"
          }
        },
        "required": [
          "out",
          "input"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "string"
      },
      "effects": {
        "reads": [
          "clock"
        ],
        "writes": [
          "fs"
        ],
        "idempotent": true
      },
      "fsRoot": {
        "paths": [
          "out"
        ]
      }
    }
  ],
  "exempt": [
    {
      "name": "answerRequest",
      "reason": "input-not-json",
      "detail": "route: an object with the method request"
    },
    {
      "name": "fontPreloadPlugin",
      "reason": "output-not-json",
      "detail": "an object with the method configResolved"
    },
    {
      "name": "githubGreenRun",
      "reason": "function-parameter",
      "detail": "options.fetch: { (input: RequestInfo | URL, init?: RequestInit | undefined): Promise<Response>; (input: string | Request | URL, init?: RequestInit | undefined): Promise<...>; }"
    },
    {
      "name": "githubOpenWork",
      "reason": "function-parameter",
      "detail": "options.fetch: { (input: RequestInfo | URL, init?: RequestInit | undefined): Promise<Response>; (input: string | Request | URL, init?: RequestInit | undefined): Promise<...>; }"
    },
    {
      "name": "githubReleaseLag",
      "reason": "function-parameter",
      "detail": "options.fetch: { (input: RequestInfo | URL, init?: RequestInit | undefined): Promise<Response>; (input: string | Request | URL, init?: RequestInit | undefined): Promise<...>; }"
    },
    {
      "name": "githubReleases",
      "reason": "function-parameter",
      "detail": "options.fetch: { (input: RequestInfo | URL, init?: RequestInit | undefined): Promise<Response>; (input: string | Request | URL, init?: RequestInit | undefined): Promise<...>; }"
    },
    {
      "name": "npmPublishTimes",
      "reason": "overlay",
      "detail": "It sends a request to the registry address of its input, and the address can name a private host of the network of the host."
    },
    {
      "name": "parseBuildArgs",
      "reason": "output-not-json",
      "detail": "fetch: { (input: RequestInfo | URL, init?: RequestInit | undefined): Promise<Response>; (input: string | Request | URL, init?: RequestInit | undefined): Promise<...>; }"
    },
    {
      "name": "prerenderRoutes",
      "reason": "input-not-json",
      "detail": "options.browser: an object with the method newContext"
    },
    {
      "name": "renderImages",
      "reason": "input-not-json",
      "detail": "browser: an object with the method newContext"
    },
    {
      "name": "runCli",
      "reason": "function-parameter",
      "detail": "io.stdout: (text: string) => void"
    },
    {
      "name": "staticSitePlugin",
      "reason": "input-not-json",
      "detail": "options: an object with the method pages"
    }
  ],
  "others": {
    "classes": [
      "KpiError",
      "ReleaseDataError",
      "RoadmapParseError",
      "UsageError"
    ],
    "values": 35,
    "types": 116
  }
};
