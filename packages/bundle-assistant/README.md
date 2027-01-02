# @procedures/bundle-assistant

[![npm](https://img.shields.io/npm/v/@procedures/bundle-assistant?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/bundle-assistant)

The opt-in tools of the personal assistant for an MCP host. The bundle has the procedures of `@procedures/ics`, `@procedures/mail`, `@procedures/geo`, `@procedures/weather` and `@procedures/exif`.

## Use

The dev-tools server of `@procedures/mcp-dev-tools` loads the bundles of `MCP_BUNDLES`. Add this bundle to the default bundle:

```sh
MCP_BUNDLES=@procedures/bundle-mcp,@procedures/bundle-assistant mark mcp
```

## The tools

| Tool | What it does |
|---|---|
| `ics.parse`, `ics.occurrences` | They read a calendar file and its repeated events. They are pure. |
| `ics.write` | It writes a calendar file from events. It is pure. |
| `mail.parse` | It reads the headers and the text of a message. It is pure. |
| `geo.geocode`, `geo.route`, `geo.soilAtPoint`, `geo.elevation`, `geo.solarAtPoint` | They read one public service each. `geo.soilAtPoint` sends a POST that only reads, and only to Soil Data Access. |
| `geo.distanceKm`, `geo.geohash` | They give the distance between two points and the geohash of a point. They are pure. |
| `geo.distance` | It gives the same distance as `geo.distanceKm` with `radiusKm: 6371`. It is deprecated: use `geo.distanceKm`. |
| 74 generated `geo` procedures | The functions of `@mark1russell7/geo` with a description for each field, for example `geo.areaSquareMeters`, `geo.sunPosition` and `geo.viewshed`. They are pure. |
| `weather.forecast` | It reads one public service. |
| `exif.read` | It reads the date and the place of a photo on the host. |

The rule reads the manifest of each entry of `geo`. A generated procedure of `geo` is a tool only when each field of its input, and each field of an object output, has a description. The model reads these descriptions to call a tool, and the home gives them in its doc comments. `proceduresWithoutText()` of `@procedures/compiler` gives the other procedures, and `mcpExclude` keeps them out. When the home gives the text of each field of a procedure, the procedure becomes a tool.

The dev-tools server sends the requests of `geo.geocode`, `geo.route`, `geo.osmFeatures`, `geo.arcgisFeatures`, `geo.ogcFeatures`, `weather.forecast` and `ics.fetch` through the default host policy of `@procedures/http`. The policy refuses a `baseUrl` or a feed on a loopback, private or link-local address.

- `weather.forecast` uses the policy in each registry.
- The export `mcpHostModules` gives `geo` and `ics` with the policy. The `fetch` of `geo` also takes the POST of `geo.soilAtPoint`, and only for the host `sdmdataaccess.sc.egov.usda.gov` (the option `readOnlyPost` of `createHostFetch()`). The dev-tools server gives them to `createRegistry()` before the bundle, so they replace the default modules.
- The bundle keeps the default modules of `geo` and `ics`. Thus `mark` and the site load the bundle next to the packages `geo` and `ics`.

Another host does the same:

```ts
import bundleAssistantModule, { mcpHostModules } from "@procedures/bundle-assistant/module";

const registry = createRegistry(...mcpHostModules, bundleAssistantModule);
```

These procedures are not tools:

- `ics.fetch` fetches any URL, so a tool call can carry data out in the URL.
- `geo.arcgisFeatures` and `geo.ogcFeatures` read a layer of any host, for the same reason.
- `geo.osmFeatures` can give megabytes of features for one box. That is too large for a tool result.
- `mail.headers` reads a private mailbox.
- `geo.pointLocator` and `geo.regionSimplifier` have a field with no description. The bundle has them, so a call in process can use them.
- `notify.send`, `restic.run` and `tailscale.run` are not in the bundle. The first one posts to any topic of a public server, and the others run destructive commands.

A test pins the list of tools: 93 tools. Each tool changes nothing. Each tool adds approximately 386 tokens to the tool list of a session that lists each tool. The search listing of the MCP server does not have this cost.
