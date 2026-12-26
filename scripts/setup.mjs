import { setup } from "../server/db.ts";
await setup();
console.log("Relay database initialized");
