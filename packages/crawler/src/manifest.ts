// The manifest of polite-crawler 0.8.8, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "polite-crawler",
  "version": "0.8.8",
  "entry": ".",
  "namespace": [
    "crawler"
  ],
  "$defs": {
    "AiInput": {
      "enum": [
        "no",
        "unset",
        "yes"
      ]
    },
    "Archived": {
      "type": "object",
      "properties": {
        "source": {
          "$ref": "#/$defs/WebArchive"
        },
        "timestamp": {
          "type": "string",
          "description": "This time (ISO 8601) is when the archive captured the page. It is not the time of the fetch from the archive."
        },
        "url": {
          "type": "string",
          "description": "This URL is the copy in the archive: a Wayback Machine page, or the Common Crawl WARC file."
        },
        "original": {
          "type": "string",
          "description": "This URL is the page that the archive captured."
        },
        "record": {
          "type": "string",
          "description": "This id is the `WARC-Record-ID` of a Common Crawl copy in its WARC file."
        }
      },
      "required": [
        "source",
        "timestamp",
        "url",
        "original"
      ]
    },
    "CaptureRecord": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "source": {
          "type": "string",
          "description": "The source of the record. The crawler writes `fetch`, and an application can add its own sources."
        },
        "kind": {
          "type": "string"
        },
        "external_id": {
          "type": "string"
        },
        "occurred_at": {
          "type": "string"
        },
        "received_at": {
          "type": "string"
        },
        "payload": {},
        "content_hash": {
          "type": "string"
        },
        "scope": {
          "type": "string",
          "description": "This label comes from the application. The crawler writes it as it is and does not read it."
        },
        "labels": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "string"
          },
          "description": "These labels come from the application, for example the lineage of a request. The crawler writes them as they are and does not read them. Like `scope`, they are not part of the hash."
        }
      },
      "required": [
        "id",
        "source",
        "kind",
        "received_at",
        "content_hash"
      ]
    },
    "ChunkOptions": {
      "type": "object",
      "properties": {
        "maxTokens": {
          "type": "number",
          "description": "This value is the largest number of tokens in a chunk."
        },
        "overlapTokens": {
          "type": "number",
          "description": "This value is the number of tokens that two chunks next to each other can share. The default is 10 percent of `maxTokens`."
        },
        "maxChunks": {
          "type": "number",
          "description": "This value is the largest number of chunks. The default is `CHUNK_LIMITS.maxChunks`."
        }
      },
      "required": [
        "maxTokens"
      ]
    },
    "Day": {
      "enum": [
        "fri",
        "mon",
        "sat",
        "sun",
        "thu",
        "tue",
        "wed"
      ]
    },
    "DiffHunk": {
      "type": "object",
      "properties": {
        "from_line": {
          "type": "number",
          "description": "This value is the number (from 1) of the first line of the hunk in the old text."
        },
        "from_count": {
          "type": "number",
          "description": "This value is the number of lines of the old text in the hunk."
        },
        "to_line": {
          "type": "number",
          "description": "This value is the number (from 1) of the first line of the hunk in the new text."
        },
        "to_count": {
          "type": "number",
          "description": "This value is the number of lines of the new text in the hunk."
        },
        "lines": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/DiffLine"
          }
        }
      },
      "required": [
        "from_line",
        "from_count",
        "to_line",
        "to_count",
        "lines"
      ]
    },
    "DiffInput": {
      "type": "object",
      "properties": {
        "text": {
          "type": "string"
        },
        "fields": {
          "type": "object",
          "properties": {},
          "additionalProperties": {}
        }
      },
      "required": [
        "text",
        "fields"
      ]
    },
    "DiffLine": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "op": {
              "const": "changed"
            },
            "before": {
              "type": "string"
            },
            "after": {
              "type": "string"
            },
            "words": {
              "anyOf": [
                {
                  "type": "null"
                },
                {
                  "type": "array",
                  "items": {
                    "$ref": "#/$defs/WordPart"
                  }
                }
              ]
            }
          },
          "required": [
            "op",
            "before",
            "after",
            "words"
          ]
        },
        {
          "type": "object",
          "properties": {
            "op": {
              "enum": [
                "added",
                "removed",
                "same"
              ]
            },
            "text": {
              "type": "string"
            }
          },
          "required": [
            "op",
            "text"
          ]
        }
      ]
    },
    "DiffSummary": {
      "type": "object",
      "properties": {
        "lines_added": {
          "type": "number",
          "description": "This value counts the lines that only the new text has."
        },
        "lines_removed": {
          "type": "number",
          "description": "This value counts the lines that only the old text has."
        },
        "lines_changed": {
          "type": "number",
          "description": "This value counts the pairs of a removed line and an added line that the result shows as one changed line."
        },
        "words_added": {
          "type": "number",
          "description": "This value counts the words that the new text adds, in the added lines and in the changed lines."
        },
        "words_removed": {
          "type": "number",
          "description": "This value counts the words that the new text removes, in the removed lines and in the changed lines."
        },
        "meta_changes": {
          "type": "number",
          "description": "This value counts the changes of the title, the URL and the metadata."
        }
      },
      "required": [
        "lines_added",
        "lines_removed",
        "lines_changed",
        "words_added",
        "words_removed",
        "meta_changes"
      ]
    },
    "DirectoryKey": {
      "type": "object",
      "properties": {
        "kty": {
          "const": "OKP"
        },
        "crv": {
          "const": "Ed25519"
        },
        "kid": {
          "type": "string"
        },
        "x": {
          "type": "string"
        },
        "use": {
          "const": "sig"
        }
      },
      "required": [
        "kty",
        "crv",
        "kid",
        "x",
        "use"
      ]
    },
    "Duration": {
      "anyOf": [
        {
          "type": "string"
        },
        {
          "type": "number"
        }
      ]
    },
    "ExtractSource": {
      "type": "object",
      "properties": {
        "text": {
          "type": "string"
        },
        "full_text": {
          "type": "string",
          "description": "This text is the whole text of a page that the reader cut. The check reads it when the value is not in `text`."
        },
        "url": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "This URL is the address of the page. The check resolves a relative URL against it."
        },
        "meta": {
          "type": "object",
          "properties": {},
          "additionalProperties": {},
          "description": "The check reads `jsonld`, `jsonld_dropped`, `links` and `truncated` of this metadata."
        }
      },
      "required": [
        "text"
      ]
    },
    "ExtractSummary": {
      "type": "object",
      "properties": {
        "fields": {
          "type": "number"
        },
        "verified": {
          "type": "number"
        },
        "normalized": {
          "type": "number"
        },
        "ambiguous": {
          "type": "number"
        },
        "not_found": {
          "type": "number"
        },
        "held_back": {
          "type": "number"
        },
        "invalid": {
          "type": "number"
        }
      },
      "required": [
        "fields",
        "verified",
        "normalized",
        "ambiguous",
        "not_found",
        "held_back",
        "invalid"
      ]
    },
    "FieldCandidate": {
      "type": "object",
      "properties": {
        "span": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/FieldSpan"
            }
          ]
        },
        "path": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "This path locates a value of the JSON-LD (`jsonld[0].offers[1].price`) or a stored link (`links[3]`)."
        },
        "raw": {
          "anyOf": [
            {
              "type": "boolean"
            },
            {
              "type": "string"
            },
            {
              "type": "number"
            }
          ],
          "description": "This value is the exact stored text, or the stored value of the JSON-LD."
        },
        "excerpt": {
          "type": "string"
        },
        "readings": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "These are the meanings that the stored text can have, for example two dates for `03/04/2026`."
        }
      },
      "required": [
        "span",
        "path",
        "raw",
        "excerpt",
        "readings"
      ]
    },
    "FieldCheck": {
      "type": "object",
      "properties": {
        "status": {
          "$ref": "#/$defs/FieldStatus"
        },
        "kind": {
          "type": "string",
          "description": "This value is the kind that the check used."
        },
        "span": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/FieldSpan"
            }
          ]
        },
        "path": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ]
        },
        "raw": {
          "anyOf": [
            {
              "type": "boolean"
            },
            {
              "type": "null"
            },
            {
              "type": "string"
            },
            {
              "type": "number"
            }
          ],
          "description": "This value is the exact stored text of the match, or the stored value of the JSON-LD."
        },
        "excerpt": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "This text is the stored text around the match."
        },
        "normalization": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "This value names the normalization of a `normalized` match, for example `thousands-separator`. Two or more names are joined with `+`."
        },
        "reading": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "This value is the meaning of the stored text that matched, for example `1234.5` or `2026-03-04`."
        },
        "count": {
          "type": "number",
          "description": "This value is the number of places that match."
        },
        "candidates": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/FieldCandidate"
          },
          "description": "These are the places of an ambiguous field, one for each meaning, 5 or fewer."
        },
        "note": {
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
        "status",
        "kind",
        "span",
        "path",
        "raw",
        "excerpt",
        "normalization",
        "reading",
        "count",
        "candidates",
        "note"
      ]
    },
    "FieldClaim": {
      "type": "object",
      "properties": {
        "value": {
          "anyOf": [
            {
              "type": "string"
            },
            {
              "type": "number"
            }
          ],
          "description": "This value is the proposal. The check removes the spaces at its start and at its end."
        },
        "kind": {
          "anyOf": [
            {
              "const": "date"
            },
            {
              "const": "email"
            },
            {
              "const": "money"
            },
            {
              "const": "number"
            },
            {
              "const": "phone"
            },
            {
              "const": "text"
            },
            {
              "const": "url"
            },
            {
              "type": "string",
              "description": "A text of the form `json-ld:${string}`."
            }
          ],
          "description": "This value is the kind of the field. The default is `number` for a number and `text` for a text."
        }
      },
      "required": [
        "value"
      ]
    },
    "FieldSpan": {
      "type": "object",
      "properties": {
        "start": {
          "type": "number"
        },
        "end": {
          "type": "number"
        },
        "in": {
          "enum": [
            "full_text",
            "text"
          ],
          "description": "This value is `full_text` when the value is only in the whole text of a page that the reader cut."
        }
      },
      "required": [
        "start",
        "end",
        "in"
      ]
    },
    "FieldStatus": {
      "enum": [
        "ambiguous",
        "held-back",
        "invalid",
        "normalized",
        "not-found",
        "verified"
      ]
    },
    "FieldsChecked": {
      "type": "object",
      "properties": {
        "fields": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/FieldCheck"
          }
        },
        "summary": {
          "$ref": "#/$defs/ExtractSummary"
        },
        "steps": {
          "type": "number",
          "description": "This value counts the units of work of the check. It grows in proportion to the length of the text."
        }
      },
      "required": [
        "fields",
        "summary",
        "steps"
      ]
    },
    "FusedRank": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "score": {
          "type": "number",
          "description": "This value is the sum of 1 / (k + rank) over the lists that hold the item."
        },
        "ranks": {
          "type": "array",
          "items": {
            "anyOf": [
              {
                "type": "null"
              },
              {
                "type": "number"
              }
            ]
          },
          "description": "These values are the rank of the item in each list, from 1, or null when a list does not hold it."
        }
      },
      "required": [
        "id",
        "score",
        "ranks"
      ]
    },
    "KeyDirectory": {
      "type": "object",
      "properties": {
        "keys": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/DirectoryKey"
          }
        }
      },
      "required": [
        "keys"
      ]
    },
    "MetaChange": {
      "type": "object",
      "properties": {
        "path": {
          "type": "string"
        },
        "change": {
          "enum": [
            "added",
            "changed",
            "removed"
          ]
        },
        "before": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "This text is the JSON of the old value, or null when the new version adds the value."
        },
        "after": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "This text is the JSON of the new value, or null when the new version removes the value."
        }
      },
      "required": [
        "path",
        "change",
        "before",
        "after"
      ]
    },
    "Money": {
      "type": "object",
      "properties": {
        "amount": {
          "type": "number",
          "description": "This value is the amount in the unit of the currency, for example 12.5."
        },
        "currency": {
          "type": "string",
          "description": "This value is the ISO 4217 code of the currency, for example `EUR`."
        },
        "raw": {
          "type": "string",
          "description": "This text is the price as the page wrote it, for a check with `extract`."
        }
      },
      "required": [
        "amount",
        "currency",
        "raw"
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
    },
    "PdfOptions": {
      "type": "object",
      "properties": {
        "maxPages": {
          "type": "number",
          "description": "The reader reads no more pages than this. The default is 500."
        },
        "maxChars": {
          "type": "number",
          "description": "The reader stops when the text has this many characters, in the middle of a page too. The default is 200,000."
        },
        "timeBudgetMs": {
          "type": "number",
          "description": "The reader stops after this time in milliseconds, in the middle of a page too. The default is 20,000."
        },
        "maxInflatedBytes": {
          "type": "number",
          "description": "The reader refuses a file whose streams inflate to more bytes than this. The default is 8 MB."
        }
      }
    },
    "PdfText": {
      "type": "object",
      "properties": {
        "title": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "This is the title in the file, or null when the file names no real title (\"Microsoft Word - menu.docx\")."
        },
        "text": {
          "type": "string"
        },
        "pages": {
          "type": "number"
        },
        "truncated": {
          "type": "boolean",
          "description": "This value is true when a limit stopped the reader before the last page."
        },
        "note": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "This note tells why the reader stopped or refused the file, or it is null."
        }
      },
      "required": [
        "title",
        "text",
        "pages",
        "truncated",
        "note"
      ]
    },
    "ProductRead": {
      "type": "object",
      "properties": {
        "found": {
          "type": "boolean",
          "description": "This value is true when the page has a Product record."
        },
        "name": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ]
        },
        "brand": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ]
        },
        "sku": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ]
        },
        "gtin": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ]
        },
        "price": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/Money"
            }
          ],
          "description": "This value is the lowest price of the offers, in the first currency of the page."
        },
        "price_to": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/Money"
            }
          ],
          "description": "This value is the highest price, when the offers give a range (sizes, colors, variants)."
        },
        "availability": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "This value is the schema.org name of the availability, for example `InStock`. When the offers do not agree, it is `InStock` if one offer is in stock, and `availabilities` gives each value."
        },
        "availabilities": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "variant": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/ProductVariant"
            }
          ],
          "description": "This value is the variant that the URL names (`?variant=`, `sku` or `gtin`), read alone."
        },
        "seller": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ]
        },
        "image": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ]
        },
        "notes": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "steps": {
          "type": "number",
          "description": "This value counts the work of the reader. The tests use it, because it does not change with the computer."
        }
      },
      "required": [
        "found",
        "name",
        "brand",
        "sku",
        "gtin",
        "price",
        "price_to",
        "availability",
        "availabilities",
        "variant",
        "seller",
        "image",
        "notes",
        "steps"
      ]
    },
    "ProductVariant": {
      "type": "object",
      "properties": {
        "name": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ]
        },
        "sku": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ]
        },
        "price": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/Money"
            }
          ]
        },
        "availability": {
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
        "name",
        "sku",
        "price",
        "availability"
      ]
    },
    "RecipeCapture": {
      "type": "object",
      "properties": {
        "url": {
          "type": "string"
        },
        "contentType": {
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
        "url",
        "contentType"
      ]
    },
    "RecordInput": {
      "type": "object",
      "properties": {
        "source": {
          "type": "string"
        },
        "kind": {
          "type": "string"
        },
        "payload": {},
        "received_at": {
          "type": "string"
        },
        "external_id": {
          "type": "string"
        },
        "occurred_at": {
          "type": "string"
        },
        "scope": {
          "type": "string"
        },
        "labels": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "string"
          }
        }
      },
      "required": [
        "source",
        "kind",
        "received_at"
      ]
    },
    "SignatureCheck": {
      "type": "object",
      "properties": {
        "verified": {
          "type": "boolean",
          "description": "This value is true when a Web Bot Auth signature of the request verifies with a key of the directory."
        },
        "label": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "This text is the label of the signature that the check examined last, or null."
        },
        "keyId": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ]
        },
        "agent": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "This URL is the member of `Signature-Agent` that the signature covers, or null."
        },
        "reason": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "This text tells why the request does not verify. It is null when it verifies."
        }
      },
      "required": [
        "verified",
        "label",
        "keyId",
        "agent",
        "reason"
      ]
    },
    "SignedRequest": {
      "type": "object",
      "properties": {
        "url": {
          "type": "string"
        },
        "method": {
          "type": "string",
          "description": "The default is `GET`."
        },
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
          },
          "description": "These are the headers of the request. A name can be in any case, and a header can have more than one line."
        }
      },
      "required": [
        "url",
        "headers"
      ]
    },
    "SitemapEntry": {
      "type": "object",
      "properties": {
        "url": {
          "type": "string",
          "description": "This URL is the canonical form of the URL of the entry."
        },
        "lastmod": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "This time (ISO 8601) is the last change that the file gives, or null."
        },
        "changefreq": {
          "enum": [
            null,
            "always",
            "daily",
            "hourly",
            "monthly",
            "never",
            "weekly",
            "yearly"
          ],
          "description": "This value is the `<changefreq>` of a sitemap entry, or null."
        }
      },
      "required": [
        "url",
        "lastmod",
        "changefreq"
      ]
    },
    "SitemapKind": {
      "enum": [
        "atom",
        "rdf",
        "rss",
        "sitemapindex",
        "text",
        "unknown",
        "urlset"
      ]
    },
    "SitemapLimits": {
      "type": "object",
      "properties": {
        "maxEntries": {
          "type": "number",
          "description": "This value is the maximum number of entries. The default is 50,000, the limit of the sitemap protocol."
        },
        "maxDepth": {
          "type": "number",
          "description": "This value is the maximum depth of the elements. The default is 32."
        }
      }
    },
    "SitemapRead": {
      "type": "object",
      "properties": {
        "kind": {
          "$ref": "#/$defs/SitemapKind"
        },
        "entries": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/SitemapEntry"
          },
          "description": "These entries are the pages of the file, or the sitemaps of an index, in the order of the file."
        },
        "invalid": {
          "type": "number",
          "description": "This value counts the entries with no valid http(s) URL."
        },
        "complete": {
          "type": "boolean",
          "description": "This value is false when the reader stopped before the end of the file."
        },
        "notes": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "These notes tell why the reader stopped, or what it ignored."
        }
      },
      "required": [
        "kind",
        "entries",
        "invalid",
        "complete",
        "notes"
      ]
    },
    "TextChunk": {
      "type": "object",
      "properties": {
        "index": {
          "type": "number",
          "description": "This value is the position of the chunk in the list, from 0."
        },
        "start": {
          "type": "number",
          "description": "These values are the positions of the chunk in the text, in UTF-16 units."
        },
        "end": {
          "type": "number"
        },
        "text": {
          "type": "string"
        }
      },
      "required": [
        "index",
        "start",
        "end",
        "text"
      ]
    },
    "TextDiff": {
      "type": "object",
      "properties": {
        "summary": {
          "$ref": "#/$defs/DiffSummary"
        },
        "hunks": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/DiffHunk"
          }
        },
        "meta": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/MetaChange"
          }
        },
        "same": {
          "type": "boolean",
          "description": "This value is true when the text and the fields are the same."
        },
        "exact": {
          "type": "boolean",
          "description": "This value is true when the line diff is minimal and each changed line has its word diff."
        },
        "truncated": {
          "type": "boolean",
          "description": "This value is true when the result leaves out a part. It can leave out the end of a long text, lines of the hunks or changes of the metadata."
        },
        "steps": {
          "type": "number",
          "description": "This value counts the steps of the line diff and of the word diffs. A test reads it: a step count does not change with the computer."
        },
        "notes": {
          "type": "array",
          "items": {
            "type": "string"
          }
        }
      },
      "required": [
        "summary",
        "hunks",
        "meta",
        "same",
        "exact",
        "truncated",
        "steps",
        "notes"
      ]
    },
    "VenueChoice": {
      "type": "object",
      "properties": {
        "readings": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/VenueReading"
          },
          "description": "These are the readings, one for each source, label, week and season: the best first."
        },
        "best": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/VenueReading"
            }
          ],
          "description": "This reading is the best reading of the opening hours, from any source."
        },
        "from_site": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/VenueReading"
            }
          ],
          "description": "This reading is the best reading of the site itself (not OpenStreetMap) with no guess."
        },
        "disagree": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Day"
          },
          "description": "These days are the days where two readings of the whole schedule (a rank of 2 or less) disagree."
        }
      },
      "required": [
        "readings",
        "best",
        "from_site",
        "disagree"
      ]
    },
    "VenueLink": {
      "type": "object",
      "properties": {
        "url": {
          "type": "string"
        },
        "text": {
          "type": "string"
        }
      },
      "required": [
        "url",
        "text"
      ]
    },
    "VenueLocation": {
      "type": "object",
      "properties": {
        "address": {
          "type": "string",
          "description": "This text is the street address, for example `12 Via Esempio`. The number and the street count."
        },
        "lat": {
          "type": "number"
        },
        "lon": {
          "type": "number"
        }
      }
    },
    "VenueRead": {
      "type": "object",
      "properties": {
        "readings": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/VenueReading"
          }
        },
        "phone": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "This value is the first `telephone` of the JSON-LD records of the venue."
        },
        "menus": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/VenueLink"
          }
        },
        "notes": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "steps": {
          "type": "number",
          "description": "This value counts the work of the reader. The tests use it, because it does not change with the computer."
        }
      },
      "required": [
        "readings",
        "phone",
        "menus",
        "notes",
        "steps"
      ]
    },
    "VenueReading": {
      "type": "object",
      "properties": {
        "from": {
          "enum": [
            "jsonld",
            "osm",
            "text"
          ],
          "description": "The value `jsonld` is the structured data of a page, `text` the text of a page, and `osm` the value of the caller."
        },
        "rank": {
          "type": "number",
          "description": "This value orders the readings, 0 first. JSON-LD is 0, a text under an hours heading is 1 and OpenStreetMap is 2. A text with no label of a different schedule is 3. A different schedule is 4, for example a brunch, a kitchen, a happy hour or an office."
        },
        "schedule": {
          "enum": [
            "opening",
            "other"
          ],
          "description": "The value `opening` is the opening hours of the venue (a rank of 3 or less). Else it is `other`."
        },
        "label": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "This text is the line above a reading of the text, for example `Hours` or `Happy hour`."
        },
        "hours": {
          "type": "string",
          "description": "This text is the week as words, from `describeWeek`."
        },
        "week": {
          "type": "object",
          "properties": {
            "mon": {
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
            "tue": {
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
            "wed": {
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
            "thu": {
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
            "fri": {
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
            "sat": {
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
            "sun": {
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
          }
        },
        "inferred": {
          "type": "boolean",
          "description": "This value is true when the reader guessed an am or a pm."
        },
        "partial": {
          "type": "boolean",
          "description": "This value is true when the reader left out a rule or a line (a holiday, a date)."
        },
        "season": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "This text names the season or the dates of the hours."
        },
        "raw": {
          "type": "string",
          "description": "This text is the words that the hours came from. A reading of the text can be a quote for `verify`."
        },
        "path": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "This path names the JSON-LD record of the reading in the metadata of the document, for example `jsonld[2]`."
        },
        "url": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "This URL is the page of the reading."
        },
        "doc": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ]
        },
        "capture": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "This id is the capture of the text that the reading came from. A citation names it."
        },
        "fetched_at": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ]
        },
        "archived": {
          "$ref": "#/$defs/Archived",
          "description": "This value tells that the page is an archived copy, with the archive and the date of the copy."
        }
      },
      "required": [
        "from",
        "rank",
        "schedule",
        "label",
        "hours",
        "week",
        "inferred",
        "partial",
        "season",
        "raw",
        "path",
        "url",
        "doc",
        "capture",
        "fetched_at"
      ]
    },
    "VenueSource": {
      "type": "object",
      "properties": {
        "doc": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ]
        },
        "url": {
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
        "meta": {
          "type": "object",
          "properties": {},
          "additionalProperties": {}
        },
        "capture": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ]
        },
        "fetched_at": {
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
        "url",
        "text",
        "meta"
      ]
    },
    "Verified": {
      "type": "object",
      "properties": {
        "found": {
          "type": "boolean"
        },
        "start": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "number"
            }
          ],
          "description": "These values are the character positions in the text of the document, when the quote is there."
        },
        "end": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "number"
            }
          ]
        },
        "excerpt": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "This text is the exact quote as stored, with some text before and after it."
        },
        "count": {
          "type": "number",
          "description": "This value is the number of places where the quote is, with no overlap."
        }
      },
      "required": [
        "found",
        "start",
        "end",
        "excerpt",
        "count"
      ]
    },
    "WebArchive": {
      "enum": [
        "commoncrawl",
        "wayback"
      ]
    },
    "WordPart": {
      "type": "object",
      "properties": {
        "op": {
          "enum": [
            "added",
            "removed",
            "same"
          ]
        },
        "text": {
          "type": "string"
        }
      },
      "required": [
        "op",
        "text"
      ]
    }
  },
  "procedures": [
    {
      "name": "archivedDocId",
      "path": [
        "crawler",
        "archivedDocId"
      ],
      "description": "This function gives the document id of the archived copy of a page.",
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
        "type": "string"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "checkFields",
      "path": [
        "crawler",
        "checkFields"
      ],
      "description": "This function checks the proposed values of fields against the text and the metadata of a document. It sends no request and writes nothing. It does not make values. A field that is not valid throws a `RangeError`. The work grows in proportion to the length of the text.",
      "params": [
        "source",
        "fields"
      ],
      "input": {
        "type": "object",
        "properties": {
          "source": {
            "$ref": "#/$defs/ExtractSource"
          },
          "fields": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "$ref": "#/$defs/FieldClaim"
            }
          }
        },
        "required": [
          "source",
          "fields"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/FieldsChecked"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "chooseVenueReadings",
      "path": [
        "crawler",
        "chooseVenueReadings"
      ],
      "description": "This function orders the readings of a venue and chooses the best reading, as `readVenue` does. Give the readings in the order of the pages, the home page first.",
      "params": [
        "readings"
      ],
      "input": {
        "type": "object",
        "properties": {
          "readings": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/VenueReading"
            }
          }
        },
        "required": [
          "readings"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/VenueChoice"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "chunkText",
      "path": [
        "crawler",
        "chunkText"
      ],
      "description": "This function cuts a text into chunks for an embedder. A chunk is a window of whole sentences. It ends at the end of a paragraph when the paragraph fills half of the window or more. A sentence that is longer than the window is cut at its spaces. Two chunks next to each other share a few sentences (`overlapTokens`), so a passage at a cut is in one chunk. Each chunk keeps its position in the text, so a hit points at a passage.",
      "params": [
        "text",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string"
          },
          "options": {
            "$ref": "#/$defs/ChunkOptions"
          }
        },
        "required": [
          "text",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/TextChunk"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "chunkTokensOf",
      "path": [
        "crawler",
        "chunkTokensOf"
      ],
      "description": "This function gives the number of tokens of a chunk for an embedder. It is the input limit with a margin for the estimate, and `CHUNK_LIMITS.maxTokens` at most.",
      "params": [
        "embedder"
      ],
      "input": {
        "type": "object",
        "properties": {
          "embedder": {
            "type": "object",
            "properties": {
              "maxInputTokens": {
                "type": "number",
                "description": "This value is the largest input of the model, in tokens. The chunks of a text fit in it. The default is 256."
              }
            }
          }
        },
        "required": [
          "embedder"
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
      "name": "daemonStateFile",
      "path": [
        "crawler",
        "daemonStateFile"
      ],
      "description": "This function gives the path of the state file of a store.",
      "params": [
        "dir"
      ],
      "input": {
        "type": "object",
        "properties": {
          "dir": {
            "type": "string"
          }
        },
        "required": [
          "dir"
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
      "name": "defaultUserAgent",
      "path": [
        "crawler",
        "defaultUserAgent"
      ],
      "description": "This function gives the default `User-Agent` header. The header names the crawler, its version and the page about it, so a site owner can find out what made each request.",
      "params": [
        "contact"
      ],
      "input": {
        "type": "object",
        "properties": {
          "contact": {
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
      "name": "diffTexts",
      "path": [
        "crawler",
        "diffTexts"
      ],
      "description": "This function compares two versions: the lines of the text, the words of each changed line, and the fields (the title, the URL and the metadata) at their paths. It writes nothing, and its time and its result stay inside the limits.",
      "params": [
        "before",
        "after",
        "given"
      ],
      "input": {
        "type": "object",
        "properties": {
          "before": {
            "$ref": "#/$defs/DiffInput"
          },
          "after": {
            "$ref": "#/$defs/DiffInput"
          },
          "given": {
            "type": "object",
            "properties": {
              "maxChars": {
                "type": "number",
                "description": "The characters of each text that a diff compares. A longer text gives its first part."
              },
              "maxLines": {
                "type": "number",
                "description": "The lines of each text that a diff compares. A longer text gives its first lines."
              },
              "maxSteps": {
                "type": "number",
                "description": "The steps of the line diff. After them, the rest of the change is one removal and one addition."
              },
              "maxWordSteps": {
                "type": "number",
                "description": "The steps of the word diffs of all the changed lines together."
              },
              "maxLineWords": {
                "type": "number",
                "description": "The words of one line that a word diff compares. A longer line gets no word diff."
              },
              "context": {
                "type": "number",
                "description": "The lines of context before and after each change."
              },
              "maxHunkLines": {
                "type": "number",
                "description": "The lines that the hunks of a result show. The summary counts each line."
              },
              "maxMetaChanges": {
                "type": "number",
                "description": "The changes of the metadata that a result shows. The summary counts each change."
              },
              "maxMetaDepth": {
                "type": "number",
                "description": "The depth of the metadata that a diff compares. A deeper change is a change of the whole value."
              },
              "maxValueChars": {
                "type": "number",
                "description": "The characters of the JSON of each value of a change of the metadata."
              }
            }
          }
        },
        "required": [
          "before",
          "after"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/TextDiff"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "durationMs",
      "path": [
        "crawler",
        "durationMs"
      ],
      "description": "This function changes a duration into milliseconds. The units are `ms`, `s`, `m` (minutes), `h`, `d` and `w`, in any case. The unit `M` is an error, because a month is not a unit. A bare `0` is zero. The function throws an error for a text that it cannot read.",
      "params": [
        "duration"
      ],
      "input": {
        "type": "object",
        "properties": {
          "duration": {
            "$ref": "#/$defs/Duration"
          }
        },
        "required": [
          "duration"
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
      "name": "estimateTokens",
      "path": [
        "crawler",
        "estimateTokens"
      ],
      "description": "This function estimates the number of tokens of a part of a text. A word is one token for each six letters. A Chinese, Japanese or Thai character is one token. Each other character that is not a space is one token. The estimate is a little high for English text, so a chunk fits.",
      "params": [
        "text",
        "start",
        "end"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string"
          },
          "start": {
            "type": "number"
          },
          "end": {
            "type": "number"
          }
        },
        "required": [
          "text"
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
      "name": "feedDate",
      "path": [
        "crawler",
        "feedDate"
      ],
      "description": "This function changes a date of a sitemap or a feed into ISO 8601. It reads the W3C form of the sitemap protocol and Atom, and the mail form of RSS. A time with no zone is UTC. It gives null for a text that it cannot read.",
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
      "name": "formatDiff",
      "path": [
        "crawler",
        "formatDiff"
      ],
      "description": "This function gives the text of a diff for a person or an assistant. The text has the counts, the hunks as a unified diff, and the changes of the metadata. A changed line marks its words with `[-removed-]` and `{+added+}`. The text holds the text of the pages, so the MCP server puts it in an envelope.",
      "params": [
        "diff"
      ],
      "input": {
        "type": "object",
        "properties": {
          "diff": {
            "type": "object",
            "properties": {
              "summary": {
                "$ref": "#/$defs/DiffSummary"
              },
              "hunks": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/DiffHunk"
                }
              },
              "meta": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/MetaChange"
                }
              }
            },
            "required": [
              "summary",
              "hunks",
              "meta"
            ]
          }
        },
        "required": [
          "diff"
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
      "name": "fuseRanks",
      "path": [
        "crawler",
        "fuseRanks"
      ],
      "description": "This function fuses ranked lists with reciprocal rank fusion. Each item gets the sum of 1 / (k + rank) over the lists that hold it, with the rank from 1. The best item is first. A tie goes to the item with the best rank in a list, then to the earlier list, then to the smaller id. An item that is two times in one list counts at its first place.",
      "params": [
        "lists",
        "k"
      ],
      "input": {
        "type": "object",
        "properties": {
          "lists": {
            "type": "array",
            "items": {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          },
          "k": {
            "type": "number"
          }
        },
        "required": [
          "lists"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/FusedRank"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "heldBackMeta",
      "path": [
        "crawler",
        "heldBackMeta"
      ],
      "description": "This function gives the metadata that a held-back document shows: only the structural fields, which hold no text of the page.",
      "params": [
        "meta"
      ],
      "input": {
        "type": "object",
        "properties": {
          "meta": {
            "type": "object",
            "properties": {},
            "additionalProperties": {}
          }
        },
        "required": [
          "meta"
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
      "name": "isHeldBack",
      "path": [
        "crawler",
        "isHeldBack"
      ],
      "description": "This function tells if a document is held back: the page asked not to be AI input, and no person gave its URL directly. The only way to read a held-back document is `userProvided`.",
      "params": [
        "doc",
        "userProvided"
      ],
      "input": {
        "type": "object",
        "properties": {
          "doc": {
            "type": "object",
            "properties": {
              "ai_input": {
                "$ref": "#/$defs/AiInput"
              }
            },
            "required": [
              "ai_input"
            ]
          },
          "userProvided": {
            "type": "boolean"
          }
        },
        "required": [
          "doc"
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
      "name": "isLoopback",
      "path": [
        "crawler",
        "isLoopback"
      ],
      "description": "This function tells if a host name is a loopback address: `localhost`, `127.0.0.0/8` or `::1`.",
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
        "type": "boolean"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "isMailbox",
      "path": [
        "crawler",
        "isMailbox"
      ],
      "description": "This function tells if a contact is a mailbox. The `From` header holds only a mailbox (RFC 9110, section 10.1.2). Thus the crawler sends a mailbox in `From` and in the `User-Agent`, and a URL in the `User-Agent` only.",
      "params": [
        "contact"
      ],
      "input": {
        "type": "object",
        "properties": {
          "contact": {
            "type": "string"
          }
        },
        "required": [
          "contact"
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
      "name": "isPdf",
      "path": [
        "crawler",
        "isPdf"
      ],
      "description": "This function finds a PDF from its first bytes or its content type. Some servers put bytes before `%PDF-`.",
      "params": [
        "body",
        "contentType"
      ],
      "input": {
        "type": "object",
        "properties": {
          "body": {
            "type": "array",
            "items": {
              "type": "integer",
              "minimum": 0,
              "maximum": 255
            },
            "x-procedures-codec": "typed-array",
            "x-procedures-typed-array": "Uint8Array"
          },
          "contentType": {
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
          "body",
          "contentType"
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
      "name": "isoTime",
      "path": [
        "crawler",
        "isoTime"
      ],
      "description": "This function gives the ISO 8601 form of a time. A text that is not a time throws a `RangeError`. A date with no time is the start of that day in UTC.",
      "params": [
        "name",
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string"
          },
          "value": {
            "anyOf": [
              {
                "type": "string"
              },
              {
                "type": "string",
                "format": "date-time",
                "x-procedures-codec": "date"
              }
            ]
          }
        },
        "required": [
          "name",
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
      "name": "locate",
      "path": [
        "crawler",
        "locate"
      ],
      "description": "This function finds a quote in a text, in the `quote` mode of `foldText`. It ignores case, runs of spaces, typographic punctuation, soft hyphens, zero-width characters and the differences of NFKC, NFC and NFD. The positions are in the original text.",
      "params": [
        "text",
        "quote"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string"
          },
          "quote": {
            "type": "string"
          }
        },
        "required": [
          "text",
          "quote"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Verified"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "locationMatches",
      "path": [
        "crawler",
        "locationMatches"
      ],
      "description": "This function tells if a JSON-LD location record is the venue. The record must have the same number on a street that shares a word, or a position near the venue (`VENUE_LIMITS.nearMetres`).",
      "params": [
        "record",
        "location"
      ],
      "input": {
        "type": "object",
        "properties": {
          "record": {
            "type": "object",
            "properties": {},
            "additionalProperties": {}
          },
          "location": {
            "$ref": "#/$defs/VenueLocation"
          }
        },
        "required": [
          "record",
          "location"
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
      "name": "makeRecord",
      "path": [
        "crawler",
        "makeRecord"
      ],
      "description": "This function makes a capture record. The hash covers the source, the kind, the external id and the payload. The id is the source and the first 12 digits of the hash. The times, `scope` and `labels` are not part of the hash.",
      "params": [
        "input"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/RecordInput"
          }
        },
        "required": [
          "input"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/CaptureRecord"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "namesVenue",
      "path": [
        "crawler",
        "namesVenue"
      ],
      "description": "This function tells if a page names a venue: the page has the first word of the name and 60 percent of its words. A domain that a venue let go can show a different business. It gives undefined for a name with no word.",
      "params": [
        "name",
        "page"
      ],
      "input": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string"
          },
          "page": {
            "type": "object",
            "properties": {
              "title": {
                "type": "string"
              },
              "text": {
                "type": "string"
              }
            },
            "required": [
              "title",
              "text"
            ]
          }
        },
        "required": [
          "name",
          "page"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "boolean"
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
      "name": "pickProduct",
      "path": [
        "crawler",
        "pickProduct"
      ],
      "description": "This function picks the product of a page from its JSON-LD records. A page often has more records of products: the related products, the products that others bought. It picks:",
      "params": [
        "records",
        "page"
      ],
      "input": {
        "type": "object",
        "properties": {
          "records": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {},
              "additionalProperties": {}
            }
          },
          "page": {
            "type": "string"
          }
        },
        "required": [
          "records",
          "page"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "properties": {
          "product": {
            "type": "object",
            "properties": {},
            "additionalProperties": {}
          },
          "steps": {
            "type": "number"
          }
        },
        "required": [
          "steps"
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "pickVariant",
      "path": [
        "crawler",
        "pickVariant"
      ],
      "description": "This function gives the variant that a URL names: the `variant` parameter of Shopify, or a `sku` or `gtin` parameter.",
      "params": [
        "product",
        "page"
      ],
      "input": {
        "type": "object",
        "properties": {
          "product": {
            "type": "object",
            "properties": {},
            "additionalProperties": {}
          },
          "page": {
            "type": "string"
          }
        },
        "required": [
          "product",
          "page"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "object",
            "properties": {},
            "additionalProperties": {}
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
      "name": "productOf",
      "path": [
        "crawler",
        "productOf"
      ],
      "description": "This function reads the Product data of a page from its JSON-LD records. It is pure, and it sends no request. Thus it also reads a version at a time, or the stored JSON-LD of a document.",
      "params": [
        "records",
        "page"
      ],
      "input": {
        "type": "object",
        "properties": {
          "records": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {},
              "additionalProperties": {}
            }
          },
          "page": {
            "type": "string"
          }
        },
        "required": [
          "records",
          "page"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ProductRead"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "rankHoursLinks",
      "path": [
        "crawler",
        "rankHoursLinks"
      ],
      "description": "This function ranks the links of a page by the words of their text and path. The links to the hours or a menu come first. It keeps only the links on the site of `home`, and it leaves out the files (a PDF, an image) and the home page itself.",
      "params": [
        "links",
        "home"
      ],
      "input": {
        "type": "object",
        "properties": {
          "links": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/PageLink"
            }
          },
          "home": {
            "type": "string"
          }
        },
        "required": [
          "links",
          "home"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/PageLink"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "readAmount",
      "path": [
        "crawler",
        "readAmount"
      ],
      "description": "This function reads an amount as a shop writes it: `19.99`, `1,299.00`, `1.299,00`, `$19.99` or the number 19.99. The last separator is the decimal point, with one exception. One kind of separator, each followed by three digits, separates thousands: `1.299` is 1299. For a currency with three decimal digits, one point with three digits is the decimal point. A text with two numbers (a range), a negative amount or zero gives undefined.",
      "params": [
        "value",
        "currency"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {},
          "currency": {
            "type": "string"
          }
        },
        "required": [
          "value"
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
    },
    {
      "name": "readJson",
      "path": [
        "crawler",
        "readJson"
      ],
      "description": "This function reads a body as JSON, in the encoding that the response declares. A body that is not JSON (a page about maintenance, or a login page) throws an error that names the URL and the content type. In an extractor, the runtime then reports that error.",
      "params": [
        "body",
        "capture"
      ],
      "input": {
        "type": "object",
        "properties": {
          "body": {
            "type": "array",
            "items": {
              "type": "integer",
              "minimum": 0,
              "maximum": 255
            },
            "x-procedures-codec": "typed-array",
            "x-procedures-typed-array": "Uint8Array"
          },
          "capture": {
            "$ref": "#/$defs/RecipeCapture"
          }
        },
        "required": [
          "body",
          "capture"
        ],
        "additionalProperties": false
      },
      "output": {},
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "readPdf",
      "path": [
        "crawler",
        "readPdf"
      ],
      "params": [
        "bytes",
        "options"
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
          },
          "options": {
            "$ref": "#/$defs/PdfOptions"
          }
        },
        "required": [
          "bytes"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/PdfText"
      },
      "async": true,
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "readSitemap",
      "path": [
        "crawler",
        "readSitemap"
      ],
      "description": "This function reads a sitemap, a sitemap index, an RSS or Atom feed, or a text sitemap. The root element of the file tells its kind. The entries of a feed can have URLs relative to `base` (the URL of the file). The entries of a sitemap must have absolute URLs.",
      "params": [
        "text",
        "base",
        "limits"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string"
          },
          "base": {
            "type": "string"
          },
          "limits": {
            "$ref": "#/$defs/SitemapLimits"
          }
        },
        "required": [
          "text",
          "base"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/SitemapRead"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "unitVector",
      "path": [
        "crawler",
        "unitVector"
      ],
      "description": "This function gives a copy of a vector with a length of 1. A vector of zeros stays zeros. A value that is not finite throws a `RangeError`.",
      "params": [
        "vector"
      ],
      "input": {
        "type": "object",
        "properties": {
          "vector": {
            "type": "array",
            "items": {
              "type": "number"
            }
          }
        },
        "required": [
          "vector"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "number"
        },
        "x-procedures-codec": "typed-array",
        "x-procedures-typed-array": "Float32Array"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "venueReadingsOf",
      "path": [
        "crawler",
        "venueReadingsOf"
      ],
      "description": "This function reads the hours of one stored document, or of one version of it. It is pure, and it sends no request. Thus it also reads a version at a time (`versionAtTime`) or an archived copy.",
      "params": [
        "source",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "source": {
            "$ref": "#/$defs/VenueSource"
          },
          "options": {
            "type": "object",
            "properties": {
              "location": {
                "$ref": "#/$defs/VenueLocation"
              }
            }
          }
        },
        "required": [
          "source"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/VenueRead"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "verifySignature",
      "path": [
        "crawler",
        "verifySignature"
      ],
      "description": "This function verifies the Web Bot Auth signatures of a request with the keys of a directory. It applies RFC 9421 section 3.2 and the profile of the draft. The profile asks for the tag `web-bot-auth`, `created`, `expires` and `@authority`. It also asks for the member of `Signature-Agent`, and a key with the thumbprint of `keyid`. The tests use it, and an operator can check a setup with it. It sends no request.",
      "params": [
        "request",
        "directory",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "request": {
            "$ref": "#/$defs/SignedRequest"
          },
          "directory": {
            "$ref": "#/$defs/KeyDirectory"
          },
          "options": {
            "type": "object",
            "properties": {
              "now": {
                "type": "number"
              }
            }
          }
        },
        "required": [
          "request",
          "directory"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/SignatureCheck"
      },
      "effects": {
        "reads": [
          "clock"
        ],
        "writes": [],
        "idempotent": true
      }
    }
  ],
  "exempt": [
    {
      "name": "archiveExtractor",
      "reason": "overlay",
      "detail": "The result holds `Promise`. JSON cannot carry it."
    },
    {
      "name": "bodyEncoding",
      "reason": "overlay",
      "detail": "The procedure crawler.text.bodyEncoding covers it: the two entries export one function."
    },
    {
      "name": "browserMissing",
      "reason": "overlay",
      "detail": "It takes the function that loads the browser package, and it reads the files of the host."
    },
    {
      "name": "cacheKeyOf",
      "reason": "overlay",
      "detail": "The procedure crawler.urls.cacheKeyOf covers it: the two entries export one function."
    },
    {
      "name": "canonicalUrl",
      "reason": "overlay",
      "detail": "The procedure crawler.urls.canonicalUrl covers it: the two entries export one function."
    },
    {
      "name": "captureBody",
      "reason": "input-not-json",
      "detail": "runtime.crawler: an instance of the class Crawler"
    },
    {
      "name": "catchUpIndex",
      "reason": "input-not-json",
      "detail": "runtime.crawler: an instance of the class Crawler"
    },
    {
      "name": "changeCommand",
      "reason": "overlay",
      "detail": "It gives a function that starts a command of the host with a shell. Commands go through the procedures of @procedures/shell."
    },
    {
      "name": "compareHours",
      "reason": "overlay",
      "detail": "The procedure crawler.hours.compareHours covers it: the two entries export one function."
    },
    {
      "name": "crawlSite",
      "reason": "input-not-json",
      "detail": "runtime.crawler: an instance of the class Crawler"
    },
    {
      "name": "createHybridSearch",
      "reason": "input-not-json",
      "detail": "runtime.crawler: an instance of the class Crawler"
    },
    {
      "name": "createRuntime",
      "reason": "output-not-json",
      "detail": "hostState: an object with the method reserve"
    },
    {
      "name": "createWebBotAuthSigner",
      "reason": "input-not-json",
      "detail": "options.privateKey: an instance of the class KeyObject"
    },
    {
      "name": "decide",
      "reason": "overlay",
      "detail": "The procedure crawler.robots.decide covers it: the two entries export one function."
    },
    {
      "name": "decodeBody",
      "reason": "overlay",
      "detail": "The procedure crawler.text.decodeBody covers it: the two entries export one function."
    },
    {
      "name": "defineRecipe",
      "reason": "overlay",
      "detail": "It takes a recipe, and a recipe holds its function extract."
    },
    {
      "name": "describeWeek",
      "reason": "overlay",
      "detail": "The procedure crawler.hours.describeWeek covers it: the two entries export one function."
    },
    {
      "name": "diffDocument",
      "reason": "input-not-json",
      "detail": "runtime.crawler: an instance of the class Crawler"
    },
    {
      "name": "disagreements",
      "reason": "overlay",
      "detail": "The procedure crawler.hours.disagreements covers it: the two entries export one function."
    },
    {
      "name": "discoverSite",
      "reason": "input-not-json",
      "detail": "runtime.crawler: an instance of the class Crawler"
    },
    {
      "name": "egressLookup",
      "reason": "output-not-json",
      "detail": "the function that it gives: callback: (err: ErrnoException | null, address: string | LookupAddress[], family?: number | undefined) => void"
    },
    {
      "name": "exportWacz",
      "reason": "overlay",
      "detail": "It takes the store of the crawler, an object with methods, and it writes a file. The command line of the home does it."
    },
    {
      "name": "exportWarc",
      "reason": "overlay",
      "detail": "It takes the store of the crawler, an object with methods, and it writes a file. The command line of the home does it."
    },
    {
      "name": "extractDocument",
      "reason": "input-not-json",
      "detail": "runtime.crawler: an instance of the class Crawler"
    },
    {
      "name": "extractPage",
      "reason": "overlay",
      "detail": "The procedure crawler.html.extractPage covers it: the two entries export one function."
    },
    {
      "name": "fetchAndIndex",
      "reason": "input-not-json",
      "detail": "runtime.crawler: an instance of the class Crawler"
    },
    {
      "name": "fetchPage",
      "reason": "input-not-json",
      "detail": "runtime.crawler: an instance of the class Crawler"
    },
    {
      "name": "findDocuments",
      "reason": "input-not-json",
      "detail": "runtime.crawler: an instance of the class Crawler"
    },
    {
      "name": "fromCompact",
      "reason": "overlay",
      "detail": "The procedure crawler.hours.fromCompact covers it: the two entries export one function."
    },
    {
      "name": "fromSchemaOrg",
      "reason": "overlay",
      "detail": "The procedure crawler.hours.fromSchemaOrg covers it: the two entries export one function."
    },
    {
      "name": "fromText",
      "reason": "overlay",
      "detail": "The procedure crawler.hours.fromText covers it: the two entries export one function."
    },
    {
      "name": "keyDirectory",
      "reason": "input-not-json",
      "detail": "publicKeys: an instance of the class KeyObject"
    },
    {
      "name": "nextValidatorMemo",
      "reason": "overlay",
      "detail": "The procedure crawler.politeness.nextValidatorMemo covers it: the two entries export one function."
    },
    {
      "name": "ollamaEmbedder",
      "reason": "output-not-json",
      "detail": "an object with the method embed"
    },
    {
      "name": "openCrawler",
      "reason": "output-not-json",
      "detail": "an object with the method find"
    },
    {
      "name": "parseRobots",
      "reason": "overlay",
      "detail": "The procedure crawler.robots.parseRobots covers it: the two entries export one function."
    },
    {
      "name": "playwrightRenderer",
      "reason": "output-not-json",
      "detail": "an object with the method render"
    },
    {
      "name": "readDaemonState",
      "reason": "overlay",
      "detail": "It reads a file of the daemon. The daemon has its own commands."
    },
    {
      "name": "readDocument",
      "reason": "input-not-json",
      "detail": "runtime.crawler: an instance of the class Crawler"
    },
    {
      "name": "readProduct",
      "reason": "input-not-json",
      "detail": "target.crawler: an instance of the class Crawler"
    },
    {
      "name": "readVenue",
      "reason": "input-not-json",
      "detail": "target.crawler: an instance of the class Crawler"
    },
    {
      "name": "recordOverride",
      "reason": "input-not-json",
      "detail": "runtime.crawler: an instance of the class Crawler"
    },
    {
      "name": "registerRecipe",
      "reason": "overlay",
      "detail": "It changes the extractors of a runtime, an object with methods."
    },
    {
      "name": "reindex",
      "reason": "input-not-json",
      "detail": "runtime.crawler: an instance of the class Crawler"
    },
    {
      "name": "runRecipe",
      "reason": "input-not-json",
      "detail": "target.crawler: an instance of the class Crawler"
    },
    {
      "name": "runWatch",
      "reason": "input-not-json",
      "detail": "runtime.crawler: an instance of the class Crawler"
    },
    {
      "name": "scheduleWatches",
      "reason": "input-not-json",
      "detail": "watch: an object with the method add"
    },
    {
      "name": "siteOf",
      "reason": "overlay",
      "detail": "The procedure crawler.urls.siteOf covers it: the two entries export one function."
    },
    {
      "name": "startDaemon",
      "reason": "output-not-json",
      "detail": "crawler: an object with the method discover"
    },
    {
      "name": "toHoursWeek",
      "reason": "overlay",
      "detail": "The procedure crawler.hours.toHoursWeek covers it: the two entries export one function."
    },
    {
      "name": "transformersEmbedder",
      "reason": "output-not-json",
      "detail": "an object with the method embed"
    },
    {
      "name": "typesOf",
      "reason": "overlay",
      "detail": "The procedure crawler.html.typesOf covers it: the two entries export one function."
    },
    {
      "name": "verifyQuote",
      "reason": "input-not-json",
      "detail": "runtime.crawler: an instance of the class Crawler"
    },
    {
      "name": "versionAtTime",
      "reason": "input-not-json",
      "detail": "runtime.crawler: an instance of the class Crawler"
    }
  ],
  "others": {
    "classes": [
      "CaptureLog",
      "Crawler",
      "DocIndex",
      "EgressRefused",
      "Extractors",
      "FileBlobStore",
      "MemoryHostStateStore",
      "RenderRefused",
      "SqliteHostStateStore",
      "VectorStore",
      "WatchStore"
    ],
    "values": 37,
    "types": 242
  }
};
