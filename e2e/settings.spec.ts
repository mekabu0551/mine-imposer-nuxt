import { test, expect } from "@playwright/test";

test.describe("Cell Open Mode Setting (Single vs Double Click/Tap)", () => {
  test("persists double-click setting across reload and enforces double/single open behavior", async ({
    page,
  }) => {
    await page.goto("/");
    await page.locator('html[data-hydrated="true"]').waitFor();

    // 初期状態はシングル選択
    const singleBtn = page.getByTestId("open-mode-single-btn");
    const doubleBtn = page.getByTestId("open-mode-double-btn");
    await expect(singleBtn).toHaveAttribute("aria-pressed", "true");
    await expect(doubleBtn).toHaveAttribute("aria-pressed", "false");

    // ダブル設定へ変更して再読み込み後も保持されることを確認
    await doubleBtn.click();
    await expect(doubleBtn).toHaveAttribute("aria-pressed", "true");

    await page.reload();
    await page.locator('html[data-hydrated="true"]').waitFor();
    await expect(page.getByTestId("open-mode-double-btn")).toHaveAttribute("aria-pressed", "true");

    // CPU Match を開始してダブル設定の動作を確認
    await page.getByTestId("cpu-match-btn").click();
    await page.getByTestId("cpu-diff-easy").click();
    await expect(page.getByTestId("game-board-root")).toBeVisible();

    const cell77 = page.getByTestId("cell-7-7");
    // 1回目のクリックでは開かない
    await cell77.click();
    await expect(cell77).not.toBeDisabled();

    // ダブルクリック（2回目のクリック）で開く
    await cell77.dblclick();
    await expect(cell77).toBeDisabled();

    // 対戦画面からシングル設定へ切り替えると1回クリックで開く
    await page.getByTestId("board-open-mode-toggle-btn").click();
    await expect(page.getByTestId("board-open-mode-toggle-btn")).toContainText("SINGLE");

    const cell00 = page.getByTestId("cell-0-0");
    if (!(await cell00.isDisabled())) {
      await cell00.click();
      await expect(cell00).toBeDisabled();
    }
  });
});
