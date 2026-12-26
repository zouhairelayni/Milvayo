# Milvayo functional and operation-cost runners

From the existing Termux project (no downloaded source archive required):

```bash
cd ~/Milvayo
bash mtest.sh
bash moctest.sh
```

Both scripts are independent Node entry points, adapted to the uploaded RIVNA launcher architecture. They use Node already required by Milvayo; no Python or npm dependency was added.

## Functional runner (mtest)

- Default: recursively discovered app/planner tests via npm test, existing legacy cloud emulator suite, and dedicated Spark Auth/Firestore emulator suite.
- `bash mtest.sh --skip-cloud`: app/planner only (emulator-gated tests report skips).
- `bash mtest.sh --spark-only`: only Spark emulator tests.
- `bash mtest.sh --legacy-only`: only legacy cloud emulator tests.
- `node scripts/qa-evidence.cjs --skip-cloud`: old entry point delegates to the same runner.
- Port checks fail closed if expected loopback ports are occupied; stop only the intended emulator yourself or use another session. The runner never kills unrelated processes, reuses an existing emulator or imports persisted emulator data.
- The Spark phase starts only Auth and Firestore for demo-milvayo-spark with firebase.spark.json and enables MILVAYO_SPARK_EMULATORS=1 inside the child. Legacy tests still use the explicitly demo-only legacy project and local Functions/RTDB/Storage/Hosting emulator components, preserving existing regression coverage; these are not Spark deployment requirements.
- Reports have independently labeled results per suite rather than misleading sums across overlapping app and legacy suites. Full execution requires Node, all project dependencies, compatible Firebase CLI and Java; ZIP delivery requires zip.
- Evidence: qa-evidence/functional/<timestamp>/ and matching sibling ZIP. Includes EVIDENCE.md, report.json, test inventory, full phase logs and source fingerprint.

## Operation-cost runner (moctest)

```bash
bash moctest.sh                    # Offline, 10 samples per scenario
bash moctest.sh --samples 30
bash moctest.sh --emulator         # Additionally run actual pilot against disposable Spark emulators
bash moctest.sh --baseline /path/to/accepted-budget.json
```

Offline mode invokes actual Spark transport and Auth controller code with injected deterministic SDK doubles; it counts reads, write attempts, committed writes, deletes, transaction callback executions, retries, listener callbacks/documents/changes and application-level UTF-8 JSON payload bytes. It also measures elapsed median/p95/p99 on this machine. These are not billed operations, network throughput or production latency. Auth mock operations are counted separately, with payload sizes unavailable. Emulator mode adds the Firestore SDK against isolated verified test identity and rule-enforced demo data, including real SDK-call counts and local elapsed time. No production endpoint or billing API is used. The test identity bypasses real Auth signup for cost-only Firestore scenarios; mtest tests the real Auth emulator workflow.

Budget comparison: scripts/moc-baseline.json contains provisional upper limits by mode and operation. An exceedance, missing offline scenario, unrecognized scenario, missing expected emulator scenario when that mode yielded results, or invalid threshold fails the cost test. The runner never rewrites a baseline; copy/review a new file and pass it explicitly if accepting a change. Offline payload checks are fixture-specific; emulator budgets gate SDK operation counts, not unstable payload/latency distributions. Latency is reported but not gated until you select calibrated hardware and thresholds.

Scenario models for 100, 1,000 and 100,000 daily active users use the existing Spark estimator and clearly specified assumptions. These estimate dependent security-rule reads, fan-out and monthly payload proxy, not measured network traffic or production capacity. Actual Firestore billing, index entry reads, security-rule cache behavior, auth quotas, TCP/TLS bytes and network reconnect behavior require separate evidence; a listener callback or application JSON payload is not a billable read or wire byte. Current pilot has no supported Canvas, deletion, invitation-acceptance or full synchronization implementation; those are explicitly unsupported rather than reported as zero-cost verified workflows.

Evidence: qa-evidence/operation-cost/<timestamp>/ and matching sibling ZIP. Contains EVIDENCE.md, report.json, samples.json, source fingerprint and optional emulator log.

## Exit status and safety

0 = all selected suites/gates passed and evidence ZIP written; 1 = test or budget failure (or ZIP error); 2 = blocked/request error (unless another selected phase failed, in which case 1). Intentional suite exclusions are SKIPPED; emulator unavailable is BLOCKED, not a pass. Partial reports are retained. The runners never deploy, install dependencies, extract source archives, or modify app data. Review logs before sharing. These runners do not establish physical device acceptance.

## Reproduce the Termux baseline

From the project root, run the three commands in sequence so MTEST and emulator MOCTEST can use their loopback ports without contention.

```bash
bash mtest.sh
bash moctest.sh
bash moctest.sh --emulator
```

The runners use the current checkout and leave timestamped reports and ZIPs under `qa-evidence/`. The [Termux checkpoint report](../qa/spark-foundation/TERMUX-BASELINE.md) records the tested tool versions, exact phase counts and measurement limits. To roll back a runner source change, restore only its files from a known-good local snapshot. Preserve dependencies, environment configuration and user data.
