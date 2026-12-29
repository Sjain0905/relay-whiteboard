# Relay Whiteboard

[**Download Relay for desktop**](https://github.com/Sjain0905/relay-whiteboard/releases/latest/download/Relay-Meetings.zip) · [Releases](https://github.com/Sjain0905/relay-whiteboard/releases) · [Test results](docs/testing.md)

Relay is a shared whiteboard for project discussions, Zoom calls and Google Meet sessions. Everyone opens the same downloadable HTML app on their own computer. One person hosts the meeting. Others join with a meeting ID and password. No account, database, VPN, shared Wi-Fi or app server to install.

![Example project kickoff board with four notes, arrows and two collaborators](docs/relay.png)

[Download and open](#download-and-open) · [Host](#host-a-meeting) · [Join](#join-a-meeting) · [Drawing tools](#draw-and-edit) · [Meeting tools](#run-a-session) · [Save and reopen](#save-and-reopen) · [Troubleshooting](#troubleshooting) · [Developer setup](#build-from-source)

## Download and open

**Everyone, including the host, needs a copy of Relay.** If you have a room ID already, download the app once and go straight to [Join a meeting](#join-a-meeting). Keep Zoom or Google Meet open for voice and video.

![Download the ZIP, create a room and invite a guest](docs/connect.png)

1. Download [**Relay-Meetings.zip**](https://github.com/Sjain0905/relay-whiteboard/releases/latest/download/Relay-Meetings.zip). You can also find it under **Releases → Latest → Assets**. GitHub’s **Code → Download ZIP** gives you the developer source.
2. Extract the archive. Inside the **Relay** folder you’ll find `Relay.html` and `START-HERE.txt`.
3. Open **Relay.html** in a current desktop browser with JavaScript enabled. The opening screen has **Create room** and **Join room** buttons. Keep the extracted folder in the same place for future meetings.

| Device | How to open the app |
| --- | --- |
| Windows | Right-click the ZIP, choose **Extract All**, then double-click **Relay.html**. |
| macOS | Double-click the ZIP in Finder, open the extracted folder and double-click **Relay.html**. |
| Linux | Extract the ZIP in your file manager, then open **Relay.html** with a browser. |

If the file opens as code, right-click it and use **Open With** to choose a browser. A desktop browser is recommended. Some mobile file viewers block scripts. No terminal, Node.js installation or database setup is needed to use the download.

## Host a meeting

![Illustrated example of the Create room form, Share board panel and Join room form with a sample ID](docs/meeting-guide.png)

1. Select **Create room**. Enter the display name your teammates should see next to your cursor.
2. Set a unique room password with at least 10 characters. Keep a copy somewhere safe. The same password unlocks your saved board.
3. Optionally expand **Board options & saved boards**. Leave **Start from** on **New board**, enter a **Board name** such as *Sprint planning* and choose **Use the project kickoff template** if you want an example. Leave **Work offline by myself** unchecked for a shared session.
4. Click **Create & Enter**. In **Share board**, click **Copy meeting ID**. You can reopen this panel with **Share** at the top right.
5. Send the ID to your guests. Use **Copy password** and send the password separately through a private channel. Confirm guests appear under **Participants** when they join.

> **Keep the host tab open and the computer awake.** The host’s browser coordinates the live board. Closing or refreshing it ends the session. Reopening a saved board creates a new ID.

### Invitation you can paste into a meeting chat

> Download [Relay](https://github.com/Sjain0905/relay-whiteboard/releases/latest/download/Relay-Meetings.zip), extract the ZIP and open Relay.html. Choose **Join room** and enter your name and meeting ID **[paste ID here]**. I’ll send the password separately. Keep this call open for audio.

## Join a meeting

1. Open your own copy of **Relay.html** and select **Join room**.
2. Enter your name, the **Meeting ID** and the **Room password** from the host. The ID has 12 characters, for example `ABCD-EFGH-JKLM`. Use the real ID from your host. Spaces and hyphens are optional, and the password is case-sensitive.
3. Click **Join room**. Look for your initials and the host’s initials in the top-right corner. Open **Participants** to see who else is present.
4. Press **1** to fit all the content on screen. If you need to see exactly where a teammate is working, click **Follow** next to their name.
5. Before leaving, check the status icon next to the board title. Wait for **Synced with host**, then choose **Relay → Leave or switch board**. Ask the host for a backup if you need an editable copy.

Guests can work from a different network. Only the host needs to keep the board open for the full meeting. Anyone who joins can edit and delete objects, so share credentials only with people you trust.

## Draw and edit

The left toolbar contains the drawing tools. The top left contains the board menu and save status. Meeting controls are at the top right. Look along the bottom for layers, undo, redo, zoom and keyboard help.

| Tool | Key | How to use it |
| --- | --- | --- |
| Select | **V** | Click an object, drag a selection box on empty space or Shift-click to add and remove objects. |
| Pan | **H** | Drag the canvas. Hold **Space** to pan temporarily while using another tool. |
| Draw | **P** | Choose **Smooth**, **Raw** or **Marker**, then pick a color and line width. Drag to sketch or highlight. |
| Eraser | **E** | Drag over objects to remove them. Undo if you erase something by mistake. |
| Sticky note | **N** | Pick a paper color, click the canvas and type. Use **Shift+Enter** for another line and **Enter** to finish. |
| Text | **T** | Click to type or drag out a text box. Double-click an existing label to edit it. |
| Shapes | **R** | Choose one of 12 shapes and a fill style. Drag to size it. Hold **Shift** for equal width and height. Double-click to add a label. |
| Arrow | **A** | Choose a straight, curved or elbow path and a line, single arrow or double arrow. Drag between points. Hold **Shift** to snap to 45-degree increments. |
| Laser pointer | **L** | Point out part of the board during a discussion without adding a permanent line. |

### Move, resize and reorder objects

Select one or more objects with **V**. Drag the selection to move it. Drag a corner to resize, or hold **Shift** to keep the proportions of a single object. Drag the rotation handle to turn the selection. **Shift** snaps rotation to 15-degree increments. The action bar also has a **Rotate 90°** button.

For an object hidden behind another, open **Layers** in the lower left and select it by name. Choose **Bring forward** or **Send backward** for one step, or **Bring to front** or **Send to back** to move it all the way. Use **Format** on a single selection to change its appearance.

| Action | Shortcut |
| --- | --- |
| Select all / duplicate | Ctrl+A / Ctrl+D |
| Undo / redo | Ctrl+Z / Ctrl+Shift+Z |
| Nudge 1 or 10 units | Arrow key / Shift+Arrow key |
| Move backward / forward one layer | `[` / `]` |
| Send to back / bring to front | Shift+`[` / Shift+`]` |
| Delete selected objects | Delete or Backspace |
| Fit board / reset zoom | **1** / **0** |
| Zoom in / out | **+** / **-** |
| Present / exit or deselect | **F** / **Esc** |
| Open shortcut list | **?** |

Use **Command** in place of **Ctrl** on a Mac. Finish typing in text fields before using drawing shortcuts.

## Run a session

Try a five-minute project kickoff with the template.

1. **Set the goal.** Double-click the central label and write the question your team wants to answer.
2. **Collect ideas.** Open **Meeting timer**, select **5m** and click **Start for everyone**. Ask each person to add a sticky note. The timer can be paused, resumed or reset.
3. **Discuss.** Open **Participants** and choose **Follow** next to the presenter’s name. Click **Stop** to return to independent navigation. Use the laser pointer to highlight each idea.
4. **Record decisions.** Move related notes together, connect them with arrows and use **Board chat** to record owners or next steps. Chat messages are saved with the board.
5. **Wrap up.** Press **1** to see the full board and **F** for presentation mode. Press **Esc** to exit. Download an editable backup and export a PNG if you need an image for meeting notes.

> **Clear canvas** removes drawings and notes for everyone. To start a separate board, save your work and use **Leave or switch board** instead.

## Save and reopen

| Option | What it keeps | Where to find it |
| --- | --- | --- |
| Automatic save | Encrypted board and chat in the host’s browser | **Create room → Board options & saved boards → Start from**, listed by save time |
| Editable backup | Password-protected `.relay` file that can move between computers | Host chooses **Relay → Download backup** |
| PNG image | Unencrypted image of the canvas for sharing or meeting notes | **Relay → Export PNG** |

### Finish and resume a shared board

1. Ask guests to finish editing and wait for sync. On the host, check for **Saved on this device** next to the title. Download a backup before closing the meeting.
2. When ready to finish, choose **Relay → Leave or switch board** and confirm that the meeting should end.
3. Next time, open **Relay.html**, choose **Create room** and expand **Board options & saved boards**.
4. Under **Start from**, select a saved time or choose **Open a .relay file** and select a backup up to 20 MB. Enter your display name and the original backup password. Relay cannot reset a forgotten password.
5. Click **Create & Enter** and share the new meeting ID. An old ID cannot reopen a board.

### Work offline

Under **Create room → Board options & saved boards**, choose a new or saved board and check **Work offline by myself**. Enter your name and password, then click **Open offline**. To collaborate later, save the board and reopen it with the offline option unchecked.

[Local file storage varies between browsers](https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage). Moving the HTML file, switching browsers, clearing storage, private browsing or storage limits can make autosaves unavailable. Keep a downloaded backup for important sessions. Open only one host copy of an autosave at a time.

## Connecting over the internet

**Start with just the ID and password.** You can be on different Wi-Fi networks. Leave **Connection options** closed for the first try. No VPN, port forwarding, account or database is required. Keep the host tab open and the computer awake.

[PeerJS Cloud](https://peerjs.com/server/getting-started) helps the browsers find each other. WebRTC tries to connect each guest to the host directly, with STUN services from Google and Cloudflare to help discover network addresses. If a firewall or router prevents that connection, a meeting ID alone cannot get around it.

### When a direct connection fails

1. Confirm the host is online, the ID is current and PeerJS is reachable. Try another permitted connection, such as a phone hotspot.
2. If needed, obtain **temporary [TURN relay](https://webrtc.org/getting-started/turn-server) credentials** from a trusted provider or network administrator. Relay includes no shared TURN account. Provider costs and expiry times vary.
3. On the affected device, open **Connection options** before creating or joining the meeting. Enter the TURN URL (or several separated by commas), username and credential. Use the values issued for WebRTC, never an API key or your room password. Relay keeps these settings in the current tab and excludes them from backups. If configuring only the host is insufficient, configure the guest too.
4. Choose **Test relay** to check whether your browser can obtain a relay address. This checks one end only. Leave **Require a TURN relay** off for automatic choice between direct and configured relay paths. Enable it to test a relay path exclusively.
5. Join, open **Participants** and look for **Direct** or **TURN relay**. The host sees counts for multiple guests. If the browser omits connection statistics, Relay shows **Route unavailable**. Draw something on each side to check that edits travel both ways.

Relay encrypts board messages and backups with Web Crypto using AES-GCM and separate password-derived keys. Room IDs and network metadata can be visible to connection services. WebRTC peers may learn each other’s IP addresses. Treat the ID and password as private. Use a new password for each project. Participants can read and change the board and chat. Display names are self-chosen.

**Meeting size** depends on host bandwidth, device performance and drawing activity. Use a small group first. The [100-participant simulation](docs/testing.md) exercises the sync logic in memory. It does not establish an internet meeting capacity.

## Troubleshooting

| Symptom | What to try |
| --- | --- |
| Browser displays code or a file preview | Extract the ZIP fully. Open Relay.html with a current desktop browser. Phone file viewers may block scripts. |
| The board looks empty | Press **1** to fit all objects. Check **Participants** and confirm you joined the host’s current room. |
| I only see old save times | Use the original browser and file location, or import a downloaded backup. Guest browsers do not automatically save the host’s board. |
| Unable to reach the meeting service | Check internet access and [PeerJS status](https://status.peerjs.com/). Use solo offline mode if needed. |
| Unable to join | Confirm everyone has Relay 3, the host still has the board open and the ID is current. Recheck the case-sensitive password. Try a different permitted network if WebRTC is blocked. |
| No relay was reachable | Check the URL, credential expiry, provider quota and permitted network transports. A successful relay test on the host alone does not guarantee the guest can connect. |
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
