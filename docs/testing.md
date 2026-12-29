# Relay 3.1 verification

These checks cover the downloadable meeting edition. Results from the former HTTP and SQLite server do not apply.

## Automated checks

- `npm run package` passed TypeScript checks and built the standalone app. The packaging test checked the script hash, three embedded fonts, absence of the former sync endpoints and database references, and byte-for-byte equality of the extracted HTML.
- `npm test` passed geometry, rotation, group transforms, arrow endpoints and layer ordering. Client tests exercised retry, paginated sync, large strokes and undo. Room tests covered validation, separate edits, deletion, meeting ID normalization, authenticated encryption, incorrect passwords, storage failure and backup restoration. Connection tests cover STUN defaults, TURN URL and credential validation, relay-only mode and selected candidate-pair reporting.
- `npm audit` reported zero known dependency vulnerabilities during the release check. This is not an independent security audit. The system relies on the host, meeting credentials and trusted collaborators. It has no account-based identification, moderation or protection against every form of disruption.

## Live checks

Two browser tabs opened the same standalone HTML served on localhost. The host created a meeting through PeerJS Cloud. The guest joined with the ID and password. The host saw the guest’s pen stroke and cursor, and the guest saw the host’s rectangle. A fresh tab reopened the host autosave offline with both marks intact.

A separate WebRTC integration check using the bundled meeting module, Node, ws and @roamhq/wrtc transferred a note and a 3,000-point pen stroke, verified the return copy and rejected a wrong password. This exposed a large-message issue in the initial implementation. Relay now handles both ArrayBuffer and Uint8Array messages.

### Direct and relayed connections in 3.1

The downloaded 3.0 ZIP matched the published checksum. Its default WebRTC settings allowed a direct connection in testing. Forcing the bundled TURN fallback failed over UDP and TCP. Neither bundled TURN hostname returned a usable IPv4 address here. Relay 3.1 sets its own STUN defaults and accepts optional TURN credentials for the current tab.

| Check | Observation |
| --- | --- |
| Direct WebRTC integration, 3.1 | One initial connection failed. Four subsequent sessions showed Direct on both ends, transferred a note and a 3,000-point stroke and refused a wrong password. |
| External TURN, 3.1 ZIP | Two browser tabs loaded the extracted HTML over localhost. Both required TURN using temporary rstream test credentials. Both reported TURN relay. The guest saw the host rectangle, and the host saw the guest stroke and cursor. |
| Guest rejoin, external TURN | With the host requiring TURN, a fresh guest using defaults could not connect. A subsequent retry with TURN also failed and the guest could no longer obtain a relay address via Test relay. The cause was not established. |
| Local TURN, integration check | With a loopback TURN server and relay-only mode, three consecutive guest sessions joined the same room, saw prior edits and sent changes back. This isolates rejoining from external relay availability. |

All clients ran on one Mac and one physical network. The browser test environment permitted HTTP and HTTPS only. Opening the file directly, using separate Wi-Fi networks, mobile file viewers and large live meetings remain unverified. The external test used a temporary evaluation service. No TURN service or credentials are bundled.

## In-memory load simulation

Run `npm run load`. Each simulated participant writes 25 distinct rectangles. All clients retrieve updates in pages until they have the final revision. The test checks object counts and revision convergence.

| Simulated participants | Edits | Exchanges | Outcome |
| ---: | ---: | ---: | --- |
| 10 | 250 | 260 | All converged |
| 25 | 625 | 650 | All converged |
| 50 | 1,250 | 1,609 | All converged |
| 100 | 2,500 | 6,319 | All converged |

The test excludes internet latency, WebRTC traffic, encryption, disk storage and rendering. It makes no requests to third-party services. The host accepts at most 100 simultaneous guest channels as a resource limit. Sustainable live capacity has not been established.

## Two-network release checklist

1. Extract the ZIP on two computers using different networks. Open Relay.html directly on each.
2. Create a room on the host. Check a wrong password fails, then join with the correct password.
3. Record the connection type under Participants on each device. Draw from both sides, including a long stroke. Move and rotate a group, edit text and send a chat message.
4. Confirm the host and guest see the same board. Briefly disconnect and reconnect the guest while the host stays online.
5. Download a backup, close the meeting and reopen the backup offline. Compare the board with the saved version.
6. Repeat with temporary TURN credentials on both devices and **Require a TURN relay** checked. Confirm both report **TURN relay** and exchange edits again. Record any failures separately from direct connections.
