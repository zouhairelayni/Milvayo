# Run the Spark foundation candidate on Termux

This is an isolated prototype, not the migrated app. Do not deploy its rules or import actual workspace data. No billing link is required.

1. Extract the candidate ZIP into a disposable folder. Compare against your real ~/Milvayo work branch before applying changes; preserve signing credentials, local data and installed dependencies.
2. With the project's dependencies and existing Firebase CLI installed, run:

```bash
node --test tests/cloud/spark-pilot.test.cjs tests/app/folder-structure.test.cjs
npm test
```

3. In a separate terminal, start ONLY the separate local Firestore emulator:

```bash
firebase emulators:start --only firestore --project demo-milvayo-spark --config firebase.spark.json
```

4. Once ready, execute the dedicated rules test:

```bash
MILVAYO_SPARK_EMULATORS=1 node --test tests/cloud/spark-pilot.emulator.test.cjs
```

This test clears the isolated emulator database. Never point it at a real project. Port 8189 is separate from the existing v4 emulator. If already used, stop or explicitly reconfigure the disposable test only. Do not deploy. Save actual logs, including errors, and report the results before merging or adding production cloud config. Stop emulator with Ctrl+C in its own session. Version identity must be reconciled before release.
