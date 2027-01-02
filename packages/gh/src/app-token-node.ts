/**
 * The JWT of a GitHub App, signed on Node with the private key of the App (RS256).
 *
 * - GitHub accepts a JWT that ends at most 10 minutes after its issue time. The issue time is 60 seconds in the past,
 *   so a clock that is a little fast still gives a good JWT.
 * - The issuer is the client id of the App (GitHub recommends it) or the id of the App.
 * - The key is input data. This module does not read a file and does not keep the key.
 */

import { createPrivateKey, sign, type KeyObject } from "node:crypto";

/** The longest life of a JWT of an App, in seconds (the limit of GitHub). */
export const APP_JWT_MAX_SECONDS = 600;

/** The input of `signAppJwt`. */
export interface AppJwtInput {
  /** This text is the client id of the App, for example `Iv23li...` or `Iv1.0123...`, or the id of the App. */
  readonly issuer: string;
  /** This text is the private key of the App in PEM form. */
  readonly privateKeyPem: string;
  /** This time is the time of the signature, in milliseconds since 1970. */
  readonly nowMs: number;
  /** This count is the life of the JWT after the time of the signature, in seconds. From 1 to 540. The default is 540. */
  readonly lifetimeSeconds?: number | undefined;
}

/** The claims of a JWT of an App. */
export interface AppJwtClaims {
  /** This number is the issue time, in seconds since 1970: 60 seconds before the time of the signature. */
  readonly iat: number;
  /** This number is the end, in seconds since 1970. */
  readonly exp: number;
  /** This text is the issuer. */
  readonly iss: string;
}

/** The issue time is 60 seconds in the past, as GitHub recommends. */
const BACKDATE_SECONDS = 60;
/** An issuer: a client id or the id of an App. The client id of an older App starts with `Iv1.`, and a later client id has no dot. */
const ISSUER = /^(?:Iv1\.)?[A-Za-z0-9]{1,64}$/;

/**
 * This function gives the claims of a JWT of an App.
 *
 * @param input - The issuer, the time and the life
 * @throws RangeError when the issuer is not valid, when the time is not a finite number, or when the life is not from 1 to 540 seconds
 */
export function appJwtClaims(input: Omit<AppJwtInput, "privateKeyPem">): AppJwtClaims {
  if (!ISSUER.test(input.issuer)) throw new RangeError("The issuer is not a client id or an id of an App.");
  if (!Number.isFinite(input.nowMs)) throw new RangeError("The time of the signature is not a finite number.");
  const life = input.lifetimeSeconds ?? APP_JWT_MAX_SECONDS - BACKDATE_SECONDS;
  if (!Number.isInteger(life) || life < 1 || life + BACKDATE_SECONDS > APP_JWT_MAX_SECONDS) {
    throw new RangeError(`The life of the JWT is not a whole number from 1 to ${String(APP_JWT_MAX_SECONDS - BACKDATE_SECONDS)} seconds.`);
  }
  const now = Math.floor(input.nowMs / 1000);
  return { iat: now - BACKDATE_SECONDS, exp: now + life, iss: input.issuer };
}

/**
 * This function signs a JWT of an App with RS256.
 *
 * @param input - The issuer, the private key, the time and the life
 * @throws RangeError when the claims are not valid, or when the key is not an RSA private key
 */
export function signAppJwt(input: AppJwtInput): string {
  const claims = appJwtClaims(input);
  let key: KeyObject;
  try {
    key = createPrivateKey(input.privateKeyPem);
  } catch {
    throw new RangeError("The private key of the App is not a key in PEM form.");
  }
  if (key.asymmetricKeyType !== "rsa") throw new RangeError("The private key of the App is not an RSA key.");
  const part = (value: unknown): string => Buffer.from(JSON.stringify(value), "utf8").toString("base64url");
  const input64 = `${part({ alg: "RS256", typ: "JWT" })}.${part(claims)}`;
  return `${input64}.${sign("sha256", Buffer.from(input64, "utf8"), key).toString("base64url")}`;
}
