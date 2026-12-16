import { rmSync } from "node:fs";
import path from "node:path";
// Removes only the embedded database. A Postgres server set through DATABASE_URL is never touched.
rmSync(path.join(process.cwd(), ".data", "pglite"), { recursive: true, force: true });
console.log("Embedded database removed. It is rebuilt the next time the app starts.");
