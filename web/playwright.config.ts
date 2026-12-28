import { defineConfig, devices } from "@playwright/test";

/** web 서버와, 테스트가 필요할 때만 띄우는 가짜 backend 의 포트다. 개발 서버의 포트와 겹치지 않게 둔다. */
const WEB_PORT = 3100;
export const BACKEND_PORT = 8180;

export default defineConfig({
  testDir: "test/browser",
  // 가짜 backend 의 포트가 하나라 한 번에 하나씩 돌린다.
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop", use: devices["Desktop Chrome"] },
    // 배치를 보는 테스트만 휴대폰 폭에서도 돈다. 제목 끝에 @mobile 을 붙인다.
    { name: "mobile", use: devices["Pixel 7"], grep: /@mobile/ },
  ],
  // 빌드한 화면을 띄운다. 먼저 `pnpm build` 를 돌린다.
  webServer: {
    command: `pnpm start --port ${WEB_PORT}`,
    url: `http://localhost:${WEB_PORT}/healthz`,
    env: { BACKEND_URL: `http://localhost:${BACKEND_PORT}` },
  },
});
