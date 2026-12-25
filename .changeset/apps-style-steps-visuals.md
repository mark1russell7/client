---
"@procedures/apps": patch
---

An app has a style and instructions, and a host gets its next steps and its visuals.

- The `app/1` manifest has two new optional fields: `theme` and `instructions`. The check, the changes and the diff know them. A manifest with neither field stays the same.
- `themeTokens` joins the custom properties that a host gives to the choices of a theme.
- `nextSteps` gives two or three changes that a person can ask an agent for, with no call of a model.
- `@procedures/apps/visuals` has the bar chart, the line chart and the table as records of the catalog of splay.
