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


Publication chunking extends the existing C3 candidate for `importChunk` and `importFinalize`. The supported archive families and retirement eligibility are unchanged. The legacy bulk import still has active callers and must remain until lossless editable migration parity. [Chunk publication QA](CHUNK-PUBLICATION-CHECKPOINT.md)

A0–A2 cover preflight, source-free owner recovery, disabled compact publication and measured cleanup for the existing bounded typed profile. These are migration and recovery capabilities. The archive families supported by the active app have not expanded, and legacy retirement remains gated. [A0 QA](PUBLICATION-RECOVERY-A0.md) · [A1 QA](COMPACT-PUBLICATION-A1.md) · [A2 QA](PUBLICATION-COST-A2.md)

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

- `importBegin`, `importChunk`, `importFinalize` and `backup`: the C3/C4 bounded profile adds emulator-tested private checkpoints, immutable publication, verified reopening and export through the Tasks shared sheet. The previous local stage and legacy v2 archive remain supported independently. `importExtras`, rich live projection, legacy ACLs and broader record families remain open. Legacy retirement eligibility remains pending. [Typed publication checkpoint](TYPED-PUBLICATION-CHECKPOINT.md)

## Per-action handler and caller audit

Caller paths below are static source hits for literal dispatcher action names. Dynamic selection, aliases, test utilities and indirect call entry points still require a fresh audit before any retirement. Evidence links include the applicable security and cost coverage, and an open disposition is ineligible for removal.

| Action | Handler module | Literal callers in app source | Intended disposition | Parity evidence and retirement | C8 disposition |
| --- | --- | --- | --- | --- | --- |
| `accept` | `service.cjs` | `screens/workspace/CloudPanel.js` | Redesign for Spark | Typed or protocol-1 email-bound acceptance via `invitations.cjs`; explicit verified recipient and bounded project ACL. C7 cost and acceptance pending. [C7 evidence](GOVERNANCE-C7.md) | Bounded demo only |
| `addComment` | `patch.cjs` | `cloud/v4Writes.cjs` | Transaction or atomic batch | C2 task comments · [Shared screens](SHARED-SCREENS-CHECKPOINT.md) · Partial | Bounded demo only |
| `admin` | `service.cjs` | `screens/workspace/CloudPanel.js` | Redesign for Spark | Project-scoped roles and invitations in Shared Tasks via `transport.cjs` and `invitations.cjs`. Legacy organization administration remains separate. [C7 evidence](GOVERNANCE-C7.md) | Blocked pending parity |
| `backup` | `service.cjs` | `screens/workspace/CloudPanel.js`, `store/backupJobCore.cjs` | Execute locally | C3 bounded verified export · [Typed publication](TYPED-PUBLICATION-CHECKPOINT.md) · Partial | Local workflow only |
| `billingHistory` | `administration.cjs` | `screens/workspace/CloudOrganization.js` | Remove with legacy parity | Open | Retirement requires owner decision |
| `bootstrap` | `service.cjs` | `cloud/session.cjs` | Redesign for Spark | Open | Blocked pending parity |
| `commit` | `service.cjs` | `cloud/journal.cjs`, `cloud/v4Writes.cjs`, `screens/workspace/CloudRecovery.js` | Remove with legacy parity | Open | Retirement requires owner decision |
| `createCanvasBoard` | `patch.cjs` | `cloud/v4Writes.cjs` | Transaction or atomic batch | [C6 candidate](CANVAS-PARITY-C6.md). Parity pending. | Bounded demo only |
| `createCanvasConnector` | `patch.cjs` | `cloud/v4Writes.cjs` | Transaction or atomic batch | [C6 candidate](CANVAS-PARITY-C6.md). Parity pending. | Bounded demo only |
| `createCanvasObject` | `patch.cjs` | `cloud/v4Writes.cjs` | Transaction or atomic batch | [C6 candidate](CANVAS-PARITY-C6.md). Parity pending. | Bounded demo only |
| `createCanvasThread` | `patch.cjs` | `cloud/v4Writes.cjs` | Transaction or atomic batch | [C6 candidate](CANVAS-PARITY-C6.md). Parity pending. | Bounded demo only |
| `createProject` | `patch.cjs` | `cloud/v4Writes.cjs` | Direct Firestore | C2 creation and C3 bounded publication · [Typed publication](TYPED-PUBLICATION-CHECKPOINT.md) · Partial | Bounded demo only |
| `createProjectRecord` | `patch.cjs` | `cloud/v4Writes.cjs` | Transaction or atomic batch | `SharedGovernance` and `governanceTransport` create bounded named records. Emulator proof covers ordinary creation and typed PMI and WBS validation. [C7 evidence](GOVERNANCE-C7.md) | Bounded demo only |
| `createTask` | `patch.cjs` | `cloud/session.cjs`, `cloud/v4Writes.cjs` | Transaction or atomic batch | C2 title/priority journal · [Shared screens](SHARED-SCREENS-CHECKPOINT.md) · Partial | Bounded demo only |
| `deleteCanvasBoard` | `patch.cjs` | `cloud/v4Writes.cjs` | Redesign for Spark | [C6 candidate](CANVAS-PARITY-C6.md). Parity pending. | Bounded demo only |
| `deleteCanvasConnector` | `patch.cjs` | `cloud/v4Writes.cjs` | Transaction or atomic batch | [C6 candidate](CANVAS-PARITY-C6.md). Parity pending. | Bounded demo only |
| `deleteCanvasObjects` | `patch.cjs` | `cloud/v4Writes.cjs` | Redesign for Spark | [C6 candidate](CANVAS-PARITY-C6.md). Parity pending. | Blocked pending parity |
| `deleteCanvasThread` | `patch.cjs` | `cloud/v4Writes.cjs` | Transaction or atomic batch | [C6 candidate](CANVAS-PARITY-C6.md). Parity pending. | Bounded demo only |
| `deleteProject` | `patch.cjs` | `cloud/v4Writes.cjs` | Redesign for Spark | Open | Blocked pending parity |
| `deleteProjectRecord` | `patch.cjs` | `cloud/v4Writes.cjs` | Redesign for Spark | `SharedGovernance` archives and restores named governance records, including PMI fields, through the same journal. It preserves the original scalar ID without rewriting the parent or project root. Unsupported types remain outside this profile. [C7 evidence](GOVERNANCE-C7.md) | Blocked pending parity |
| `deleteTask` | `patch.cjs` | `cloud/v4Writes.cjs` | Redesign for Spark | Open | Bounded demo only |
| `deleteTaskNote` | `patch.cjs` | `cloud/v4Writes.cjs` | Transaction or atomic batch | C2 comment branch · [Shared screens](SHARED-SCREENS-CHECKPOINT.md) · Partial | Bounded demo only |
| `deleteWorkspaceRecord` | `patch.cjs` | `cloud/v4Writes.cjs` | Execute locally | Open | Local workflow only |
| `directory` | `collaboration.cjs` | `screens/management/CloudDiscussion.js` | Redesign for Spark | Shared discussion derives mention choices from the verified project ACL. No organization-wide directory parity. [C7 evidence](GOVERNANCE-C7.md) | Blocked pending parity |
| `directoryV4` | `feed.cjs` | `cloud/changeFeed.cjs`, `cloud/session.cjs` | Direct Firestore | C2 project-scoped discovery · [Shared screens](SHARED-SCREENS-CHECKPOINT.md) · Partial | Blocked pending parity |
| `finishSprint` | `patch.cjs` | `cloud/v4Writes.cjs` | Redesign for Spark | `SharedGovernance` and `governanceTransport` finish via sprint and singleton using an explicitly verified control basis. The screen and emulator exercise exact replay, separate revision confirmation and frozen ordinal history. [C7 evidence](GOVERNANCE-C7.md) | Bounded demo only |
| `grant` | `service.cjs` | `screens/workspace/CloudPanel.js` | Transaction or atomic batch | Shared Tasks bounded typed project ACL update via `transport.cjs`. Role grants retain project scope and generation fences. [C7 evidence](GOVERNANCE-C7.md) | Bounded demo only |
| `groupDelete` | `administration.cjs` | `screens/workspace/CloudOrganization.js` | Execute locally | Open | Local workflow only |
| `groupSave` | `administration.cjs` | `screens/workspace/CloudOrganization.js` | Execute locally | Open | Local workflow only |
| `history` | `service.cjs` | Dynamic, tool-only or no literal hit | Redesign for Spark | `governanceTransport` preserves scoped change records, source attribution and frozen sprint events. Generic organization-wide historical reconstruction remains pending. [C7 evidence](GOVERNANCE-C7.md) | Blocked pending parity |
| `importBegin` | `service.cjs` | `cloud/client.js` | Redesign for Spark | C3 private checkpoint · [Typed publication](TYPED-PUBLICATION-CHECKPOINT.md) · Partial | Blocked pending parity |
| `importChunk` | `service.cjs` | `cloud/client.js` | Redesign for Spark | C3 one-record atomic checkpoints · [Typed publication](TYPED-PUBLICATION-CHECKPOINT.md) · Partial | Blocked pending parity |
| `importExtras` | `service.cjs` | `cloud/client.js` | Redesign for Spark | Private stage only · [Local stage](MIGRATION-STAGING-CHECKPOINT.md) · Partial | Blocked pending parity |
| `importFinalize` | `service.cjs` | `cloud/client.js` | Redesign for Spark | C3 bounded finalization and reopen · [Typed publication](TYPED-PUBLICATION-CHECKPOINT.md) · Partial | Blocked pending parity |
| `invite` | `service.cjs` | `screens/workspace/CloudPanel.js` | Redesign for Spark | Shared Tasks uses the existing email-bound invitation transport for editable typed projects. Real email and device acceptance pending. [C7 evidence](GOVERNANCE-C7.md) | Bounded demo only |
| `latencyProbe` | `patch.cjs` | Dynamic, tool-only or no literal hit | Remove with legacy parity | Open | Retirement requires owner decision |
| `logTime` | `patch.cjs` | `cloud/v4Writes.cjs` | Transaction or atomic batch | C2 self-time only · [Shared screens](SHARED-SCREENS-CHECKPOINT.md) · Partial | Bounded demo only |
| `memberRole` | `administration.cjs` | `screens/workspace/CloudOrganization.js` | Redesign for Spark | Shared Tasks bounded owner-only project role changes via `transport.cjs`. No shared organization-wide role provisioning. [C7 evidence](GOVERNANCE-C7.md) | Bounded demo only |
| `message` | `collaboration.cjs` | `cloud/session.cjs` | Redesign for Spark | `SharedGovernance` posts immutable, actor-bound project or task messages with explicit bounded mentions; uses the existing scoped outbox. [C7 evidence](GOVERNANCE-C7.md) | Bounded demo only |
| `messages` | `collaboration.cjs` | `screens/management/CloudDiscussion.js` | Direct Firestore | `SharedGovernance` pages authorized project messages from governance records. Organization chat remains separate. [C7 evidence](GOVERNANCE-C7.md) | Bounded demo only |
| `mockWebhook` | `service.cjs` | `screens/workspace/CloudOrganization.js` | Remove with legacy parity | Open | Retirement requires owner decision |
| `moveTask` | `patch.cjs` | `cloud/v4Writes.cjs` | Transaction or atomic batch | Open | Blocked pending parity |
| `notificationRead` | `collaboration.cjs` | `screens/management/CloudDiscussion.js` | Transaction or atomic batch | `SharedGovernance` writes a private read marker referencing the named authoritative message timestamp. Focused permission test passed. [C7 evidence](GOVERNANCE-C7.md) | Bounded demo only |
| `notifications` | `collaboration.cjs` | `screens/management/CloudDiscussion.js` | Redesign for Spark | `SharedGovernance` projects bounded mention/read state. No server fan-out, global alerts or delivery guarantee. [C7 evidence](GOVERNANCE-C7.md) | Blocked pending parity |
| `organizationCreate` | `service.cjs` | `screens/workspace/CloudOrganization.js` | Remove with legacy parity | Open | Retirement requires owner decision |
| `organizationStructure` | `administration.cjs` | `screens/workspace/CloudOrganization.js` | Execute locally | Open | Local workflow only |
| `patch` | `patch.cjs` | `cloud/v4Writes.cjs` | Transaction or atomic batch | C4 task edit path and C7 delivery proof path share authoritative typed records. Coupled task+sprint+release correction passed focused emulator execution. [C7 evidence](GOVERNANCE-C7.md) | Bounded demo only |
| `patchCanvas` | `patch.cjs` | `cloud/v4Writes.cjs` | Transaction or atomic batch | [C6 candidate](CANVAS-PARITY-C6.md). Parity pending. | Bounded demo only |
| `patchCanvasBoard` | `patch.cjs` | `cloud/v4Writes.cjs` | Transaction or atomic batch | [C6 candidate](CANVAS-PARITY-C6.md). Parity pending. | Bounded demo only |
| `patchCanvasConnector` | `patch.cjs` | `cloud/v4Writes.cjs` | Transaction or atomic batch | [C6 candidate](CANVAS-PARITY-C6.md). Parity pending. | Bounded demo only |
| `patchCanvasThread` | `patch.cjs` | `cloud/v4Writes.cjs` | Transaction or atomic batch | [C6 candidate](CANVAS-PARITY-C6.md). Parity pending. | Bounded demo only |
| `patchDependencies` | `patch.cjs` | `cloud/v4Writes.cjs` | Redesign for Spark | Open | Blocked pending parity |
| `patchProjectRecord` | `patch.cjs` | `cloud/v4Writes.cjs` | Transaction or atomic batch | `SharedGovernance` and `governanceTransport` patch named typed fields. Security proof covers active PMI parents and WBS leaf counts. The screen keeps independent confirmation barriers for coupled edits. [C7 evidence](GOVERNANCE-C7.md) | Bounded demo only |
| `platform` | `service.cjs` | `screens/workspace/CloudPanel.js` | Remove with legacy parity | Open | Retirement requires owner decision |
| `platformConfigure` | `administration.cjs` | `screens/workspace/CloudPlatform.js` | Remove with legacy parity | Open | Retirement requires owner decision |
| `platformOperations` | `administration.cjs` | `screens/workspace/CloudPlatform.js` | Remove with legacy parity | Open | Retirement requires owner decision |
| `platformRole` | `administration.cjs` | `screens/workspace/CloudPlatform.js` | Remove with legacy parity | Open | Retirement requires owner decision |
| `presenceAuthorize` | `service.cjs` | `cloud/session.cjs` | Remove with legacy parity | Open | Retirement requires owner decision |
| `profile` | `collaboration.cjs` | `screens/workspace/CloudOrganization.js` | Execute locally | Firebase Auth identity and display name · [Shared screens](SHARED-SCREENS-CHECKPOINT.md) · Partial | Local workflow only |
| `pull` | `service.cjs` | `cloud/session.cjs`, `screens/workspace/CloudRecovery.js` | Remove with legacy parity | Open | Retirement requires owner decision |
| `pullV4` | `feed.cjs` | `cloud/changeFeed.cjs` | Redesign for Spark | C2 title/priority page and listener · [Shared screens](SHARED-SCREENS-CHECKPOINT.md) · Partial | Blocked pending parity |
| `restoreTask` | `patch.cjs` | `cloud/session.cjs` | Redesign for Spark | Open | Bounded demo only |
| `retention` | `administration.cjs` | `screens/workspace/CloudOrganization.js` | Execute locally | Open | Local workflow only |
| `revoke` | `service.cjs` | `screens/workspace/CloudPanel.js` | Transaction or atomic batch | Shared Tasks owner role revocation via bounded ACL updates. Existing invitation epoch fencing is preserved. [C7 evidence](GOVERNANCE-C7.md) | Bounded demo only |
| `saveWorkspaceRecord` | `patch.cjs` | `cloud/v4Writes.cjs` | Execute locally | Open | Local workflow only |
| `seatAllocation` | `administration.cjs` | `screens/workspace/CloudOrganization.js` | Remove with legacy parity | Open | Retirement requires owner decision |
| `seatCap` | `administration.cjs` | `screens/workspace/CloudOrganization.js` | Remove with legacy parity | Open | Retirement requires owner decision |
| `seatRelease` | `administration.cjs` | `screens/workspace/CloudOrganization.js` | Remove with legacy parity | Open | Retirement requires owner decision |
| `startSprint` | `patch.cjs` | `cloud/v4Writes.cjs` | Redesign for Spark | `SharedGovernance` and `governanceTransport` start one active sprint atomically. The integrated screen verifies control once and retains stale transition intents for review. Emulator coverage rejects invalid ordinal history and a second active sprint. [C7 evidence](GOVERNANCE-C7.md) | Bounded demo only |
| `subscription` | `service.cjs` | `screens/workspace/CloudPanel.js` | Remove with legacy parity | Open | Retirement requires owner decision |
| `summaries` | `service.cjs` | `screens/workspace/CloudPanel.js` | Direct Firestore | `SharedGovernance` derives a subtotal for the currently verified page. Organization-wide summaries remain separate. [C7 evidence](GOVERNANCE-C7.md) | Bounded demo only |
| `watch` | `collaboration.cjs` | `screens/management/CloudDiscussion.js` | Transaction or atomic batch | `SharedGovernance` writes only the current member private preference. Focused emulator verifies isolation. [C7 evidence](GOVERNANCE-C7.md) | Bounded demo only |
| `workspaceControl` | `patch.cjs` | Dynamic, tool-only or no literal hit | Redesign for Spark | Open | Blocked pending parity |

- Narrow C4 adds editable-copy coverage for the title, description, status and priority portions of `patch` and `pullV4`. The shared editor uses canonical task rows and the existing scoped outbox. Immutable imports and existing pilot workflows retain their adapters. Rich task and relationship edits, time privacy, device acceptance and legacy retirement remain open. [Typed editing QA](EDITABLE-TASKS-C4.md)

### C8 decisions required before retirement

| Scope | Current constraint | Owner disposition needed |
|---|---|---|
| C3 archives | Dependencies, attachment bytes, historical finances and arbitrary Canvas and governance histories exceed the accepted importer. Lifecycle backups support review and recovery with explicit republish limits. | Retain original local data and backup. Decide whether a bounded importer suffices or require further parity. |
| C4 rich editing | Scheduling, delegated corrections and complete project totals remain outside the shared profile. | Decide required parity before removing legacy callers. Keep expanded workflows local meanwhile. |
| Time privacy | Active readers can inspect embedded entry rates. Offline draft and authoritative synchronization rates may differ. | Decide who may read history, which instant fixes the rate, currency rounding and handling of stale drafts. Restrict expanded accounting to local data pending approval. |
| Devices | Native Google and Apple unsupported. Web consent and real delivery deferred to C10. | Confirm platform scope and representative device evidence. |

All 73 rows retain their handler and caller evidence. A bounded demo result gives no permission to remove a legacy path.
