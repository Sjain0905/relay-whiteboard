# Relay Whiteboard

Draw together on a private board hosted by one person in the meeting. Only the host downloads Relay. Everyone else joins in a browser with a link or QR code and a room password. After download, Relay works on a local network without an internet connection, subscription, sign-up or cloud database.

![Relay sample board with four connected sticky notes and two collaborators](docs/relay.png)

## Download

Use a **Relay ZIP** from [the latest release](https://github.com/Sjain0905/relay-whiteboard/releases/latest). GitHub’s automatic “Source code” downloads are for developers. The ZIPs below include the app, Node.js 24 and SQLite. Extract the entire folder before launching.

| Host computer | Download | Start |
|---|---|---|
| Windows, most Intel or AMD PCs | [Windows x64](https://github.com/Sjain0905/relay-whiteboard/releases/latest/download/Relay-Windows-x64.zip) | Double-click `Start Relay.cmd` |
| Windows on ARM | [Windows ARM64](https://github.com/Sjain0905/relay-whiteboard/releases/latest/download/Relay-Windows-arm64.zip) | Double-click `Start Relay.cmd` |
| Mac with Apple silicon | [macOS ARM64](https://github.com/Sjain0905/relay-whiteboard/releases/latest/download/Relay-macOS-arm64.zip) | Open `Start Relay.command` |
| Intel Mac | [macOS x64](https://github.com/Sjain0905/relay-whiteboard/releases/latest/download/Relay-macOS-x64.zip) | Open `Start Relay.command` |
| Linux, Intel or AMD | [Linux x64](https://github.com/Sjain0905/relay-whiteboard/releases/latest/download/Relay-linux-x64.zip) | In the extracted Relay folder run `bash "Start Relay.sh"` |
| Linux on 64-bit ARM | [Linux ARM64](https://github.com/Sjain0905/relay-whiteboard/releases/latest/download/Relay-linux-arm64.zip) | In the extracted Relay folder run `bash "Start Relay.sh"` |

Check **About This Mac → Chip** or **Windows Settings → System → About → System type**. Linux `uname -m` returns `x86_64` for x64 and `aarch64` for ARM64. Choose a current desktop OS that supports Node.js 24. Linux packages require glibc. Guests can use a recent Chrome, Safari, Edge or Firefox browser on a laptop, tablet or phone.

The launch scripts are unsigned. Download from this repository, check [SHA256SUMS.txt](https://github.com/Sjain0905/relay-whiteboard/releases/latest/download/SHA256SUMS.txt) and inspect the launcher before use. Run `Get-FileHash .\Relay-Windows-x64.zip` in PowerShell, `shasum -a 256 filename.zip` on macOS or `sha256sum filename.zip` on Linux, substituting your file name. If your OS blocks the launcher, use the [source setup](#run-from-source) instead of turning off security controls.

## Host and join

![Three steps to start the host, create a board and join in a browser](docs/connect.png)

1. **Host** — Start Relay and choose **2** for a trusted private network. Choose **1** for solo use with no guest listener. Keep the terminal open and the computer awake. The host browser opens at [http://127.0.0.1:8797](http://127.0.0.1:8797). Open that address manually if needed.
2. **Create** — Choose **Create board**, enter a unique board name and a new password of at least eight characters. Check **Start with a sample brainstorm** to try the example. Only the host can create boards.
3. **Invite** — On the board choose **Share**. Send **Copy board link** or show the QR code. Give the room password separately. The invite contains the room ID, never the password. The host’s 127.0.0.1 address only works on the host computer.
4. **Guests** — Connect to the same private network and open the invite, or enter the terminal’s **Guests** address in a browser and use the original board name. Enter the password. No installation needed. Set your display name under **Participants**.
5. **Finish** — Wait for **All changes saved**. Guests can leave from the board menu. The host can stop Relay with **Ctrl+C**. To resume, start it on the same computer and OS account, choose **Join board** and use the original board name and password.

**Network privacy.** Default LAN mode uses unencrypted HTTP. Use a trusted private network and a unique password. For sensitive sessions, use a trusted TLS certificate or an encrypted private network. Do not forward port 8797 to the internet. Anyone with the password can edit or clear the board. The host controls the data and can read it. There is no account recovery.

### Joining from another location

Zoom or Google Meet alone does not connect the participants’ networks. For a remote meeting, put the host and guests on the same private VPN, such as [Tailscale](https://tailscale.com/kb/1017/install), with permission to reach the host on TCP port 8797. Select the host’s private VPN **IPv4** address with `RELAY_HOST` and start in network mode. The link and QR code will use that address. The VPN may require its own account.

Example commands from the extracted Relay folder, using an example address that you must replace with the host’s VPN address.

**Windows PowerShell**

```powershell
$env:RELAY_HOST = "100.101.102.103"
.\node.exe relay.mjs --lan --open
```

**macOS or Linux**

```sh
RELAY_HOST=100.101.102.103 ./node relay.mjs --lan --open
```

## Drawing and meetings

Use **?** to see the shortcuts. Select with **V**, pan with **H**, draw with **P**, erase with **E**, add notes with **N**, type with **T**, draw shapes with **R** and connect ideas with **A**. Use **L** for the laser pointer and **F** for presentation mode.

Drag a selection box or Shift-click to select several objects. Use the handles to move, resize and rotate your selection. Duplicate, delete or change layer order from the toolbar. The board includes a shared timer, chat, following, undo, redo and PNG export. A PNG is a picture, not an editable backup.

## Storage, backups and updates

- Relay stores board data and chat in `~/.relay-whiteboard/boards.sqlite` on macOS and Linux or `%USERPROFILE%\.relay-whiteboard\boards.sqlite` on Windows. The terminal prints the actual path. The file is not encrypted by Relay. Protect it with OS access controls and disk encryption.
- Stop Relay and copy the **whole data directory** to back it up. To restore, stop Relay, save a separate copy of the current directory, and put the backup at the same path. Never share a running SQLite file between hosts.
- Install an update by extracting the new ZIP into a separate folder and running the new launcher under the same account. Saved boards remain outside the application folder. Earlier hosted boards do not automatically transfer into this edition.
- Session passes expire after 24 hours. Rejoin with the password. When connectivity drops, leave the tab open until pending edits have synced. If two people edit the same object the last saved version wins. Distinct objects sync independently.

## Troubleshooting

| Symptom | What to check |
|---|---|
| No Guests link | Choose option 2 and connect to a private IPv4 network. Restart after changing Wi-Fi or VPN. |
| Guests cannot reach the board | Check the host is awake, the terminal is open and both devices can reach each other. Guest Wi-Fi often isolates devices. Use a trusted network and allow Relay only on that private network. |
| Multiple network adapters | Set `RELAY_HOST` to the desired address assigned to this computer. Relay binds to one private interface and loopback. |
| Port in use | Stop an earlier Relay instance or set `PORT` to a free port such as 8800 before launch. Use the newly printed URL. |
| Clipboard blocked | Select the address in Share and copy manually, or scan the QR code. |
| Password rejected | Verify the original name and password. After repeated attempts wait five minutes. |
| Reconnecting | Keep the tab open, restart the host on the same address and rejoin if prompted. Never close a tab with unsaved edits. |

## Run from source

Use [Node.js 24](https://nodejs.org/) and npm. Git is optional if you download and extract the source archive.

```sh
git clone https://github.com/Sjain0905/relay-whiteboard.git
cd relay-whiteboard
npm ci
npm run build
npm run lan
```

For solo use replace the last command with `npm start`. Open the **Host** address printed in the terminal. No environment file, API key or database installation is required.

| Setting | Default and effect |
|---|---|
| `PORT` | 8797 for host and guests |
| `RELAY_HOST` | First private IPv4 interface in network mode. Supports RFC 1918 addresses and 100.64.0.0/10. |
| `LOCAL_STORE` | Local data folder. Set to an absolute path for a different data directory. `memory://` discards everything on shutdown. |
| `RELAY_CERT`, `RELAY_KEY` | Set both to local PEM file paths for HTTPS on the guest interface. The certificate must be trusted by guests and valid for the selected IP. Loopback stays local HTTP. |

The React and TypeScript client renders SVG. The Node.js server serves local fonts and assets, validates requests with Zod and commits changes to SQLite. Client polling loads revisions in pages. Cursor presence lives in memory.

## Tests and capacity

Plan for **10–25 active editors per board** for a first meeting. This is a practical starting point, not a seat limit. Hardware, drawing size, browser speed and Wi-Fi matter. Test your own setup before a larger session. [Read the load results and security review](docs/testing.md).

```sh
npm test
npm audit
npm run test:lan
npm run load
```

Build first. The main test command uses local temporary databases. The optional LAN check briefly opens an isolated test host on a private interface. The load test runs on loopback only, needs no production credentials and can use substantial CPU. Test ports are 18979, 18980, 18983 and 18987.

### Building the downloads

Run `npm run pack` in a clean checkout after `npm ci`. The portable folder is `build/Relay`. To produce the six release ZIPs, download the official archives named in [scripts/node-sha256.txt](scripts/node-sha256.txt) from [Node.js 24.24.0](https://nodejs.org/dist/v24.24.0/). With Python 3.9+ run `python3 scripts/releases.py /path/to/archives`. It verifies each runtime checksum and writes packages and checksums to `build/releases`. Font and runtime licenses travel with the packages.
