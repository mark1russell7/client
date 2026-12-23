/** The telemetry of `weather.forecast` with a fake fetch: no position of a person goes into it. */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";
import { createWeatherModule } from "./module.js";

/** A text of the caller that no telemetry can hold */
const SECRET = "zq-private";

/** A made-up answer of the forecast service for one day */
const answer = {
  timezone: "Europe/Berlin",
  daily_units: { temperature_2m_max: "°C", wind_speed_10m_max: "km/h" },
  daily: { time: ["2026-10-16"], temperature_2m_max: [14], temperature_2m_min: [6], precipitation_probability_max: [20], wind_speed_10m_max: [11], weather_code: [3] },
};

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "@procedures/weather",
    registry: createRegistry(createWeatherModule({ fetch: async () => ({ ok: true, status: 200, json: async () => answer }) })),
    capture: captureTelemetry(),
    cases: [
      { path: ["weather", "forecast"], input: { lat: 12.3456, lon: 65.4321 }, secret: "12.3456" },
      { path: ["weather", "forecast"], input: { lat: SECRET, lon: 1 }, error: "VALIDATION_ERROR", secret: SECRET },
    ],
  },
);
