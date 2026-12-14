const path = require("path");
const { defineConfig, devices } = require("@playwright/test");

// Playwright starts its own backend and frontend on ports of their own, so a
// development server you already have running is left alone. Set E2E_BASE_URL
// (and E2E_API_URL) to test an app that is already running instead.
const API_PORT = 8090;
const WEB_PORT = 3090;
const apiURL = process.env.E2E_API_URL || `http://localhost:${API_PORT}`;
const baseURL = process.env.E2E_BASE_URL || `http://localhost:${WEB_PORT}`;
process.env.E2E_API_URL = apiURL;

module.exports = defineConfig({
  testDir: "./tests/e2e",
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL,
    trace: "retain-on-failure",
    // A fake camera and microphone, so calls work on a machine without either.
    permissions: ["microphone", "camera"],
    launchOptions: {
      args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"],
    },
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        // E2E_CHANNEL=chrome uses an installed Chrome instead of Playwright's.
        ...(process.env.E2E_CHANNEL && { channel: process.env.E2E_CHANNEL }),
      },
    },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : [
        {
          command: "node server.js",
          cwd: path.join(__dirname, "backend"),
          url: `${apiURL}/api/health`,
          reuseExistingServer: false,
          env: {
            PORT: String(API_PORT),
            MONGO_URI: process.env.E2E_MONGO_URI || "mongodb://127.0.0.1:27017/vynora_e2e",
            JWT_SECRET: "e2e-only-jwt-secret-key-123456",
            FRONTEND_URL: baseURL,
            REDIS_URL: "",
            AUTH_RATE_LIMIT: "500",
            FRIEND_RATE_LIMIT: "500",
            PROFILE_RATE_LIMIT: "500",
            NODE_ENV: "development",
          },
        },
        {
          command: "npm start",
          cwd: path.join(__dirname, "frontend"),
          url: baseURL,
          reuseExistingServer: false,
          timeout: 180_000,
          env: {
            PORT: String(WEB_PORT),
            BROWSER: "none",
            REACT_APP_API_URL: `${apiURL}/api`,
            REACT_APP_SOCKET_URL: apiURL,
          },
        },
      ],
});
