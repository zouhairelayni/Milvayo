# Milvayo C10 quota gate · 31 December 2026

## C10 contained authentication pilot · 31 December 2026

Owner confirmed isolation and accepted missing aggregate telemetry for containment and authentication. Console reported No Data. Unavailable usage remains unknown. Android Play Integrity registered. Firestore deny-all active, anonymous synthetic lookup denied. Hosted Web guest Tasks, Canvas, service worker control and offline reload passed in headless Chromium. Physical sign-in, attestation and account isolation pending. Collaboration remains closed. This entry supersedes earlier holds for containment and Hosting.

**Historical preflight before owner acceptance.** The owner confirmed isolation. Billing is disabled. Auth and Firestore App Check enforcement are off. The figures below cover project milvayo only. Unknown capacity blocks approval even when no application traffic appears in Monitoring.

| Service | Metric | Reset window | Current consumption | Quota | Remaining capacity | Evidence source | Status |
|---|---|---|---|---|---|---|---|
| Firestore | Document reads | Midnight Pacific | Unknown | 50,000 | Unknown | Service Usage + Monitoring | Configured limit only |
| Firestore | Writes | Midnight Pacific | Unknown | 20,000 | Unknown | Same | Configured limit only |
| Firestore | Deletes | Midnight Pacific | Unknown | 20,000 | Unknown | Same | Configured limit only |
| Firestore | Data and indexes | Current storage | Unknown | 1 GiB | Unknown | Storage gauge | No samples |
| Firestore | Outbound | Month | Unknown | 10 GiB | Unknown | API response distributions | No billing equivalent |
| Hosting | Stored releases | Current storage | No retained versions found | 10 GB | Unknown bytes | Hosting management API | Storage gauge missing |
| Hosting | CDN transfer | Calendar month | 0 B sampled Dec 26 only | 10 GB published | Unknown today | monthly_sent and sent_bytes_count | Stale |
| Auth | Account creation | Per IP per hour | Unknown | 100 | Unknown | Auth limits | Published only |
| Auth | Verification emails | Daily | Unknown | 1,000 | Unknown | Auth limits | Published only |
| Auth | Reset emails | Daily | Unknown | 150 | Unknown | Auth limits | Published only |
| Identity Toolkit | Default requests | Minute | Unknown | 180,000/project and 30,000/user | Unknown | Service Usage | Configured |
| Secure Token | Token requests | Minute | Unknown | 18,000/project | Unknown | Service Usage | Configured |
| reCAPTCHA | Assessments | Calendar month | Unknown | 10,000 free shared across eligible usage | Unknown | Enterprise + quota metrics | Key management only |
| Play Integrity | Token requests and decodes | Daily and minute | Unknown | Each 10,000/day and 27/min | Unknown | Service Usage | Configured |
| App Check | v1 exchange | Daily and minute | Unknown | 4,000,000/day, 20,000/min, 200/min/user | Unknown | Service Usage | Configured |

## Evidence and interpretation

Queried through 15:04 UTC. The current Pacific day began 08:00 UTC and ends around 08:00 UTC January 1. Monthly scans began December 1 at 00:00 UTC and covered the Pacific month to date. Recheck after reset. Provider-specific daily email and attestation reset instants were unavailable. Allow for other traffic and ingestion delay. Hosting monthly gauges advertise up to 4,200 seconds of delay. The last monthly sample at 14:42 UTC on December 26 reported 0 B and a 10,737,418,240 B limit. Use the lower published 10 GB for planning.

Read paginated Monitoring descriptors and series for Firestore, Datastore, Hosting, Identity Toolkit, Secure Token, Firebase App Check, reCAPTCHA Enterprise, Play Integrity and Service Runtime. Checked Service Usage consumer quota buckets for the eight product APIs. Cloud Quotas API was absent from enabled services. All returned Hosting pages showed one site, no releases and no versions. No application documents or users were queried.

Both instance document counts and database read_ops_count, write_ops_count and delete_ops_count lacked current samples. No matching storage gauge or dedicated Firestore outbound bytes series established consumption. The rate/net_usage metric recorded three read quota units on December 26, outside today's window. API response sizes include management traffic and omit billing adjustments. Never sum overlapping families. Service Runtime allocation showed one database. Authentication sign-in, assessment, service verification and exchange counters did not establish usage. One key creation and four key list requests were observed. These are management operations. No implied zero from missing series.

## Required headroom

Keep 20% of each allowance free after projected traffic. For a full 24-hour window require starting reads at most 39,800 and writes at most 15,960, with zero planned deletes. Keep transfers within 1 MiB Firestore and 50 MiB Hosting, allowing for all clients and retries. Local Web guest transfer measured 4,848,015 bytes. Reserve 12 MiB for one Web export as a planning estimate. Include two account creations, two verification messages and one reset, plus separately observed provider and attestation traffic. Recheck immediately before testing and stop on uncertainty.

Published references include [Firestore](https://firebase.google.com/docs/firestore/quotas), [Hosting](https://firebase.google.com/docs/hosting/usage-quotas-pricing), [Auth](https://firebase.google.com/docs/auth/limits), [App Check](https://firebase.google.com/docs/app-check) and [assessment billing](https://docs.cloud.google.com/recaptcha/docs/billing-information).
