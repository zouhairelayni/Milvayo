# Milvayo workflow: how we work (read fully before the first task)

Owner: **Elay**, not a developer. Plain words, short copy-paste commands, no jargon without a one-line explanation. Account name: "Agent Z on the app projects". Never write app code without the real code attached (the zip). Written 2026-11-26 for a chat that knows nothing about the earlier ones.

## 1. Hard rules (from Elay's account preferences + repo `AGENTS.md`)
1. **Never edit** `.env`, `package.json`, `package-lock.json` (also off limits in practice), `app.json`. **Never install packages** (the sandbox has no network for pip/npm anyway): give Elay the exact line (`npx expo install <name>` or an npm line) and say which package you did NOT use.
2. Elay bumps the version himself in `package.json`, `package-lock.json`, `app.json`, `src/cloud/server/package.json`. You only write the new version in `summary.md`, `docs/changelog/CHANGELOG.md` and the file names. The newest `## x.y.z` entry of CHANGELOG is the build label that `qa-evidence` prints.
3. **One feature per version, no batches** (his rule since the 0.8.27 QA). After each version deliver, then wait for his test feedback; handle test feedback first.
4. Anything about deletion, overwriting, security rules or data safety needs his explicit approval before building (unless it is on the approved roadmap).
5. Work follows `AGENTS.md`: first line of every code file is its path comment (`// /src/...`), tests in `tests/<group>/*.test.cjs`, folder structure rules, one cumulative changelog `docs/changelog/CHANGELOG.md`, QA files in `docs/qa`, no extra installer scripts in the zip. Git: Elay works on branch `work` himself; you never commit, push, merge or deploy.
6. Honest labels only: **Planner-tested** (sandbox, in-memory fake database, two people), **Server-tested** (his emulator run), **Flow-tested** (two real clients), **Owner device-verified**. Never write "works" when only the sandbox ran. UI screen code cannot run in the sandbox (JSX): say **Not run**.
7. Greeting rule: if his first message in a chat is only a greeting, reply exactly: "Hello Elay, I'm your coding assistant Agent R. What are we working on today? 1) Updating your apps) Fixing a bug 3) A new project" and do not search memory or read files until he answers. (If he pastes the "first message" from the handoff, skip this.)
8. Security: `credentials.json` (Android keystore details) stays out of every zip and attachment.
9. Never store keys, tokens, passwords or user data anywhere (memory, docs, tests).

## 2. The loop for every version (copy this)
1. Read `summary.md`, then MemoryRelay (section 3), then only the files the task needs. Do not reread the old chat.
2. Make a task list (TaskCreate) with a last step "check the work". Tell Elay in one sentence what you are about to do.
3. **Before editing**, snapshot the previous version so `package.sh` can diff later (section 6).
4. Build: server/model rules first, then planner/UI. Tests for success, failure, edge cases, and a two-person scenario.
5. Run the cloud tests and the app tests in the sandbox (section 5); compare failures with the baseline. **No new failure allowed.**
6. Update docs: `CHANGELOG.md` (new top entry), `docs/qa/cloud-v4/SUPPORT-MATRIX.md`, `FIX-PLAN-0.8.28.md` (status table), `CHECKLIST-<V>.md` (new, short, plain words, what Elay should see on two devices), `summary.md` (version, done, in progress, next, files changed, open issues; **under one page**; keep older versions as one line each, trim the oldest).
7. Package (section 6) and send with SendUserFile, in this order: `summary.md`, `Milvayo-v<V>-changed-files.zip`, `Milvayo-v<V>.zip`, `CHECKLIST-<V>.md`. Reply in 3-6 plain lines: what changed, evidence label with sandbox numbers, what he must do (run mtest), one next step. No recap of steps.
8. Save 1-3 durable decisions to MemoryRelay (section 3). Update outdated entries instead of adding copies.
9. Wait for his evidence zip / feedback. Read the evidence (`EVIDENCE.md`, counts, build fingerprint) and tell him pass/fail in one line, then start the next version.
If the sandbox dies: restore from the latest `summary.md` and zip in the artifacts/attachments; never rebuild from the chat.
When the chat gets long, ask him to move to a new chat with `summary.md` + the latest zip (+ these handoff files).

## 3. MemoryRelay (the only shared memory; keep no project facts in your own memory)
- The MemoryRelay MCP must be connected (tools `search`, `get_memory`, `remember`, `update_memory`, `forget`, `select_skills`; load them with ToolSearch if deferred). Call `select_skills` with his request word for word first and follow only what it returns.
- **Once per chat**, after he describes the task: search "topic index", "security", "rules" (limit 10). For each task, search every topic word the task touches (limit 5, run the searches together, don't wait to be asked) and tell him in one line what you searched and the result counts. Use 1-2 word queries (all words must match). Results are cut at ~300 characters: never rewrite an entry from a cut-off result, ask him (open it with `get_memory` first).
- Trust the code over memory. Fix outdated entries with `update_memory`, never save copies. Merge or delete entries only after he confirms.
- At the end of a feature: save 1-3 new durable decisions (under 500 characters each). Add any new topic word to the "topic index" entry (it exists; only touch it after he agrees about "milvayo").
- **Tag convention (his correction, 2026-11-25):** tags = `milvayo` + 2-4 words naming the subject (e.g. `milvayo`, `project settings`, `firestore indexes`). NO `rivna`, NO version numbers, NO generic words such as `cloud` or `decision` (tags give context about the subject). Version, feature, languages, stack go in the colored typed metadata labels: app `Milvayo`; platforms `android`, `web`; languages `["JavaScript"]` (React Native is a framework, not a language); stack `["Expo","React Native","Firebase"]`; plus `feature` and `version`. His saved account preference still says "tags start with rivna": that is outdated; he can edit it in Claude settings. Follow this section.
- Entry format: **bold specific title**, then `- *Label:* fact` bullets, commands in fenced ```bash blocks. Never secrets.

## 4. How Elay tests (his side)
- He runs, in Termux: `debian`, then `bash /mnt/mtest.sh`. The script finds the newest `Milvayo-v*.zip`, unzips it over `/mnt/Milvayo` **keeping his own `.env`, `package.json`, `app.json`**, runs `node scripts/qa-evidence.cjs` (`--skip-cloud` skips the emulator part) and writes `qa-evidence/<date>.zip` (`EVIDENCE.md` with levels, app/cloud counts and the build fingerprint, `app-tests.log`, `cloud-tests.log`, `project-files.txt`). He sends that zip back.
- So the **zip name must be `Milvayo-v<V>.zip`** and must unzip to the project root.
- The emulator suites (rules, presence, storage) run only on his phone; the sandbox cannot run them. Ports (e.g. 4400) must be free; no other agent running emulators.
- Real two-device testing is deferred until he says "all development builds are done". Then he uses `CHECKLIST-0.8.40.md` to `-0.8.50.md` and `FINAL-QA-CHECKLIST-0.8.28-to-0.8.39.md`.
- Evidence history (app passed/failed, cloud passed/failed): 0.8.41 1310/0, 413/0; 0.8.42 1316/0, 419/0; 0.8.43 1319/0, 422/0; 0.8.44 1323/0, 426/0; 0.8.45 1328/0, 431/0; 0.8.46 1340/0, 443/0. Expect 0.8.47 and later to add about 5-12 app and 5-12 cloud tests each. His numbers include tests the sandbox cannot run (babel/react missing here).

## 5. Sandbox setup and tests (everything you need; nothing else exists in a new sandbox)
The sandbox has Node, `zip`, `bash`. **No `node_modules`, no network for installs.** Unzip the project to `/home/claude/work/code`. Use the scratchpad directory your system prompt gives as `$SP`.

Create the test-only stand-in for the missing `js-sha256` package (outside the project, never in the zip):
```bash
SP=<your scratchpad dir>; mkdir -p $SP/shims/js-sha256
cat > $SP/shims/js-sha256/index.js <<'EOF'
const c=require('crypto');
const h=(m)=>c.createHash('sha256').update(typeof m==='string'?m:Buffer.from(m)).digest('hex');
const sha256=h;sha256.hex=h;sha256.sha256=h;
sha256.create=()=>{const x=c.createHash('sha256');const o={update(m){x.update(typeof m==='string'?m:Buffer.from(m));return o;},hex(){return x.digest('hex');},digest(){return [...x.digest()];},toString(){return o.hex();}};return o;};
module.exports=sha256;module.exports.default=sha256;
EOF
```
Run (from the project root):
```bash
NODE_PATH=$SP/shims node --test --test-reporter=tap tests/cloud/*.test.cjs > $SP/cloud.tap 2>&1; grep -E "^# (tests|pass|fail)" $SP/cloud.tap
grep -E "^not ok" $SP/cloud.tap | sed 's/^not ok [0-9]* - //' | sort > $SP/cloud.fail
NODE_PATH=$SP/shims node tests/run-all.cjs > $SP/app.out 2>&1; grep -E "^# (tests|pass|fail)" $SP/app.out
grep -E "^not ok" $SP/app.out | sed 's/^not ok [0-9]* - //' | sort > $SP/app.names
```
**Baseline at 0.8.61 (untouched code):** cloud 414 tests, 385 pass, 13 fail, 16 skipped; app 1196 tests, 1103 pass, 76 fail, 17 skipped, 16 skipped. (0.8.53 was cloud 400/372/13, app 1090 pass/76/16; 0.8.52 was cloud 397/369/13, app 1179/1087/76/16; 0.8.51 was cloud 394/366/13, app 1176/1084/76/16; 0.8.50 was cloud 392/364/13, app 1174/1082/76/16; 0.8.49 was cloud 386/358/13, app 1168/1076/76/16; 0.8.48 was cloud 381/353/13, app 1163/1071/76/16; 0.8.47 was cloud 371/343/13, app 1153/1061/76/16.) The failures are all environment (missing `@babel/core`, `react`, `fflate`, emulator, etc.), not code. Before you change anything, **run both once and keep `cloud.fail`/`app.names` as your own baseline**, then diff after the change (`diff base.fail new.fail` must be empty; only the pass count may grow). The 13 cloud failures are the presence/rules tests, named:
- a crash or lost connection removes the entry through the database disconnect hook; reconnecting registers it again and republishes
- a denied listener is reported as an empty room instead of an error
- a disconnected or hidden screen never writes
- a hidden screen removes my entry and stays silent; a visible screen publishes again
- a state change is published in place: same session entry, no new listeners, no teardown
- expired entries disappear by local time only, and the screen is told only when something changed
- heartbeat: slow, only when due, always inside the rule limit; nothing is written while idle in between
- incomplete numeric custom input retains correction text instead of sending NaN
- leaving cleans up everything: entry, disconnect hook, three listeners, and the shared clock listener only after the last session
- one change reaches listeners as one small event for that person only (no whole-room snapshot)
- people on one resource see each other through per-person child events, at the per-resource path
- resource keys are 22 URL-safe characters, stable, and distinct for distinct resources (including IDs with forbidden database characters)
- simulated payment signatures are verified and bounded without contacting a provider
The app baseline has the same names plus: "GitHub workflow builds signed ARM64 APK locally, without EAS cloud", "a clean Git package includes the native icon adapter and its plugin, excluding generated native folders", "retained page mounts without frame timers, reuses content identity and never replays its skeleton", and about 60 whole test files that cannot load (their error is `Cannot find module '@babel/core'` and similar).
Also check by eye that your new files start with the path comment (`tests/app/folder-structure.test.cjs` checks it, if it can run), and `node --check <file>` every `.cjs`/`.js` you touch (JSX files cannot be checked this way: say Not run).

Test harness facts: `tests/helpers/cloud-fake.cjs` is an in-memory Firestore that runs the **real server code** (transactions serialized, rows in a Map keyed by full path `orgs/org/workspaces/main/records/<key>`). `tests/cloud/two-user-scenario.test.cjs` has helpers `harness`, `person`, `settle`, `assertSettled`, `gedit/gcloud/gall/gview/pedit/pview/boardsOf`, `h.advance/h.pump`, `h.x.grant`, seats push: copy an existing test of the same shape. `tests/cloud/support-contract.test.cjs` is a table of expected outcomes ("sent: <action>" / "not shared yet"). Other files: `v4-writes.test.cjs`, `not-shared-yet.test.cjs`, `session-v4.test.cjs`. Fixtures: `src/cloud/tools/fixtures.cjs` (`generate`). No `setTimeout` in the harness. The fake ignores Firestore indexes: reason about them yourself (section 7).

## 6. Packaging (do it exactly; Elay's `mtest` depends on it)
Before editing a new version, snapshot the previous one (replace `PREV`):
```bash
SP=<scratchpad>; PREV=0.8.61; mkdir -p $SP/snap/$PREV && cd /home/claude/work/code && tar cf - --exclude=./node_modules --exclude=./.env --exclude=./dist --exclude=./android --exclude=./ios --exclude=./.git --exclude=./credentials.json --exclude='*.log' --exclude=./.expo . | (cd $SP/snap/$PREV && tar xf -)
```
Then `package.sh <newVersion> <prevVersion>` (save this as `$SP/package.sh`):
```bash
#!/bin/bash
set -e
V=$1; PREV=$2; SP=<scratchpad>
CODE=/home/claude/work/code; OUT=/home/claude/work/out${V//./}; rm -rf $OUT; mkdir -p $OUT/changed
cd $CODE
zip -q -r $OUT/Milvayo-v$V.zip . -x 'node_modules/*' '.env' '.env.*' 'dist/*' 'android/*' 'ios/*' '.git/*' 'credentials.json' '*.log' '.expo/*' 'qa-evidence/*'
cp summary.md $OUT/summary.md
rm -rf $SP/snap/$V; mkdir -p $SP/snap/$V && (cd $CODE && tar cf - --exclude=./node_modules --exclude=./.env --exclude=./dist --exclude=./android --exclude=./ios --exclude=./.git --exclude=./credentials.json --exclude='*.log' --exclude=./.expo .) | (cd $SP/snap/$V && tar xf -)
cd $SP/snap/$V
LIST=$(diff -rq $SP/snap/$PREV $SP/snap/$V | sed -n -e 's#^Files .* and \(.*\) differ$#\1#p' -e 's#^Only in \(.*\): \(.*\)$#\1/\2#p' | grep "^$SP/snap/$V" | sed "s#^$SP/snap/$V/##" | while read f; do [ -f "$f" ] && echo "$f"; done)
echo "$LIST" > $OUT/changed-list.txt
for f in $LIST; do mkdir -p "$OUT/changed/$(dirname $f)"; cp "$f" "$OUT/changed/$f"; done
(cd $OUT && zip -q -r Milvayo-v$V-changed-files.zip changed && rm -rf changed)
cp $CODE/docs/qa/cloud-v4/CHECKLIST-$V.md $OUT/ 2>/dev/null || true
echo "files changed:"; cat $OUT/changed-list.txt; ls -la $OUT
```
(Note: the 0.8.47 zip has no `qa-evidence/` folder; keep that exclusion in case his own run folder ever sits in the project.) Check the changed-list matches what you intended; open the full zip listing once to see that `.env`, `credentials.json`, `node_modules` are absent and `summary.md` is inside.

## 7. How to add a new kind of shared edit (the recipe used in 0.8.45 to 0.8.47)
Server (`src/cloud/server/patch.cjs`): add an entry to the `PROJECT_KINDS` table, keyed by the record kind. Hooks (all optional): `cap` (max records), `fields` (editable fields), `norm(d,id)` (the app's own cleaner; must reproduce the data exactly, else the change is refused as "violates the canonical schema"), `hasId`, `approval`, `structure` (WBS tree rules), `initial` (what a new record must look like), `unlocked`, `needsTask`, `boardRules`, `clearable` (fields that may be removed: `null` deletes the key), `noCreate`, `noDelete`, `anyKey`. `kindOf(b)`, `recordIdOf`, `canonical(k,d,id)` drive them. Use the app's cleaners (`LIST_ITEMS` and `model.cjs`, `operations.cjs`, `governanceCore.cjs`) so server and app agree; never write a second copy of a rule.
Server actions: `createProjectRecord`, `patchProjectRecord`, `deleteProjectRecord` (generic, table driven). A genuinely different shape (project delete in chunks, workspace level portfolios) gets its own action; **every writer action must be added to `WRITERS` in `src/cloud/server/feed.cjs`** (otherwise nobody gets the change signal) and to the planner retry list if it is revision-checked (`['patch','patchCanvas','patchCanvasConnector','patchCanvasThread','patchProjectRecord']`).
Planner (`src/cloud/v4Writes.cjs`): add the kind to `PROJECT_RECORDS` (or a branch for it). Everything the server does not take must `throw notYet('plain reason')`; the app then shows it as "not shared yet", never a red conflict. `rank()` orders dependent changes (a parent before its children). A real reorder is `notYet('reordering …')`.
Tests: (1) two-person scenario in `two-user-scenario.test.cjs`: person A creates/edits/deletes, person B receives it, `assertSettled`; viewer/commenter refused; limits; (2) rows in `support-contract.test.cjs`; (3) planner cases in `v4-writes.test.cjs` when needed.
Docs: SUPPORT-MATRIX row, CHANGELOG entry, CHECKLIST-<V>.md, FIX-PLAN status line.
**Firestore index rule:** every `data.*` query on the server needs a composite index in `firestore.indexes.json` (projectId + data.X); the emulator and the fake do not warn. Add the index in the same version and mention that Elay must deploy indexes before real Firebase. Query shape: `where projectId == p`, `where data.X == v`, then filter `kind` in code; keep the limit (`LIMITS.queryRows+1`).
Cascade: when deleting something other records point at (a task, a phase), use `cascade.cjs` (`createCascade`, `query`, `get`, `newEdge`, `readEdges`); a cloud change touches at most 100 records, so anything bigger must be chunked.

## 8. Style of replies to Elay
- Plain words, short. State outcomes, not steps. Commands in code blocks, ready to paste (Termux/proot Debian).
- When something is risky, say the choice in two lines and recommend one.
- Do not claim device results. Do not hide failures: say what failed and what you did.
- When he is away, take the most reasonable reading, say which at the top, and carry on (except irreversible decisions).
- Deliver files with SendUserFile; do not paste long files in chat.
