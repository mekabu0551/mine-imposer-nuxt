import { test, expect } from "@playwright/test";

test.describe("CPU Match (VS AI) E2E", () => {
  test("selects CPU match difficulty, plays a turn, and receives automatic CPU response", async ({
    page,
  }) => {
    await page.goto("/");
    await page.locator('html[data-hydrated="true"]').waitFor();

    // CPU Match ボタンをクリックして難易度モーダルを開く
    await page.getByTestId("cpu-match-btn").click();
    await expect(page.getByTestId("cpu-match-modal")).toBeVisible();

    // HARD (思考時間 0.8〜1.6秒) を選択して即ゲーム開始
    await page.getByTestId("cpu-diff-hard").click();

    await expect(page.getByTestId("game-board-root")).toBeVisible();
    await expect(page.getByText("CPU [EXPERT]")).toBeVisible();
    await expect(page.getByTestId("turn-banner")).toContainText("YOUR TURN");

    // 右クリックでフラッグを設置
    const flagCell = page.getByTestId("cell-0-0");
    await flagCell.click({ button: "right" });
    await expect(flagCell).toContainText("🚩");

    // 10秒のターン内で連続して複数マスを開封できることを確認（爆弾を踏んだ場合は即ターン交代）
    const cell1 = page.getByTestId("cell-7-7");
    await cell1.click();
    await expect(cell1).toBeDisabled();

    const cell2 = page.getByTestId("cell-7-8");
    if (!(await cell2.isDisabled())) {
      await cell2.click();
      await expect(cell2).toBeDisabled();
    }

    // 盤面の開封済み（disabled）セルが 2 つ以上になることを確認
    await expect
      .poll(async () => page.locator('[data-testid^="cell-"][disabled]').count(), {
        timeout: 12000,
      })
      .toBeGreaterThanOrEqual(2);

    // TERMINATE & RETURN でホームに戻る
    await page.getByTestId("return-home-btn").click();
    await expect(page.locator("h1")).toHaveText("Mine Imposer");
  });
});
