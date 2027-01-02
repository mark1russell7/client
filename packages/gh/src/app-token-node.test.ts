/**
 * These tests examine the JWT of a GitHub App: its claims, its RS256 signature and the refusals of a bad input.
 */

import { generateKeyPairSync, verify } from "node:crypto";
import { describe, expect, it } from "vitest";
import { APP_JWT_MAX_SECONDS, appJwtClaims, signAppJwt } from "./app-token-node.js";

const rsa = generateKeyPairSync("rsa", { modulusLength: 2048 });
const privateKeyPem = rsa.privateKey.export({ type: "pkcs8", format: "pem" }).toString();
const nowMs = Date.parse("2026-12-07T02:30:00.900Z");
const now = Math.floor(nowMs / 1000);

const decode = (part: string): unknown => JSON.parse(Buffer.from(part, "base64url").toString("utf8"));

describe("appJwtClaims", () => {
  it("puts the issue time 60 seconds in the past and the end 540 seconds ahead by default", () => {
    expect(appJwtClaims({ issuer: "Iv23liTest", nowMs })).toEqual({ iat: now - 60, exp: now + 540, iss: "Iv23liTest" });
    expect(appJwtClaims({ issuer: "123", nowMs, lifetimeSeconds: 60 })).toEqual({ iat: now - 60, exp: now + 60, iss: "123" });
  });

  it("keeps the whole life of the JWT within the limit of GitHub", () => {
    const claims = appJwtClaims({ issuer: "1", nowMs, lifetimeSeconds: APP_JWT_MAX_SECONDS - 60 });
    expect(claims.exp - claims.iat).toBe(APP_JWT_MAX_SECONDS);
    expect(() => appJwtClaims({ issuer: "1", nowMs, lifetimeSeconds: APP_JWT_MAX_SECONDS - 59 })).toThrow(/from 1 to 540/);
    for (const lifetimeSeconds of [0, -1, 1.5, Number.NaN]) expect(() => appJwtClaims({ issuer: "1", nowMs, lifetimeSeconds })).toThrow(RangeError);
  });

  it("takes the client id of an older App, which has one dot after `Iv1`", () => {
    expect(appJwtClaims({ issuer: "Iv1.0123456789abcdef", nowMs }).iss).toBe("Iv1.0123456789abcdef");
    for (const issuer of ["Iv1.", "Iv1.a.b", "Iv2.a", ".a"]) expect(() => appJwtClaims({ issuer, nowMs })).toThrow(/issuer/);
  });

  it("refuses a bad issuer and a time that is not finite", () => {
    for (const issuer of ["", "a b", "a.b", "x".repeat(65)]) expect(() => appJwtClaims({ issuer, nowMs })).toThrow(/issuer/);
    expect(() => appJwtClaims({ issuer: "1", nowMs: Number.POSITIVE_INFINITY })).toThrow(/finite/);
  });
});

describe("signAppJwt", () => {
  it("gives a JWT with the RS256 header, the claims and a signature that the public key verifies", () => {
    const jwt = signAppJwt({ issuer: "Iv23liTest", privateKeyPem, nowMs });
    const [header, payload, signature] = jwt.split(".") as [string, string, string];
    expect(jwt.split(".")).toHaveLength(3);
    expect(decode(header)).toEqual({ alg: "RS256", typ: "JWT" });
    expect(decode(payload)).toEqual({ iat: now - 60, exp: now + 540, iss: "Iv23liTest" });
    expect(/^[A-Za-z0-9_-]+$/.test(signature)).toBe(true);
    expect(verify("sha256", Buffer.from(`${header}.${payload}`), rsa.publicKey, Buffer.from(signature, "base64url"))).toBe(true);
    expect(verify("sha256", Buffer.from(`${header}.${payload}x`), rsa.publicKey, Buffer.from(signature, "base64url"))).toBe(false);
  });

  it("refuses a text that is not a key, and a key that is not RSA, without the key in the message", () => {
    expect(() => signAppJwt({ issuer: "1", privateKeyPem: "secret-not-a-key", nowMs })).toThrow(/not a key in PEM form/);
    try {
      signAppJwt({ issuer: "1", privateKeyPem: "secret-not-a-key", nowMs });
    } catch (error) {
      expect(String(error)).not.toContain("secret-not-a-key");
    }
    const ec = generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey.export({ type: "pkcs8", format: "pem" }).toString();
    expect(() => signAppJwt({ issuer: "1", privateKeyPem: ec, nowMs })).toThrow(/not an RSA key/);
  });
});
