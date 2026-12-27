# Relay Whiteboard

[**Download Relay for desktop**](https://github.com/Sjain0905/relay-whiteboard/releases/latest/download/Relay-Meetings.zip) · [Releases](https://github.com/Sjain0905/relay-whiteboard/releases) · [Test results](docs/testing.md)

Relay is a shared whiteboard for project discussions, Zoom calls and Google Meet sessions. Everyone opens the same downloadable HTML app on their own computer. One person hosts the meeting. Others join with a meeting ID and password. No account, database, VPN, shared Wi-Fi or app server to install.

![Example project kickoff board with four notes, arrows and two collaborators](docs/relay.png)

## Start a meeting

![Illustrated steps for opening the app, creating a room and joining by ID](docs/connect.png)

1. **Everyone** downloads [Relay-Meetings.zip](https://github.com/Sjain0905/relay-whiteboard/releases/latest/download/Relay-Meetings.zip), extracts the folder and opens **Relay.html** in a current desktop browser such as Chrome or Edge. Use the same download on Windows, macOS or Linux. GitHub’s automatic source archives are for developers.
2. **The host** chooses **Create room**, enters a display name and sets a unique password of at least 10 characters. Under **Board options & saved boards**, optionally name the board or select the project kickoff template. Choose **Create & Enter**.
3. **The host** copies the meeting ID from **Share**. Send it in your meeting chat and share the password separately. Leave Relay open and keep the host computer awake. The ID identifies this session only.
4. **Guests** open their own copy of Relay.html and choose **Join room**. Enter a display name, the 12-character meeting ID and the password. Hyphens and spaces in the ID are optional. Everyone who joins can edit.
5. **At the end**, wait for edits to sync. The host should choose **Relay → Download backup** for an editable copy. Choose **Relay → Leave or switch board** to exit. When the host leaves, the live meeting ends.

Keep using Zoom or Meet for voice and video. Relay handles the canvas, cursors, chat and meeting tools.

## Keep your work

- The host’s browser automatically saves an encrypted snapshot including board chat. Guests sync with the host. Their browsers do not automatically keep a board backup. The last display name is stored separately on each device.
- **Download backup** saves a password-protected `.relay` file. Store the password separately. Relay cannot reset it. **Export PNG** produces an ordinary unencrypted image of the canvas.
- To resume, choose **Create room → Board options & saved boards → Start from**. Pick a saved time or **Open a .relay file** and select the backup (up to 20 MB). Enter the original password. Reopening online creates a new ID. Only open one host copy of an autosave at a time.
- For solo use without internet, choose **Work offline by myself** under board options. You can reopen this board online later.
- [Local file storage varies between browsers](https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage). Moving the HTML file, switching browsers, clearing storage, private browsing or storage limits can make autosaves unavailable. Keep a downloaded backup for important sessions.

## Use the board

| Goal | Controls |
| --- | --- |
| Draw | P for freehand with smooth, raw and marker brushes. E for eraser. |
| Diagram | R for 12 shapes. A for straight, curved and elbow arrows with different heads. |
| Write | T for text, N for a sticky note. Double-click to edit. |
| Select | V and drag a box or Shift-click multiple objects. Ctrl/Cmd+A selects all. |
| Transform | Drag the selection, resize with handles or rotate. Arrow keys nudge. Ctrl/Cmd+D duplicates. Delete removes. |
| Change stacking | Open Layers or use [ and ]. Add Shift to go all the way back or front. |
| Navigate | Hold Space to pan. Use 1 to fit, 0 to reset zoom and ? for shortcuts. |
| Present | F for presentation mode, L for laser pointer. Use Participants to follow a teammate. |

## Connecting over the internet

Relay uses [PeerJS Cloud](https://peerjs.com/server/getting-started) for meeting discovery and WebRTC data channels for communication between each guest and the host. The browser can use STUN or [TURN relays](https://webrtc.org/getting-started/turn-server) for network traversal. Internet meetings depend on those services, the networks involved and the host staying connected. Corporate firewalls, service outages or browser restrictions may prevent a connection. A VPN or port forwarding is not part of setup.

Relay encrypts board messages and backups with Web Crypto using AES-GCM and separate password-derived keys. Room IDs and network metadata can be visible to connection services. WebRTC peers may learn each other’s IP addresses. Treat the ID and password as private. Use a new password for each project. Participants can read and change the board and chat. Display names are self-chosen.

**Capacity** depends on host bandwidth, device performance and drawing activity. Use a small group first. The [100-participant simulation](docs/testing.md) exercises the sync logic in memory. It does not establish an internet meeting capacity.

## Troubleshooting

| Symptom | What to try |
| --- | --- |
| Browser displays code or a file preview | Extract the ZIP fully. Open Relay.html with a current desktop browser. Phone file viewers may block scripts. |
| Unable to reach the meeting service | Check internet access and [PeerJS status](https://status.peerjs.com/). Use solo offline mode if needed. |
| Unable to join | Confirm everyone has Relay 3, the host still has the board open and the ID is current. Recheck the case-sensitive password. Try a different permitted network if WebRTC is blocked. |
| Reconnecting | Keep the tab open while the host reconnects. A restarted meeting will have a new ID. Unsynced guest changes may be lost on exit. |
| Autosave failed | Download a backup before leaving. Free browser storage or use another browser after saving a copy. |

## Build from source

Developers need Node.js 24 and npm. The end-user download includes the app, fonts and runtime dependencies in one HTML file.

```sh
npm ci
npm test
npm run load
npm run build
```

Open `dist/Relay.html`. To create and verify the downloadable archive, install the `zip` and `unzip` command-line utilities and run `npm run package`. The output is `dist/Relay-Meetings.zip`.

React and TypeScript power the editor. Custom SVG paths render pen strokes and shapes. PeerJS manages WebRTC connections. Zod validates incoming data. The host maintains the current version of each object in memory. Concurrent edits to the same object resolve in the order the host receives them.

**Upgrading from Relay 2** — Keep your previous folder and board data if you need them. Relay 3 does not read or erase SQLite files. Previous room links and QR codes belong to [Relay 2](https://github.com/Sjain0905/relay-whiteboard/releases/tag/v2.0.0).
