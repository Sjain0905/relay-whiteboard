# Relay Whiteboard

Relay is a shared SVG canvas for project meetings and workshops. Create a board with a unique name and a password, then share its link and send the password separately. Participants can join without creating accounts.

- Draw with a pen or marker. Add text, sticky notes, shapes and labeled arrows.
- Select one or more objects, move, resize, rotate, duplicate and reorder them.
- Follow a participant, use the laser pointer, start a shared timer or chat during a meeting.
- Reopen a board by name or link. Wait for **All changes saved** before closing the tab.

## Run locally

Install Node.js 24, then run the following commands.

```sh
npm ci
npm run build
npm test
LOCAL_STORE=.local-db npm start
```

Open [localhost](http://127.0.0.1:8797/). The local server uses embedded PostgreSQL via PGlite. Omit LOCAL_STORE for a disposable session. If DATABASE_URL or POSTGRES_URL is set, the local server uses that PostgreSQL database instead. Initialize a dedicated external database with `npm run db:setup` before using it. Tests always use isolated local databases.

## Deploy on Vercel

1. Import this repository with the Other framework preset and Node.js 24.
2. Connect an empty PostgreSQL database and set the pooled TLS connection string as DATABASE_URL or POSTGRES_URL. Keep credentials in Vercel environment settings. Use separate databases for preview and production.
3. Deploy. The build creates the static client in dist and initializes the database tables and indexes. The database role needs schema creation privileges. The build fails if the database is unavailable.
4. On the preview, create a room, join from another browser, draw from both and reload. Verify password rejection and recovery of saved changes before promoting the deployment.

## How sync works

React and TypeScript render the canvas. Node.js functions validate inputs with Zod. Each write transaction assigns increasing revisions within a room. Clients poll for changes, read paginated snapshots, and retry pending changes while the tab stays open. Concurrent edits to different objects are independent. For the same object, the last committed write wins.

Room passwords use salted scrypt verifiers. Each participant gets a revocable 24-hour session. Board links contain no password. Everyone with room access can edit the board. No account recovery is available. Stored boards and chat are readable by the database operator and persist until removed. Use a unique password and avoid sensitive content. Monitor database usage and function limits before inviting large groups.

## Checks

`npm run build` type-checks the client and server and bundles the UI. `npm test` covers geometry, permissions, board isolation, concurrent edits, client recovery, large drawings, chat, timers and restart persistence. Run `npm audit` to check dependency advisories.

Font licenses for Inter, Kalam and Caveat are included in public/fonts.
