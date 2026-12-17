import { defineConfig } from "vitest/config";
import path from "node:path";
export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src"), "server-only": path.resolve(__dirname, "tests/stubs/server-only.ts") } },
  test: { include: ["tests/unit/**/*.test.ts"], // Unit tests cover every stop, including ones switched off in the app. features.test.ts checks the switch itself.
    env: { NEXT_PUBLIC_DISABLED_STOPS: "" }, testTimeout: 60_000, hookTimeout: 120_000 },
});
