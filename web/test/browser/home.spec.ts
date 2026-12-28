import { createServer } from "node:http";
import { expect, test } from "@playwright/test";
import { BACKEND_PORT } from "../../playwright.config.ts";
import type { SystemInfoResponse } from "../../src/lib/contract.generated.ts";

const info: SystemInfoResponse = {
  application: "starter",
  serverTime: "2026-01-02T03:04:05Z",
};

/** 계약에 맞는 답을 주는 가짜 backend 를 run 이 도는 동안만 띄운다. */
async function withBackend(run: () => Promise<void>): Promise<void> {
  const server = createServer((_, response) => {
    response.end(JSON.stringify(info));
  });
  await new Promise<void>((resolve) =>
    server.listen(BACKEND_PORT, () => resolve()),
  );
  try {
    await run();
  } finally {
    server.closeAllConnections();
    server.close();
  }
}

test("backend 가 떠 있으면 애플리케이션 이름과 서버 시각을 보인다", async ({
  page,
}) => {
  await withBackend(async () => {
    await page.goto("/");
    const status = page.getByTestId("backend-status");
    await expect(status).toContainText(`Connected to ${info.application}`);
    await expect(status).toContainText(info.serverTime);
  });
});

test("backend 가 꺼져 있으면 연결되지 않았다는 것과 할 일을 보인다", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByTestId("backend-status")).toHaveText(
    "Not connected. Start the backend and reload this page.",
  );
});

test("첫 화면이 가로로 넘치지 않는다 @mobile", async ({ page }) => {
  await withBackend(async () => {
    await page.goto("/");
    await expect(page.getByTestId("backend-status")).toBeVisible();
    // 휴대폰에서는 넘친 만큼 window.innerWidth 도 커져 넘침이 가려진다. 그래서 clientWidth 와 견준다.
    const overflow = await page.evaluate(() => {
      const { scrollWidth, clientWidth } = document.documentElement;
      return scrollWidth - clientWidth;
    });
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
