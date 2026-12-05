import { defineConfig, devices } from "@playwright/test";
import os from "node:os";
import path from "node:path";

const isLive = Boolean(process.env.E2E_LIVE);
const e2eDataDir = process.env.E2E_DATA_DIR || path.join(os.tmpdir(), `bukusaksi-e2e-${process.pid}`);
process.env.E2E_DATA_DIR = e2eDataDir;

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 45_000,
  expect: { timeout: 10_000 },
  workers: 1,
  fullyParallel: false,
  reporter: "list",
  use: {
    baseURL: isLive ? "https://bukusaksi.vercel.app" : "http://127.0.0.1:3100",
    trace: "off",
  },
  projects: [
    {
      name: "desktop",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1280, height: 800 },
      },
    },
    {
      name: "mobile",
      use: {
        ...devices["Pixel 7"],
        viewport: { width: 390, height: 844 },
        hasTouch: true,
        isMobile: true,
      },
    },
  ],
  webServer: isLive
    ? undefined
    : {
        command: "npx next start -p 3100 -H 127.0.0.1",
        port: 3100,
        reuseExistingServer: false,
        timeout: 60_000,
        env: {
          ...process.env,
          BUKUSAKSI_DATA_DIR: e2eDataDir,
          SUPABASE_URL: "",
          SUPABASE_SERVICE_ROLE_KEY: "",
          SUPABASE_ANON_KEY: "",
          ILMU_API_KEY: "",
          SHOP_NAME: "Kedai Ujian",
        },
      },
});
