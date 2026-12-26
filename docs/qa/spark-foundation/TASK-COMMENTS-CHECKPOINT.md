# Spark task comments checkpoint

The demo now provides an independently paged task-comment collection at `sparkProjects/{projectId}/tasks/{taskId}/notes/{noteId}`. This advances `addComment` and the comment portion of `deleteTaskNote` in the [73-action inventory](LEGACY-ACTIONS.md). It leaves time entries and broader project integration pending.

## Security, cost and recovery

- Project owners can grant the commenter role through direct membership or by issuing an email-bound invitation. A commenter can post to existing tasks and remove their own comments. Owners and managers may moderate comments, contributors may post and remove their own, and viewers can only read. Rules bind each comment to the authenticated UID and server creation time. The comment body is immutable except for removal.
- Adding and removing a comment are account- and project-scoped journal operations. A replay with the same surviving body and ID returns the previous result. Removal clears the body and leaves an immutable tombstone to prevent a delayed add from recreating the comment. A matching repeated removal is a no-op. Ambiguous replay is retained for review. Normal local tasks, local comments and backups keep their existing formats.
- A user opens a bounded page for the selected task on demand. Pages order by creation time with a document-ID tie breaker. Posting does not reread the page automatically. Comment writes leave task and project metadata untouched. The owner can review roles in the existing grant controls.
- Removed comments stay as small tombstones. Deleting or restoring a task must account for its notes before those operations can be migrated. Moderation audit history, local projection and shared time-entry rates are separate invariants. Full legacy parity remains open. The current demo does not map cloud comment records back into a complete imported local project, and the shared task schema still lacks the canonical fields needed to accept an existing local project without loss.

## Verification coverage

The emulator test compiles the isolated Spark rules and covers commenter posting without task-edit permission, viewer and outsider denials, exact add replay, paging, body immutability, author and owner removal, rejection of unrelated removals, tombstone replay, and an unchanged project record. The queue test covers posting and removal across reopening. Test identities and data remain local to the demo project.

| Operation | SDK reads | Committed writes | Deletes |
| --- | ---: | ---: | ---: |
| Add comment | 1 | 1 | 0 |
| Replay add | 1 | 0 | 0 |
| Read page with one visible comment | 1 | 0 | 0 |
| Remove comment | 1 | 1 | 0 |
| Replay removal | 1 | 0 | 0 |

The rules source references one project ACL document for note reads and removal, and the project ACL plus the task for note creation. These are dependency estimates. Rule evaluation caching, minimum query billing, wire bandwidth and production capacity are separate from the instrumented SDK counts. Existing cost budgets stay in place.

## Device acceptance and rollback

Device/browser interaction is **Not run**. On the configured emulator, test an owner, author, viewer and commenter, then confirm expected access before and after role removal. Post while offline, reopen, retry, verify the other authorized client can refresh one page and confirm removal. Test alongside local guest editing and backup. Real email delivery, Google popup consent and native Google maintain their existing [Stage B acceptance status](../spark-auth/QA.md).

Keep current journals and the demo data if rolling back. Older app versions cannot process queued note operations or grant the commenter role. Test older rules against a fresh disposable emulator. Local-only projects and backups need no migration. Production Firebase was outside this checkpoint.

## Scope and visual audit

Settings → Milvayo account → Open Spark demo → selected task. Review standard: Unslop by Damir Sokolovsky, CC BY 4.0. Spacing uses the existing compact 8-unit grouping. Color and typography stay on shared tokens. No new icons. Copy uses task-scoped actions, role labels and queue status. Comments appear beneath the task editor. Actions preserve scope and request explicit posting/removal. No new visuals or motion.

Product: precise local-first project management.
Character: calm, exact, dependable.
World: quiet technical workbenches.
Moments: contextual task discussion and controlled moderation.
Signature: existing accent and ordinary status text.

## Changed files

Added `src/cloud/spark/taskNotes.cjs`, `tests/cloud/spark-notes.emulator.test.cjs` and this report. Updated the Spark model, outbox, transport, task session, demo screen, rules and indexes. Updated MOCTEST scenarios and budgets, the Spark unit suite, roadmap, action inventory and cumulative changelog. Removed no files. The predecessor for local rollback is `004c9ca`, with Stage A still available at `fc24277`.

## Evidence

- Five Spark emulator tests passed with zero failures or skips. Archive `qa-evidence/functional/2026-12-26T10-26-35-702Z-14851-4c49a1.zip`.
- Offline MOCTEST passed 170 samples. Archive `qa-evidence/operation-cost/2026-12-26T10-26-39-619Z-14939-f1ff83.zip`.
- Emulator MOCTEST passed 170 offline and 230 emulator samples. Archive `qa-evidence/operation-cost/2026-12-26T10-27-36-018Z-15811-e262bd.zip`. Five new comment scenarios passed. All existing limits remained intact.
- JSX parsing, 23 focused tests, and the online Expo dependency check passed. Metro served 1,379 Web modules and 1,804 Android modules. Expo Go and browser interaction remain **Not run**.
- Full MTEST passed with zero failures: 1,411 app tests, 514 legacy emulator tests and 5 Spark emulator tests. The app and legacy phases intentionally skipped 21 and 5 emulator tests respectively. Archive `qa-evidence/functional/2026-12-26T10-26-39-709Z-14942-99b57a.zip`. Both cost reports share the full run's source fingerprint.
