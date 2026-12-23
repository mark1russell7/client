/**
 * The contract tests of the S3 adapter: on a bucket in memory with each kind of provider, and on a real server. Set
 * `S3_TEST_ENDPOINT`, `S3_TEST_ACCESS_KEY` and `S3_TEST_SECRET_KEY` for a free server, for example the Versity S3 Gateway.
 * Without them, the tests of the real server do not start. No test uses a paid account.
 */

import { randomBytes } from "node:crypto";
import { payloadHash, signSigV4 } from "polite-crawler/api";
import { beforeAll, describe, expect, it } from "vitest";
import { tableOf } from "../../test/capability-table.js";
import { fakeBucket } from "../../test/fake-s3.js";
import { followsModel } from "../../test/key-records.js";
import { describeAdapterContract } from "../testing/index.js";
import { s3Records } from "./index-records.js";
import { S3_PROVIDERS, s3Adapter, type S3ProviderName, type S3StoreFetch } from "./index.js";

let ahead = 0;
const pass = async (ms: number): Promise<void> => void (ahead += ms);
const now = (): number => Date.now() + ahead;

const FAKE = { endpoint: "https://s3.example.test", bucket: "store", region: "test-1", credentials: { accessKeyId: "id", secretAccessKey: "secret" } };
const KINDS: readonly (readonly [provider: S3ProviderName, column: string])[] = [["aws", "S3"], ["r2", "S3"], ["b2", "S3, no preconditions"]];
for (const [provider, column] of KINDS) {
  describeAdapterContract(
    `s3Adapter on a bucket in memory with the rules of ${S3_PROVIDERS[provider].title}`,
    { create: () => s3Adapter({ ...FAKE, provider, fetch: fakeBucket({ ignoresPreconditions: provider === "b2" }).fetch, now }), pass, table: tableOf(column) },
    { describe, it },
  );
}

const endpoint = process.env["S3_TEST_ENDPOINT"] ?? "";
const REAL = {
  endpoint,
  bucket: "datastore-contract",
  region: "us-east-1",
  credentials: { accessKeyId: process.env["S3_TEST_ACCESS_KEY"] ?? "", secretAccessKey: process.env["S3_TEST_SECRET_KEY"] ?? "" },
};
const own = describe.runIf(endpoint !== "");
const newPrefix = (): string => `run-${randomBytes(6).toString("hex")}`;

own("a real server", () => {
  beforeAll(async () => {
    const { url, headers } = await signSigV4({ method: "PUT", url: `${endpoint}/${REAL.bucket}`, headers: {}, payloadHash: await payloadHash(""), credentials: REAL.credentials, region: REAL.region, service: "s3", time: Date.now() });
    // The status 409 tells that a different test made the bucket.
    expect([200, 409]).toContain((await fetch(url, { method: "PUT", headers })).status);
  });

  describeAdapterContract(
    "s3Adapter on a real server",
    { create: () => s3Adapter({ ...REAL, provider: "versitygw", prefix: newPrefix(), now }), pass, table: tableOf("S3") },
    { describe, it: (name, body) => it(name, { timeout: 30_000 }, body as () => Promise<void>) },
  );

  it("gives the answers of the model", { timeout: 120_000 }, async () => {
    const place = { root: `${endpoint}/${REAL.bucket}`, region: REAL.region, credentials: REAL.credentials, fetch: fetch as unknown as S3StoreFetch, provider: S3_PROVIDERS.versitygw };
    await followsModel(() => ({ records: s3Records({ ...place, start: `${newPrefix()}/` }) }), { runs: 15, expiry: false });
  });
});
