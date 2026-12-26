# Spark migration decisions for the legacy cloud API

The current dispatcher contains 73 distinct actions. This inventory comes from the handler maps in `src/cloud/server/{service,administration,collaboration,feed,patch}.cjs`. A disposition describes the intended Spark behavior. Availability still depends on rules, recovery tests, and operation-cost gates.

| Proposed disposition | Legacy action names | Spark design constraint |
| --- | --- | --- |
| Direct Firestore | `createProject`, `messages`, `directoryV4`, `summaries` | Create a small owner-bound root under an immutable random ID. Use permission-scoped, paged queries. Derive project summaries from cached records and read only the small metadata documents required for discovery. |
| Transaction or atomic batch | `grant`, `revoke`, `notificationRead`, `watch`, `patch`, `moveTask`, `patchCanvas`, `patchCanvasBoard`, `createTask`, `addComment`, `logTime`, `createCanvasObject`, `createCanvasConnector`, `createCanvasBoard`, `createCanvasThread`, `patchCanvasThread`, `createProjectRecord`, `patchProjectRecord`, `patchCanvasConnector`, `deleteTaskNote`, `deleteCanvasThread`, `deleteCanvasConnector` | Authorize against current membership. Use per-record revisions, exact field bases, stable operation IDs and bounded related-record checks. Give private read markers and watch preferences an owner scope. Validate typed record kinds individually. Persist one committed gesture per object edit. |
| Execute locally | `profile`, `backup`, `saveWorkspaceRecord`, `deleteWorkspaceRecord`, `organizationStructure`, `groupSave`, `groupDelete`, `retention` | Use Firebase Auth for the current identity. Keep device backup, personal portfolio/group projections and local retention policy in the existing local model. Defer shared organization hierarchy and retention until their access and recovery contracts are established. |
| Redesign for Spark | `bootstrap`, `importBegin`, `importChunk`, `importExtras`, `importFinalize`, `pullV4`, `invite`, `accept`, `admin`, `history`, `message`, `notifications`, `directory`, `memberRole`, `deleteCanvasObjects`, `deleteTask`, `restoreTask`, `patchDependencies`, `deleteCanvasBoard`, `deleteProjectRecord`, `deleteProject`, `startSprint`, `finishSprint`, `workspaceControl` | Replace organization bootstrap with explicit sharing. Stage checksum-verified imports with bounded validation and recovery before publishing. Replace the feed with scoped paged reads and listeners. Keep private email-bound invitations and coupled atomic acceptance. Use project-level membership administration and rule-proved immutable history for supported actions. Use scoped message and mention records without a trusted server fan-out. Cascades, cycles, restore, frozen sprint history, and ownership controls stay local until an enforceable shared invariant exists. |
| Remove with legacy parity | `organizationCreate`, `pull`, `commit`, `presenceAuthorize`, `subscription`, `mockWebhook`, `platform`, `seatAllocation`, `seatRelease`, `seatCap`, `billingHistory`, `platformRole`, `platformOperations`, `platformConfigure`, `latencyProbe` | Retire server-side provisioning, generic legacy sync envelopes, RTDB authorization mirror, simulated billing and seats, and emulator platform administration. Diagnostics move to local instrumentation. Preserve independently validated project and workspace workflows through the migration. |

A task mutation targets its task document and any explicitly required bounded relations. Routine edits leave the project root untouched. Reads for rule authorization and listener reconnects still need separate accounting. The pilot currently keeps a bounded root ACL. Per-member documents are the candidate for the invitation and revocation workflow. Compare discovery, rule lookups, revocation and contention before adopting that schema. Legacy emulator regression coverage stays in place until equivalent customer workflows pass the new gates.


## Verified demo coverage added after the baseline

- `directoryV4`: bounded project membership discovery has emulator evidence. Legacy organization-wide directories and summaries still need their scoped equivalents.
- `createTask`: title and priority creation now has a durable per-account queue, stable IDs and replay evidence. Rich task fields and shared dependency validation remain open.
- `patch` and `pullV4`: title/priority edits, explicit conflict review and bounded active task pages have emulator evidence. Current projections exclude Canvas, governance and full project imports.
- No legacy handler qualifies for deletion solely on the basis of this slice. Keep the complete caller and parity inventory until each replacement supports the same authorized workflow.

- `addComment` and the comment branch of `deleteTaskNote`: independently paged demo comments, verified commenter permissions, queued creation/removal and tombstone replay have emulator evidence. Legacy projection and linked-task deletion remain open.

- `invite` and the invitation portion of `admin`: the demo owner can reopen and revoke earlier invitations through authorized pages. Legacy organization administration and unrelated organization-wide records remain pending.

- `logTime`: The Spark pilot supports verified members logging their own time with a per-member rate snapshot, bounded task pages and durable replay. Assigning time to legacy named resources and importing historical time records remain open.

## Shared-screen candidate (after 19fb08f)

Tasks and Team capacity now share the emulator-only task editor. Title/priority, comments and self-logged time use the same scoped journal; project and time pages remain independent and local projects are unchanged. This is source-level screen access, not a lossless projection of the full legacy project. No legacy dispatcher action is retired. The roadmap C1–C9 exit gates require full migration, richer task/time/Canvas/governance semantics, linked-record lifecycle, device acceptance, caller audit and a verified rollback before removal.

- `importBegin`, `importChunk`, `importExtras`, `importFinalize`: C3's private local staging covers canonical backup validation, bounded chunks, verified restart and export, and scoped abort. Shared publication, permissions mapping and local projection remain open. [C3 staging checkpoint](MIGRATION-STAGING-CHECKPOINT.md)
