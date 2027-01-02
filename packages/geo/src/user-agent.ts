/** The schema of the User-Agent of each procedure that uses the network. */

import { z } from "zod";

/** A bad User-Agent fails at the input. At the `fetch`, it is a failed request, and the pace counts it against the host for all the callers. */
export const userAgent: z.ZodString = z
  .string()
  .min(3)
  .max(300)
  .regex(/^[\x20-\x7e]+$/, "The User-Agent has a character that is not printable ASCII")
  .describe("The User-Agent that names your application and a contact. The policies of the public servers require it");
