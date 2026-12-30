import { test, expect } from "@playwright/test";

test.describe("Mobile Viewport Gameplay", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test("fits home screen and game board within mobile viewport without horizontal overflow and supports tap open/flag", async ({
    page,
  }) => {
    await page.goto("/");
    await page.locator('html[data-hydrated="true"]').waitFor();

    // ホーム画面で横スクロールが発生していないこと
    const homeOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(homeOverflow).toBe(false);

    // CPU Match を開始
    await page.getByTestId("cpu-match-btn").click();
    await expect(page.getByTestId("cpu-match-modal")).toBeVisible();
    await page.getByTestId("cpu-diff-easy").click();

    const boardFrame = page.getByTestId("board-frame");
    await expect(boardFrame).toBeVisible();

    // ゲーム画面で横スクロールが発生しておらず、盤面が画面幅に収まっていること
    const gameOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(gameOverflow).toBe(false);

    const frameBox = await boardFrame.boundingBox();
    expect(frameBox).not.toBeNull();
    expect(frameBox!.x).toBeGreaterThanOrEqual(0);
    expect(frameBox!.x + frameBox!.width).toBeLessThanOrEqual(375);

    // FLAG モードに切り替えてタップでフラッグ設置・解除ができること
    await page.getByTestId("action-mode-flag-btn").click();
    const cell00 = page.getByTestId("cell-0-0");
    await cell00.click();
    await expect(cell00).toContainText("🚩");
    await cell00.click();
    await expect(cell00).not.toContainText("🚩");

    // OPEN モードに戻してタップでマスを開封できること
    await page.getByTestId("action-mode-open-btn").click();
    const cell77 = page.getByTestId("cell-7-7");
    await cell77.click();
    await expect(cell77).toBeDisabled();
  });
});
