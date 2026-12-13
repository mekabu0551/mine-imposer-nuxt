import { test, expect } from "@playwright/test";

test.describe("CPU Match (VS AI) E2E", () => {
  test("selects CPU match difficulty, plays a turn, and receives automatic CPU response", async ({
    page,
  }) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");

    // CPU Match ボタンをクリックして難易度モーダルを開く
    await page.getByTestId("cpu-match-btn").click();
    await expect(page.getByTestId("cpu-match-modal")).toBeVisible();

    // HARD (思考時間 0.8〜1.6秒) を選択して即ゲーム開始
    await page.getByTestId("cpu-diff-hard").click();

    await expect(page.getByTestId("game-board-root")).toBeVisible();
    await expect(page.getByText("CPU [EXPERT]")).toBeVisible();
    await expect(page.getByText("YOUR TURN")).toBeVisible();

    // 右クリックでフラッグを設置
    const flagCell = page.getByTestId("cell-0-0");
    await flagCell.click({ button: "right" });
    await expect(flagCell).toContainText("🚩");

    // セル (7, 7) をクリックして開封
    const targetCell = page.getByTestId("cell-7-7");
    await targetCell.click();
    await expect(targetCell).toBeDisabled();

    // CPU が自動で応手し、盤面の開封済み（disabled）セルが増えることを確認
    await expect
      .poll(async () => page.locator('[data-testid^="cell-"][disabled]').count(), {
        timeout: 6000,
      })
      .toBeGreaterThanOrEqual(2);

    // TERMINATE & RETURN でホームに戻る
    await page.getByTestId("return-home-btn").click();
    await expect(page.locator("h1")).toHaveText("Mine Imposer");
  });
});
