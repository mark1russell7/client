/**
 * The schemas that two or more procedures share: a point, the User-Agent, the URL of a service and a time limit.
 */

import * as z from "zod";

export const latitude: z.ZodNumber = z.number().min(-90).max(90).describe("The latitude of the point, in degrees (WGS84)");
export const longitude: z.ZodNumber = z.number().min(-180).max(180).describe("The longitude of the point, in degrees (WGS84)");

/** A point on the map, in degrees. */
export const point: z.ZodObject<{ lat: z.ZodNumber; lon: z.ZodNumber }> = z.object({ lat: z.number().min(-90).max(90), lon: z.number().min(-180).max(180) });

export const userAgent: z.ZodString = z
  .string()
  .min(3)
  .max(300)
  .regex(/^[\x20-\x7e]+$/, "The User-Agent has a character that is not printable ASCII")
  .describe("The User-Agent that names your application and a contact. The policies of the public servers require it");

/** The URL of a server, a layer or a collection that the caller gives: only HTTP and HTTPS. */
export const httpUrl: z.ZodURL = z.url({ protocol: /^https?$/, error: "The URL is not an HTTP or HTTPS URL" });

/** A time limit of a request, with its default in the text. */
export const requestTimeout = (defaultMs: number, what = "the request"): z.ZodOptional<z.ZodNumber> =>
  z.number().int().positive().max(120_000).optional().describe(`The time limit of ${what}, in milliseconds (default: ${defaultMs})`);
