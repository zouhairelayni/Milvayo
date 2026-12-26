# C2 shared task and time screens — Termux QA
Verified on Termux against the installed shared-screen source based on `19fb08f` on `work`. Candidate source fingerprint: e5880bcde54e9e360dfaf66aae3abd3e3109119ec71ae5b0f29cebf88d0e7ca8.

## Implementation

- Tasks now opens the reusable shared task editor, including title/priority, task creation, invitations/role administration, comments, and self-logged task time.
- Team capacity opens the same editor in time-only mode. Account settings points to these normal screens rather than maintaining a duplicate pilot entry point.
- Shared editor is verified emulator account only. It never enters the local store, writes a legacy record, or uploads local data on sign-in. The existing project writer lease, task listener, journal and review logic are reused; closed or hidden screens unmount the editor. Account-ID mismatches are rejected before operations; binding closes a newly opened session if its original auth scope has expired.
- Explicit bounded reads for notes/time, no automatic reread on mutation. Time date and decimal validation preserves exact hundredths and UTC epoch-day encoding. Queue submission clears drafts only after durable enqueue, distinguishes acknowledgement from earlier pending operations, and keeps exact IDs on retries.
- Existing rich TaskSheet, local team capacity and cost data are unchanged. No complete project projection is attempted, no partial-page totals, no rate/currency display or editing, no legacy named-resource delegation or correction. The narrow Spark schema does not yet support those paths. Rate visibility and timing decisions remain open, documented in the roadmap.
- Manual direct-ID access continues to be authorized by Security Rules; discovery supplies a role for advisory UI controls. No UI permission check replaces server authorization.

## Test evidence

| Gate | Result |
|---|---|
| MTEST app | 1,421 passed, 23 skipped, 0 failed |
| MTEST legacy emulator | 522 passed, 7 skipped, 0 failed |
| MTEST Spark emulator | 7 passed, 0 skipped, 0 failed |
| MOCTEST | 170 offline samples, all 17 offline budgets passed |
| MOCTEST emulator | 170 offline and 280 emulator samples, all 45 budgets passed |
| Signed Android, real Web and two-account device interaction | Not run |

All three Termux reports match the checked-out source fingerprint. Their archives are under `qa-evidence/functional/2026-12-26T20-48-52-033Z-5668-6368cd.zip`, `qa-evidence/operation-cost/2026-12-26T20-56-31-723Z-12391-807b04.zip` and `qa-evidence/operation-cost/2026-12-26T20-57-22-302Z-12936-28f08a.zip`. The separate package-build environment's dependency and CLI failures were superseded by these native Termux gates. Automated screen-harness tests cover launcher/account switching and the time-only controls. Physical device, OAuth consent, email delivery and attestation remain unverified.

Rules and indexes unchanged from deployment evidence:
- rules SHA-256: 9fd2d690e9001309df27e3f5a3bd224a3bec62de85fb753fcfdbffded916f3d7
- indexes SHA-256: 4b98ed7a0d883e6359b8eb3323d37bf1f5b44814daa7bc435678f0467102bcaa

The 19fb08f emulator append (2 SDK reads/1 write) and replay (1 read/0 writes) were reproduced in the emulator cost suite. Navigation-level costs remain open at this checkpoint. No rule-dependent billing or wire-bandwidth claim.

## Rollback

Keep existing work commits, guest projects and journals. Restore source from 19fb08f if the candidate fails device acceptance; queued time intent schema is unchanged and the old transport remains compatible. Do not clear local app data or delete Firebase records. No Firestore deploy required. Full legacy retirement is blocked by roadmap gates C3–C9.
