# The work of the core calls (2026-12)

Four cases of `packages/client/bench/core.bench.ts` are slower than on 2026-10-16. This record names the commit that caused each slower case, the repair of the largest cause, and the reason to keep each other cause.

## The question

The paired run [41398355108](https://github.com/mark1russell7/client/actions/runs/41398355108) compares the base `3c520ff7` with the head `e7f18066`. It gives these ratios of the time:

| Case | Ratio |
| --- | --- |
| `exec-chain-50` | 5.10 |
| `exec-one-call` | 3.73 |
| `hydrate-200-refs` | 2.96 |
| `exec-map-100` | 1.74 |

## The method

A time needs many paired runs for each commit. A count of function calls needs one run, and it has no noise. `packages/client/bench/call-work-arm.ts` counts the function calls of one call with the precise coverage of V8. Two runs of one tree give the same count.

The arm ran on each first-parent commit of `main` that changes `packages/client/src`, from `3c520ff7` to 2026-12-29. These are 203 trees. All trees used the dependencies of 2026-12-29. Thus the count does not show a cost that came from an old version of a dependency.

A count is not a time. The table gives the count of each cause, and the paired run that measured its time, where one exists.

## The causes

The numbers are function calls for one call of the case.

| Commit | `exec-one-call` | `exec-chain-50` | `exec-map-100` | `hydrate-200-refs` | Cause |
| --- | --- | --- | --- | --- | --- |
| `3c520ff7` (base) | 88 | 5,918 | 10,782 | 10,229 | |
| `6d02cc1f` ([#134](https://github.com/mark1russell7/client/pull/134)) | 205 | 16,692 | 15,796 | 31,930 | A program runs on the kernel of `@mark1russell7/coeval` |
| `581360fe` ([#211](https://github.com/mark1russell7/client/pull/211)) | 227 | 17,814 | 17,523 | 31,930 | Each path segment gets an escape |
| `e7f18066` (head) | 227 | 17,814 | 17,523 | 31,930 | No other cause up to the head |
| `f6887c18` ([#1035](https://github.com/mark1russell7/client/pull/1035)) | 230 | 19,821 | 17,728 | 31,930 | Each step has a span |
| `333fc00a` ([#1069](https://github.com/mark1russell7/client/pull/1069)) | 250 | 19,841 | 17,748 | 31,930 | A batch of pull requests. The root call makes 20 more calls |
| `20898a90` ([#1088](https://github.com/mark1russell7/client/pull/1088)) | 258 | 20,299 | 18,656 | 31,930 | A batch of pull requests. Each step makes approximately 9 more calls |
| `main` on 2026-12-29 | 262 | 20,503 | 19,060 | 31,930 | |
| With the repair | 264 | 16,636 | 16,411 | 12,047 | A value with references only has a fill plan |

Each other commit changes a count by 5 % or less.

The proof of the time:

- **`6d02cc1f`.** The paired run [41400502071](https://github.com/mark1russell7/client/actions/runs/41400502071) gives it this share of the slower time: 101 % of `hydrate-200-refs`, 89 % of `exec-chain-50`, 77 % of `exec-one-call` and 36 % of `exec-map-100`.
- **`6d02cc1f..87753b85`.** The paired run [41540764837](https://github.com/mark1russell7/client/actions/runs/41540764837) gives this range 61 % of `exec-map-100`. The range has `581360fe` and the raise of `@mark1russell7/coeval` from 0.5 to 0.7. The count finds only `581360fe` (+11 % calls), so the rest can be in the raise. The count does not show an old version of a dependency.
- **`581360fe`.** It is the only commit of the range `4f800ded..9659afd5` that changes a count. The paired run of this range did not start, so this cause has a count and no time.

## The repair

Each reference of a value was a document of the kernel. The kernel compiled each one, made a part for it, and ran it. A reference needs none of these steps, because it starts no call.

With the repair, the desugarer records a fill plan for a value that holds only references and literals. `hydrateInput()` and the runner of a call read each reference with the resolver of the kernel, and put its value in a copy. A value with a call in it runs on the kernel, as before.

| Case | Calls before | Calls after | Change | Bytes before | Bytes after |
| --- | --- | --- | --- | --- | --- |
| `hydrate-200-refs` | 31,930 | 12,047 | -62 % | 2,404 kB | 791 kB |
| `exec-chain-50` | 20,503 | 16,636 | -19 % | 1,453 kB | 1,102 kB |
| `exec-map-100` | 19,060 | 16,411 | -14 % | 1,596 kB | 1,310 kB |
| `exec-one-call` | 262 | 264 | +1 % | 28 kB | 28 kB |

`packages/client/bench/call-work.test.ts` holds the counts. `program.plan.property.test.ts` compares the fill plans with the kernel, for values, errors, calls and the identity of objects.

The ratio of the time after the repair needs a paired run of `paired-bench.yml`. This record does not have that number.

## The bytes of a step of a chain

This part measures the bytes on a real host, with the heap mode of `scripts/server-request.ts`. The number is the bytes of a call of `chain-200` minus the bytes of a call of `chain-1`, divided by 199 steps. Each case had a fresh process with Node.js 26.15.0, on one computer that is not a CI runner. The heap mode divides the bytes into parts, and each byte is in one part. The numbers before are from one run. Each number after is the median of ten runs, so the parts add up only approximately.

| Part | Bytes a step before | Share | Bytes a step after | Share |
| --- | --- | --- | --- | --- |
| The compile of the document | 2,817 | 8.3 % | 0 | 0.0 % |
| The input of a step and its references | 2,266 | 6.6 % | 1,652 | 8.3 % |
| The run of the kernel | 2,228 | 6.5 % | 1,870 | 9.4 % |
| The loop of the chain | 3,015 | 8.8 % | 1,945 | 9.8 % |
| The call of the procedure | 3,908 | 11.5 % | 2,031 | 10.2 % |
| The validation | 625 | 1.8 % | 648 | 3.3 % |
| The context | 4,213 | 12.4 % | 2,884 | 14.5 % |
| The spans and the metrics | 10,143 | 29.8 % | 6,324 | 31.8 % |
| The scope | 4,399 | 12.9 % | 2,282 | 11.5 % |
| The other work of the host | 471 | 1.4 % | 248 | 1.2 % |
| All | 34,084 | 100 % | 19,916 | 100 % |

- **The compile.** The kernel compiled a new document for each chain. With the repair, all the chains whose steps are calls share one document, and the plan cache of coeval holds its plan. The cache holds one entry for each machine. The data of a chain is in the context of its run.
- **The spans and the call.** The metrics interceptor made a hidden span for each call. With the repair, it makes none. An asynchronous function that only passes a promise on keeps a frame on the heap, so a nested call has fewer of these layers.
- **The context.** A step copied the map of the OpenTelemetry context three times. With the repair, a step adds a link to the context below it.

The excess of a call of `chain-200` was 6,782,791 bytes before. After the repair, ten runs gave 3,925,639 to 3,975,687 bytes, with a median of 3,963,320 bytes. The limit is 4,000,000 bytes, so the margin is small. A run of `server-request.yml` on a CI runner is still necessary.

The largest rest is in other packages: the spans of the OpenTelemetry SDK, the effect records of coeval, and the scopes of `@mark1russell7/service`.

`bench/chain-step-heap.test.ts` holds the bytes of a step in a new process, with the optimizing compilers off. Its numbers are higher than the numbers of a host. Ten runs on that computer gave 30,517 to 30,666 bytes a step. The limit is 32,200 bytes. Without the shared plan, a step has 35,028 bytes or more.

## The causes that stay

- **The kernel (`6d02cc1f`), without its references.** One kernel gives the runs, the replay, the limits and the errors of each program. The rest of the cost is the compile and the run of each call document. A cut of it is a change of `@mark1russell7/coeval`. `exec-one-call` makes 176 more calls than on the base, and it has no reference, so the repair does not help it.
- **The escape of path segments (`581360fe`).** It is a correctness rule: a segment with a dot must not come back as two segments. [#381](https://github.com/mark1russell7/client/pull/381) and [#411](https://github.com/mark1russell7/client/pull/411) made it cheaper. In the run [42447608266](https://github.com/mark1russell7/client/actions/runs/42447608266), one `chain-200` call takes 32.5 µs in `segmentsToTopic`, against 189 µs before.
- **The step spans (`f6887c18`).** They give the trace of each step. They cost 40 function calls for each step.
