/**
 * Twilio Sync (https://www.twilio.com/docs/sync/api) as pure functions: the services, the maps and the items of
 * a map. A request builder gives the URL, the method, the headers and the body of one call. An extractor reads the
 * HTTP status, the headers and the body text of the response into a typed result. Neither function sends a request:
 * `callTwilio` of `./twilio` sends one request through the fetch of the caller.
 *
 * This entry imports no Node built-in, so a browser can also use it.
 *
 * A request holds the credentials in its `authorization` header. Do not log a request or its headers.
 */

import {
  FORM,
  date,
  failure,
  some,
  sort,
  text,
  twilioRequestOf,
  type Body,
  type TwilioCredentials,
  type TwilioFailure,
  type TwilioRequest,
  type TwilioResponse,
} from "./twilio-common.js";

/** The base of the REST API of Twilio Sync. */
export const TWILIO_SYNC_API = "https://sync.twilio.com/v1";

/** The most entries in one page of a list of Sync. */
export const TWILIO_SYNC_PAGE_SIZE = 100;

/** The form of the SID of a Sync service: `IS` and 32 hexadecimal digits. */
export const TWILIO_SYNC_SERVICE_SID: RegExp = /^IS[0-9a-fA-F]{32}$/;

/** One Sync service of a list. */
export interface TwilioSyncService {
  readonly sid: string;
  readonly friendlyName?: string;
  readonly uniqueName?: string;
}

/** One item of a Sync map. */
export interface TwilioSyncMapItem {
  readonly key: string;
  /** The JSON object of the item. */
  readonly data: unknown;
  /** The time that the item expires, in milliseconds. An item with no TTL does not have it. */
  readonly expiresAt?: number;
}

/** One page of a list of Sync: its entries and the address of the next page. */
export interface TwilioSyncPage<Item> {
  readonly ok: true;
  readonly items: readonly Item[];
  /** The address of the next page. The last page does not have it. */
  readonly nextPageUrl?: string;
}

/** The answer of a read of one Sync map: the map exists, or it does not (HTTP 404). */
export type TwilioSyncMapRead = { readonly ok: true; readonly exists: boolean };

function get(credentials: TwilioCredentials, url: string): TwilioRequest {
  return twilioRequestOf(credentials, "GET", url);
}

function post(credentials: TwilioCredentials, url: string, fields: Readonly<Record<string, string>>): TwilioRequest {
  return twilioRequestOf(credentials, "POST", url, { type: FORM, text: new URLSearchParams(fields).toString() });
}

// A path part of an address, for example a SID or a unique name.
const part = (value: string): string => encodeURIComponent(value);

/** This function gives the request that reads one page of the Sync services of the account. */
export function twilioSyncServiceListRequest(credentials: TwilioCredentials): TwilioRequest {
  return get(credentials, `${TWILIO_SYNC_API}/Services?PageSize=${TWILIO_SYNC_PAGE_SIZE}`);
}

/**
 * This function gives the request that makes one Sync service with a friendly name. The documents of Twilio give the unique
 * name of a service as a field that the REST API does not set. Thus the friendly name finds the service.
 */
export function twilioSyncServiceRequest(credentials: TwilioCredentials, friendlyName: string): TwilioRequest {
  return post(credentials, `${TWILIO_SYNC_API}/Services`, { FriendlyName: friendlyName });
}

/** This function gives the request that reads one Sync map, by its SID or its unique name. */
export function twilioSyncMapFetchRequest(credentials: TwilioCredentials, service: string, map: string): TwilioRequest {
  return get(credentials, `${TWILIO_SYNC_API}/Services/${part(service)}/Maps/${part(map)}`);
}

/** This function gives the request that makes one Sync map with a unique name. The map has no TTL. */
export function twilioSyncMapRequest(credentials: TwilioCredentials, service: string, uniqueName: string): TwilioRequest {
  return post(credentials, `${TWILIO_SYNC_API}/Services/${part(service)}/Maps`, { UniqueName: uniqueName });
}

/** This function gives the request that reads the first page of the items of a Sync map, in the order of their keys. */
export function twilioSyncMapItemListRequest(credentials: TwilioCredentials, service: string, map: string): TwilioRequest {
  return get(credentials, `${TWILIO_SYNC_API}/Services/${part(service)}/Maps/${part(map)}/Items?PageSize=${TWILIO_SYNC_PAGE_SIZE}`);
}

/**
 * This function gives the request that reads the next page of a list of Sync, from the `nextPageUrl` of a page.
 *
 * @throws Error when the address is not in the API of `TWILIO_SYNC_API`. Thus the credentials go to no other host.
 */
export function twilioSyncNextPageRequest(credentials: TwilioCredentials, nextPageUrl: string): TwilioRequest {
  const url = new URL(nextPageUrl);
  const base = new URL(TWILIO_SYNC_API);
  if (url.protocol !== base.protocol || url.host !== base.host || !url.pathname.startsWith(`${base.pathname}/`)) throw new Error("The next page of the list is not an address of the API of Twilio Sync.");
  return get(credentials, url.href);
}

/** This function gives the JSON object of a value, or an empty object. */
const fieldsOf = (value: unknown): Body => (typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Body) : {});

/** This function gives the failure of an answer with HTTP 2xx that does not have the form of the documents. */
const malformed = (response: TwilioResponse, what: string): TwilioFailure => failure("server", response, undefined, `The answer of Twilio Sync has no ${what}.`);

function pageOf<Item>(body: Body, key: string, item: (value: unknown) => Item | undefined): TwilioSyncPage<Item> | undefined {
  const list = body[key];
  if (!Array.isArray(list)) return undefined;
  const next = text(fieldsOf(body["meta"])["next_page_url"]);
  const items = list.flatMap((value: unknown) => {
    const read = item(value);
    return read === undefined ? [] : [read];
  });
  return next === undefined ? { ok: true, items } : { ok: true, items, nextPageUrl: next };
}

/** This function reads one page of `twilioSyncServiceListRequest`. It does not throw. A service with no SID is not in the page. */
export function extractTwilioSyncServices(response: TwilioResponse): TwilioSyncPage<TwilioSyncService> | TwilioFailure {
  const sorting = sort(response);
  if (!sorting.ok) return sorting;
  const page = pageOf(sorting.body, "services", (value): TwilioSyncService | undefined => {
    const fields = fieldsOf(value);
    const sid = text(fields["sid"]);
    if (sid === undefined) return undefined;
    return { sid, ...some("friendlyName", text(fields["friendly_name"])), ...some("uniqueName", text(fields["unique_name"])) };
  });
  return page ?? malformed(response, "list of services");
}

/** This function reads the answer of `twilioSyncServiceRequest`: the new service. It does not throw. */
export function extractTwilioSyncService(response: TwilioResponse): ({ readonly ok: true } & TwilioSyncService) | TwilioFailure {
  const sorting = sort(response);
  if (!sorting.ok) return sorting;
  const sid = text(sorting.body["sid"]);
  return sid === undefined ? malformed(response, "SID of the service") : { ok: true, sid };
}

/** This function reads the answer of `twilioSyncMapFetchRequest`. A map that does not exist (HTTP 404) is not a failure. It does not throw. */
export function extractTwilioSyncMap(response: TwilioResponse): TwilioSyncMapRead | TwilioFailure {
  if (response.status === 404) return { ok: true, exists: false };
  const sorting = sort(response);
  return sorting.ok ? { ok: true, exists: true } : sorting;
}

/** This function reads the answer of `twilioSyncMapRequest`. A map with the same unique name (HTTP 409) is a success. It does not throw. */
export function extractTwilioSyncMapMade(response: TwilioResponse): TwilioSyncMapRead | TwilioFailure {
  if (response.status === 409) return { ok: true, exists: true };
  const sorting = sort(response);
  return sorting.ok ? { ok: true, exists: true } : sorting;
}

/**
 * This function reads one page of `twilioSyncMapItemListRequest` or of its next page. It does not throw.
 *
 * - A map that does not exist (HTTP 404) gives an empty last page.
 * - An item with no key is not in the page.
 */
export function extractTwilioSyncMapItems(response: TwilioResponse): TwilioSyncPage<TwilioSyncMapItem> | TwilioFailure {
  if (response.status === 404) return { ok: true, items: [] };
  const sorting = sort(response);
  if (!sorting.ok) return sorting;
  const page = pageOf(sorting.body, "items", (value): TwilioSyncMapItem | undefined => {
    const fields = fieldsOf(value);
    const key = text(fields["key"]);
    if (key === undefined) return undefined;
    return { key, data: fields["data"], ...some("expiresAt", date(fields["date_expires"])) };
  });
  return page ?? malformed(response, "list of items");
}
