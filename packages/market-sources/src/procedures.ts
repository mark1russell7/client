/**
 * The hand-written procedures of `@procedures/market-sources`: `market.sources.azurePrices`,
 * `market.sources.plans` and `market.sources.blsAverages`. Each one reads a public service that
 * needs no key, with the client of the home. The home makes a client from a transport and a pace,
 * and these are functions. Here the module gives them, and the input is data.
 *
 * The clients with a key (Best Buy, Digi-Key, eBay and Kroger) have no procedure, because a key is not
 * an input of a procedure.
 */

import {
  AZURE_FILTER_FIELDS,
  AZURE_PAGE_LIMIT,
  AZURE_TERMS,
  BLS_SERIES_LIMIT,
  BLS_STAPLES,
  BLS_STATEMENT,
  BLS_TERMS,
  createAzureClient,
  createBlsClient,
  createPlanClient,
  LINODE_PLANS,
  PLAN_PAGE_LIMIT,
  VULTR_PLANS,
  type AzureFilter,
} from "@mark1russell7/market-sources";
import { SpanKind, SpanStatusCode, trace } from "@opentelemetry/api";
import { createProcedure, type AnyProcedure, type ProcedureContext } from "@procedures/client";
import { fetchTransport, isQuotaError, type FetchLike, type Pace, type Transport } from "polite-crawler/api";
import { HostScheduler, realClock } from "polite-crawler/politeness";
import * as z from "zod";

/** The name of the package in its spans, and the User-Agent of its transport. */
const NAME = "@procedures/market-sources";

/** The settings of the host for the procedures that use the network. */
export interface MarketSourcesOptions {
  /** This function sends the requests. The default is the global `fetch`. */
  readonly fetch?: FetchLike | undefined;
  /**
   * The pace of the requests: one request in progress for each host, and a rest between two requests. The
   * default is one pace for the process. The quota of BLS counts in one gate for each pace.
   */
  readonly pace?: Pace | undefined;
}

let processPace: Pace | undefined;

/** This function gives the pace of the process, on the real clock. The first call makes it. */
function defaultPace(): Pace {
  processPace ??= { scheduler: new HostScheduler(realClock, 4), now: () => realClock.now() };
  return processPace;
}

/**
 * This function gives a transport with a client span for each request. The span has the path of the
 * address and not its query, because the query holds the input of the call.
 */
function tracedTransport(transport: Transport): Transport {
  return async (exchange, signal) => {
    const { hostname, pathname } = new URL(exchange.url);
    const attributes = { "http.request.method": exchange.method, "server.address": hostname };
    return trace.getTracer(NAME).startActiveSpan(`${exchange.method} ${pathname}`, { kind: SpanKind.CLIENT, attributes }, async (span) => {
      try {
        const reply = await transport(exchange, signal);
        span.setAttribute("http.response.status_code", reply.status);
        if (reply.status >= 400) {
          span.setAttribute("error.type", String(reply.status));
          span.setStatus({ code: SpanStatusCode.ERROR });
        }
        return reply;
      } catch (error) {
        span.setAttribute("error.type", error instanceof Error ? error.name : "_OTHER");
        span.setStatus({ code: SpanStatusCode.ERROR });
        throw error;
      } finally {
        span.end();
      }
    });
  };
}

const NETWORK_READ = { reads: ["network"], writes: [] };

const request = {
  userAgent: z
    .string()
    .min(3)
    .max(300)
    .regex(/^[\x21-\x7e]([\x20-\x7e]*[\x21-\x7e])?$/, "The User-Agent has a character that is not printable ASCII, or a space at an end")
    .describe("The User-Agent that names your application and a contact."),
  timeoutMs: z.number().int().positive().max(120_000).default(30_000).describe("The time limit of one request, in milliseconds."),
};
type RequestInput = { readonly userAgent: string; readonly timeoutMs: number };

const quantity = z.object({ value: z.number().describe("The number."), unit: z.string().describe("The unit, for example USD/h.") });
const notes = z.array(z.string()).optional().describe("The values that the parser skipped, each with its reason.");
const outcome = {
  ok: z.boolean().describe("True when the source gave an answer in its documented shape."),
  problems: z.array(z.string()).optional().describe("The reasons of a refusal, when ok is false."),
};
const terms = z
  .looseObject({ source: z.string().describe("The name of the source."), clause: z.string().optional().describe("The text or the summary of the clause.") })
  .describe("The terms of the source: how long a copy can stay, and what a user can do with the data.");
const observations = z
  .array(
    z.object({
      offer: z.looseObject({}).describe("The offer: its seller, its location, its term and its specifications."),
      reading: z.looseObject({}).describe("The price of each meter of the offer at the time of the read."),
    }),
  )
  .optional()
  .describe("The offers with their prices, as market.meteredCost takes them.");

const AzurePricesInputSchema = z.object({
  filter: z
    .partialRecord(z.enum(AZURE_FILTER_FIELDS), z.string().min(1).max(200))
    .refine((filter) => Object.keys(filter).length > 0, "The filter has no field")
    .describe("The value of each field. The service compares each value with its case."),
  pages: z.number().int().min(1).max(AZURE_PAGE_LIMIT).default(1).describe("The most pages of the read. A page has 1,000 prices at most."),
  currency: z
    .string()
    .regex(/^[A-Z]{3}$/)
    .optional()
    .describe("The currency of the prices, for example EUR. The default is US dollars."),
  ...request,
});

const AzurePricesOutputSchema = z.object({
  ...outcome,
  observations,
  notes,
  next: z.string().nullable().optional().describe("The address of the next page, or null after the last page."),
  terms,
});

/** The providers whose plan list needs no key. The input names a provider, so a caller cannot give a host. */
const PROVIDERS = { linode: LINODE_PLANS, vultr: VULTR_PLANS } as const;

const PlansInputSchema = z.object({
  provider: z.enum(["linode", "vultr"]).describe("The provider of the plans."),
  pages: z.number().int().min(1).max(PLAN_PAGE_LIMIT).default(PLAN_PAGE_LIMIT).describe("The most pages of each list. A longer list gives a refusal, because a part of a list gives wrong regions."),
  ...request,
});

const PlansOutputSchema = z.object({ ...outcome, observations, notes, terms });

const BlsAveragesInputSchema = z.object({
  series: z
    .array(
      z.object({
        series: z.string().describe("The id of the series, for example APU0000701312."),
        item: z.string().min(1).describe("The item, as BLS names it."),
        area: z.string().min(1).describe("The area, as BLS names it."),
        unit: z.string().min(1).describe("The unit of the item, for example lb."),
      }),
    )
    .min(1)
    .max(BLS_SERIES_LIMIT)
    .optional()
    .describe("The series to read. The default is a list of dry staples."),
  years: z.object({ start: z.number().int(), end: z.number().int() }).optional().describe("The first and the last year. The default is the last three years."),
  ...request,
});

const BlsAveragesOutputSchema = z.object({
  ...outcome,
  prices: z
    .array(
      z.looseObject({
        id: z.string().describe("The id of the price: the source, the series and the month."),
        item: z.string().describe("The item."),
        area: z.string().describe("The area."),
        period: z.string().describe("The month, for example 2026-10."),
        price: quantity.describe("The price for each unit of the item."),
      }),
    )
    .optional()
    .describe("The average price of each series and month."),
  notes,
  retryAt: z.string().optional().describe("The time from which the daily quota permits a query again."),
  statement: z.string().describe("The statement that a user of the data shows with it."),
  terms,
});

/** This function gives a result of the home as an output of a procedure. The lists of the home are read-only, and the types of the schemas are not. */
const outputOf = <T>(value: object): T => value as T;

/**
 * This function gives the hand-written procedures with the settings of a host. Without options, the
 * procedures use the global `fetch` and the pace of the process.
 */
export function createMarketSourcesProcedures(options: MarketSourcesOptions = {}): readonly AnyProcedure[] {
  /** The transport and the pace of one call. */
  const connect = ({ userAgent, timeoutMs }: RequestInput): { transport: Transport; pace: Pace } => ({
    transport: tracedTransport(fetchTransport({ userAgent, timeoutMs, fetch: options.fetch })),
    pace: options.pace ?? defaultPace(),
  });

  const azurePrices: AnyProcedure = createProcedure()
    .path(["market", "sources", "azurePrices"])
    .input(AzurePricesInputSchema)
    .output(AzurePricesOutputSchema)
    .meta({ description: "Read the prices of the cloud services of Azure from its public price service, with a filter", output: "json", effects: NETWORK_READ })
    .handler(async (input: z.infer<typeof AzurePricesInputSchema>, ctx?: ProcedureContext) => {
      const { filter, pages, currency } = input;
      const result = await createAzureClient(connect(input)).prices(filter as AzureFilter, { pages, currency }, ctx?.signal);
      return outputOf<z.infer<typeof AzurePricesOutputSchema>>({ ...result, terms: AZURE_TERMS });
    })
    .build();

  const plans: AnyProcedure = createProcedure()
    .path(["market", "sources", "plans"])
    .input(PlansInputSchema)
    .output(PlansOutputSchema)
    .meta({ description: "Read the plans of a cloud provider with the price of each region from its public list", output: "json", effects: NETWORK_READ })
    .handler(async (input: z.infer<typeof PlansInputSchema>, ctx?: ProcedureContext) => {
      const provider = PROVIDERS[input.provider];
      const result = await createPlanClient(connect(input)).plans(provider, { pages: input.pages }, ctx?.signal);
      const read = result.ok ? { ok: true, observations: result.observations, notes: result.notes } : result;
      return outputOf<z.infer<typeof PlansOutputSchema>>({ ...read, terms: provider.terms });
    })
    .build();

  const blsAverages: AnyProcedure = createProcedure()
    .path(["market", "sources", "blsAverages"])
    .input(BlsAveragesInputSchema)
    .output(BlsAveragesOutputSchema)
    .meta({ description: "Read the average consumer prices of food items from the US Bureau of Labor Statistics", output: "json", effects: NETWORK_READ })
    .handler(async (input: z.infer<typeof BlsAveragesInputSchema>, ctx?: ProcedureContext) => {
      const source = { statement: BLS_STATEMENT, terms: BLS_TERMS };
      try {
        const result = await createBlsClient(connect(input)).averages(input.series ?? BLS_STAPLES, input.years, ctx?.signal);
        return outputOf<z.infer<typeof BlsAveragesOutputSchema>>(result.ok ? { ...result, ...source } : { ok: false, problems: result.problems, ...source });
      } catch (error) {
        // The gate sent nothing. The caller gets the time of the next query as data
        if (isQuotaError(error)) return outputOf<z.infer<typeof BlsAveragesOutputSchema>>({ ok: false, problems: [error.message], retryAt: new Date(error.resetAt).toISOString(), ...source });
        throw error;
      }
    })
    .build();

  return [azurePrices, plans, blsAverages];
}

/** The hand-written procedures with the global `fetch` and the pace of the process. */
export const handWrittenProcedures: readonly AnyProcedure[] = createMarketSourcesProcedures();
