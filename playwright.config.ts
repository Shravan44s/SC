import { defineConfig } from "@playwright/test";

const port = 3300;
/** Runs the production build on its own port, build folder and database, so it never touches a running dev server. */
export default defineConfig({
  testDir: "tests/e2e", timeout: 60_000, workers: 2, reporter: "list",
  use: { baseURL: `http://127.0.0.1:${port}`, channel: "chrome", launchOptions: { args: ["--enable-gpu", "--ignore-gpu-blocklist"] } },
  webServer: { command: `npx next start -H 127.0.0.1 -p ${port}`, url: `http://127.0.0.1:${port}/signin`, reuseExistingServer: false, timeout: 60_000, env: { NEXT_DIST_DIR: ".next-test", APP_DATA_DIR: ".data-test" } },
});
