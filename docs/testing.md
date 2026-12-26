# Relay local edition · release checks

## Planning a meeting

Start with **10–25 active editors on a board** and check your own Wi-Fi before a bigger event. Relay is self-hosted. It has no subscription, per-seat charge or cloud request quota. Host performance and the network set the practical capacity. This is a planning recommendation, not a guarantee.

The busiest single-room run below reached 100 simulated participants. Its 95th-percentile response took 666 ms, which can make drawing feel delayed. Relay shows up to 100 recent peer cursors per viewer. The in-memory presence tracker retains at most 1,024 active entries per room. Neither is an admission or performance guarantee.

## Local HTTP benchmark

Tested on an Apple silicon Mac using a temporary on-disk SQLite database. The client generator and server shared the machine. Each row represents a roughly ten-second measurement after connection warmup. Clients had distinct, pre-created session passes, one persistent HTTP connection each, cursor activity and a target of one new sticky note per second. They requested four updates per second in smaller groups and two in groups of 50 or more. Each client read all outstanding pages at the end and checked the final revision, item count and note labels.

| Simulated clients | Rooms | Requests/s | Writes | p95 response | Response MB/s | Request errors | Incomplete clients |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 10 | 1 | 39 | 100 | 11 ms | 0.08 | 0 | 0 |
| 25 | 1 | 98 | 250 | 10 ms | 0.52 | 0 | 0 |
| 50 | 1 | 95 | 499 | 10 ms | 1.25 | 0 | 0 |
| 100 | 1 | 170 | 882 | 666 ms | 4.12 | 0 | 0 |
| 250 | 10 | 977 | 2,502 | 7 ms | 5.23 | 0 | 0 |
| 500 | 20 | 1,926 | 4,927 | 66 ms | 10.33 | 0 | 0 |
| 1,000 | 40 | 3,739 | 9,580 | 314 ms | 20.08 | 0 | 0 |

**Cold connection bursts failed at 1,000 clients.** A run without warmup had 12 resets. A repeat while the machine also ran build and test work had 722 failures, and the benchmark flagged 425 clients as incomplete. Clients that could not connect and rooms with no accepted writes affect these counts. The test stops a simulated client's active loop on a connection error. The real client queues edits and retries with a randomized delay. These figures do not show that 1,000 real users can join simultaneously. Stagger arrivals and split large sessions across hosts.

The table is a development measurement after grouping writes and before the final listener backlog and browser retry changes. It excludes password hashing, full-browser rendering, Wi-Fi latency and long-running stability. Response rates are uncompressed JSON payloads. Freehand previews and large boards can increase traffic substantially. Another test exercises two board clients, 90 queued changes, 14 strokes of 3,700 points each, reload and undo. A restart test checks that changes and access survive a server restart.

Run `npm run load` after building. This only targets a loopback test server. On macOS or Linux, `BURST=1 MIN_USERS=1000 npm run load` selects the separate saturation scenario. It can fail or consume substantial resources. Do not run it during a meeting.

## Security and reliability review

This was a source review and functional test of the local edition. It is not an independent penetration test or security certification.

| Area | Controls and checks |
|---|---|
| Host and guests | Local-only mode binds to IPv4 loopback. Network mode adds one private interface. The listener checks Host and Origin and supplies the socket address. Only the host can create boards. Guest tests exercised the private interface on the same machine. |
| Authentication | Room passwords use salted scrypt verifiers. SQLite stores digests of random session passes with 24-hour expiry. Logout revokes a pass and clears its cursor. Cross-room access and wrong-password rejection are tested. |
| Browser and data | Invite URLs and QR codes omit passwords. Session passes use per-tab session storage. Local assets and headers restrict resource loading, embedding, referrer information and caching. Input sizes, schema and batch validation precede writes. SQL uses bound parameters. |
| Load controls | Room access uses per-address limits, including 30 join attempts per room and address in five minutes. Up to 48 password operations can be pending. Sync is limited to 300 requests per pass every ten seconds. Repeated excess traffic can still exhaust host resources. |
| Persistence | SQLite uses write-ahead logging. Concurrent edits share short transactions. The server acknowledges successful writes after commit. Cursor positions stay in memory. Back up the closed data folder. |
| Dependencies | The locked npm dependency audit reported zero known vulnerabilities at release. Bundled Node.js 24.24.0 runtimes were checked against their published SHA-256 checksums. The host should install updates when available. |

### Boundaries

Default local HTTP does not encrypt passwords or drawings in transit. Use a trusted private network, configure HTTPS with trusted certificates, or use an encrypted private VPN. Keep the host off the public internet. The host can read the SQLite database and chat. Relay does not encrypt files at rest, identify people by account, recover lost passwords or restrict editing by role inside a room. A person with room access can change or erase content. Storage can grow over time. Keep private backups.

All six ZIP archives were checked for integrity. The macOS ARM64 package was exercised locally. Other OS and processor combinations need native verification. Mobile browsers, certificate provisioning, remote VPNs and physically separate Wi-Fi devices were not covered by this run.
