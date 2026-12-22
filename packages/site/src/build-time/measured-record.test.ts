import assert from "node:assert/strict";
import { afterAll, beforeAll, describe, it } from "vitest";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { main, MEASURED_SCHEMA, mergeRecords, numberOfBenchResult, numbersOfCompileCache, numbersOfFolder, runOfEnvironment, type MeasuredRecord } from "../../scripts/measured-record.ts";

const COMMIT = "0123456789abcdef0123456789abcdef01234567";
const WORKFLOW = ".github/workflows/nightly.yml";
const ENV = { GITHUB_RUN_ID: "42", GITHUB_REPOSITORY: "owner/repo", GITHUB_SHA: COMMIT, GITHUB_WORKFLOW_REF: `owner/repo/${WORKFLOW}@refs/heads/main` };
const NOW = new Date("2026-11-08T21:50:00.123Z");

const result = (p50: unknown, samplesCount: unknown = 20) => ({ latency: { p50, samplesCount, mean: 99 }, context: { cpu: "test" } });

describe("measured-record", () => {
  let root: string;

  beforeAll(() => {
    root = mkdtempSync(join(tmpdir(), "measured-record-"));
    mkdirSync(join(root, "results"));
    writeFileSync(join(root, "results", "write-1000.json"), JSON.stringify(result(14.5)));
    writeFileSync(join(root, "results", "read-10000.json"), JSON.stringify(result(3.25, 64)));
    writeFileSync(join(root, "results", "notes.txt"), "not a result");
    mkdirSync(join(root, "empty"));
    mkdirSync(join(root, "pkg"));
    writeFileSync(join(root, "pkg", "package.json"), JSON.stringify({ name: "@scope/engine", version: "0.7.1" }));
  });

  afterAll(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it("gives the median latency of a result, and refuses a result with no median or no samples", () => {
    assert.deepEqual(numberOfBenchResult(result(14.5), "a.json"), { value: 14.5, unit: "ms", stat: "p50", samples: 20, source: "a.json" });
    assert.throws(() => numberOfBenchResult(result(undefined), "a.json"), /a.json: no latency.p50/);
    assert.throws(() => numberOfBenchResult(result(-1), "a.json"), /no latency.p50/);
    assert.throws(() => numberOfBenchResult(result(Number.NaN), "a.json"), /no latency.p50/);
    assert.throws(() => numberOfBenchResult(result(1, 0), "a.json"), /no latency.samplesCount/);
    assert.throws(() => numberOfBenchResult({}, "a.json"), /no latency.p50/);
  });

  it("gives the value of a result with the field measured, and refuses a unit that is not of its statistic", () => {
    assert.deepEqual(numberOfBenchResult({ measured: { value: 412, unit: "per-second", stat: "rate", samples: 2 } }, "a.json"), { value: 412, unit: "per-second", stat: "rate", samples: 2, source: "a.json" });
    assert.throws(() => numberOfBenchResult({ measured: { value: 412, unit: "ms", stat: "rate", samples: 2 } }, "a.json"), /the statistic rate has no unit ms/);
    assert.throws(() => numberOfBenchResult({ measured: { value: 1, unit: "ms", stat: "mean", samples: 2 } }, "a.json"), /the statistic mean has no unit/);
    assert.throws(() => numberOfBenchResult({ measured: { value: null, unit: "ms", stat: "p99", samples: 2 } }, "a.json"), /no measured.value/);
    assert.throws(() => numberOfBenchResult({ measured: { value: 1, unit: "ms", stat: "p99", samples: 0 } }, "a.json"), /no measured.samples/);
  });

  it("gives the times of one mark call from a record of the compile cache, and refuses a record with no such time", () => {
    const cache = { format: "compile-cache/1", repeats: 10, wall: { rows: [{ medianMs: { main: 1000, "main~aa": 1001, cold: 1170, warm: 750 } }] } };
    const numbers = numbersOfCompileCache("mark", cache, "c.json");
    assert.deepEqual(Object.entries(numbers).map(([key, { value, samples }]) => [key, value, samples]), [["mark.no-cache", 1000, 10], ["mark.first", 1170, 10], ["mark.warm", 750, 10]]);
    assert.throws(() => numbersOfCompileCache("mark", { ...cache, format: "other/1" }, "c.json"), /not compile-cache\/1/);
    assert.throws(() => numbersOfCompileCache("mark", { format: "compile-cache/1", repeats: 10 }, "c.json"), /with --mark/);
  });

  it("gives a key for each JSON file of a folder, and refuses a folder with no result", () => {
    const numbers = numbersOfFolder("sqlite", join(root, "results"));
    assert.deepEqual(Object.keys(numbers), ["sqlite.read-10000", "sqlite.write-1000"]);
    assert.equal(numbers["sqlite.write-1000"]?.value, 14.5);
    assert.equal(numbers["sqlite.read-10000"]?.samples, 64);
    assert.throws(() => numbersOfFolder("x", join(root, "empty")), /no result file/);
  });

  it("gives the run of GitHub Actions, and refuses a run with no full commit", () => {
    assert.deepEqual(runOfEnvironment(ENV, NOW), { id: "42", url: "https://github.com/owner/repo/actions/runs/42", date: "2026-11-08T21:50:00Z", commit: COMMIT, workflow: WORKFLOW });
    assert.throws(() => runOfEnvironment({}, NOW), /start the script in a workflow/);
    assert.throws(() => runOfEnvironment({ ...ENV, GITHUB_SHA: "0123abc" }, NOW), /not a full commit/);
    assert.throws(() => runOfEnvironment({ ...ENV, GITHUB_WORKFLOW_REF: undefined }, NOW), /names no workflow of owner\/repo/);
    assert.throws(() => runOfEnvironment({ ...ENV, GITHUB_WORKFLOW_REF: "other/repo/.github/workflows/x.yml@main" }, NOW), /names no workflow/);
  });

  it("joins the records of one run with the earliest date, and refuses two runs, two versions or one key twice", () => {
    const run = { id: "42", url: "u", date: "2026-11-08T22:00:00Z", commit: COMMIT, workflow: WORKFLOW };
    const a: MeasuredRecord = { schema: MEASURED_SCHEMA, run, engines: { e: "1.0.0" }, numbers: { "a.x": numberOfBenchResult(result(1), "x") } };
    const b: MeasuredRecord = { schema: MEASURED_SCHEMA, run: { ...run, date: "2026-11-08T21:00:00Z" }, engines: { e: "1.0.0", f: "2.0.0" }, numbers: { "b.y": numberOfBenchResult(result(2), "y") } };
    const merged = mergeRecords([a, b]);
    assert.equal(merged.run.date, "2026-11-08T21:00:00Z");
    assert.deepEqual(merged.engines, { e: "1.0.0", f: "2.0.0" });
    assert.deepEqual(Object.keys(merged.numbers), ["a.x", "b.y"]);
    assert.throws(() => mergeRecords([a, { ...b, run: { ...b.run, id: "43" } }]), /the runs 42 and 43/);
    assert.throws(() => mergeRecords([a, { ...b, engines: { e: "1.1.0" } }]), /e has the versions 1.0.0 and 1.1.0/);
    assert.throws(() => mergeRecords([a, a]), /the key a.x is in two records/);
    assert.throws(() => mergeRecords([]), /no record/);
  });

  it("writes a record from the command line, and merges two records", () => {
    const out = join(root, "a.json");
    main(["--out", out, "--bench", `sqlite=${join(root, "results")}`, "--engine", `@scope/engine=${join(root, "pkg")}`], ENV, NOW);
    const record = JSON.parse(readFileSync(out, "utf8")) as MeasuredRecord;
    assert.equal(record.schema, MEASURED_SCHEMA);
    assert.deepEqual(record.engines, { "@scope/engine": "0.7.1" });
    assert.equal(Object.keys(record.numbers).length, 2);

    const other = join(root, "b.json");
    writeFileSync(other, JSON.stringify({ ...record, numbers: { "mark.call": record.numbers["sqlite.write-1000"] } }));
    const merged = main(["--out", join(root, "m.json"), "--merge", out, other], ENV, NOW);
    assert.deepEqual(Object.keys(merged.numbers), ["sqlite.read-10000", "sqlite.write-1000", "mark.call"]);
  });

  it("joins a results folder and a compile cache record, and refuses one key from two results", () => {
    writeFileSync(join(root, "cache.json"), JSON.stringify({ format: "compile-cache/1", repeats: 4, wall: { rows: [{ medianMs: { main: 3, cold: 4, warm: 2 } }] } }));
    const args = ["--out", join(root, "c.json"), "--bench", `sqlite=${join(root, "results")}`, "--compile-cache", `mark=${join(root, "cache.json")}`];
    assert.deepEqual(Object.keys(main(args, ENV, NOW).numbers), ["sqlite.read-10000", "sqlite.write-1000", "mark.no-cache", "mark.first", "mark.warm"]);
    assert.throws(() => main([...args, "--bench", `sqlite=${join(root, "results")}`], ENV, NOW), /two results give the key sqlite.read-10000/);
  });

  it("reads the form --flag=value as the form --flag value, and the output after the files of --merge", () => {
    const bench = `sqlite=${join(root, "results")}`;
    const engine = `@scope/engine=${join(root, "pkg")}`;
    const words = main(["--out", join(root, "words.json"), "--bench", bench, "--engine", engine], ENV, NOW);
    const equals = main([`--out=${join(root, "equals.json")}`, `--bench=${bench}`, `--engine=${engine}`], ENV, NOW);
    assert.deepEqual(equals, words);
    assert.deepEqual(JSON.parse(readFileSync(join(root, "equals.json"), "utf8")), words);
    assert.deepEqual(main(["--merge", join(root, "words.json"), "--out", join(root, "last.json")], ENV, NOW), words);
  });

  it("refuses an unknown flag, and a file without --merge", () => {
    assert.throws(() => main(["--out", join(root, "x.json"), "--benhc", "a=b"], ENV, NOW), /'--benhc'/);
    assert.throws(() => main(["--out", join(root, "x.json"), "a.json"], ENV, NOW), /only --merge takes files, not "a.json"/);
  });

  it("refuses a command line with no output, no bench, a bad pair or a wrong package", () => {
    assert.throws(() => main(["--bench", "a=b"], ENV, NOW), /--out <file> is necessary/);
    assert.throws(() => main(["--out", join(root, "x.json")], ENV, NOW), /at least one --bench/);
    assert.throws(() => main(["--out", join(root, "x.json"), "--bench", "nofolder"], ENV, NOW), /--bench needs <name>=<value>/);
    assert.throws(() => main(["--out", join(root, "x.json"), "--bench", `s=${join(root, "results")}`, "--engine", `@other/name=${join(root, "pkg")}`], ENV, NOW), /is not the package @other\/name/);
    writeFileSync(join(root, "bad.json"), JSON.stringify({ schema: "other/1" }));
    assert.throws(() => main(["--out", join(root, "x.json"), "--merge", join(root, "bad.json")], ENV, NOW), /the schema is not measured\/1/);
  });
});
