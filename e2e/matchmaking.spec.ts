import { test, expect } from "@playwright/test";

test.describe("Matchmaking Protocol Navigation", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await page.locator('html[data-hydrated="true"]').waitFor();
  });

  test("should navigate to random match waiting protocol, show timer, and return", async ({
    page,
  }) => {
    // マッチングキューの WebSocket をモックしてキュー待機状態を返却
    await page.routeWebSocket(/.*\/api\/matchmaking\/ws.*/, (ws) => {
      ws.onMessage((message) => {
        const data = JSON.parse(message as string);
        if (data.type === "enqueue") {
          ws.send(JSON.stringify({ type: "queued", position: 1 }));
        }
      });
    });

    // ランダムマッチを選択
    await page.getByTestId("random-match-btn").click();

    // 待機画面のプロトコルヘッダー・検索中表示・タイマーを確認
    await expect(page.getByText("[ MATCH PROTOCOL: RANDOM ]")).toBeVisible();
    await expect(page.getByText("SEARCHING FOR OPPONENT...")).toBeVisible();
    await expect(page.getByTestId("matching-timer")).toBeVisible();

    // ターミナルへ戻るボタンをクリック
    const returnBtn = page.getByTestId("return-home-btn");
    await expect(returnBtn).toBeVisible();
    await returnBtn.click();

    // ホーム画面に戻ることを確認
    await expect(page.locator("h1")).toHaveText("Mine Imposer");
    await expect(page.getByTestId("random-match-btn")).toBeVisible();
  });

  test("should open private match passphrase modal, enter waiting screen, and return", async ({
    page,
  }) => {
    // プライベートマッチを選択すると合言葉入力モーダルが開く
    await page.getByTestId("private-match-btn").click();
    await expect(page.getByTestId("private-match-modal")).toBeVisible();

    // 合言葉を入力して参加
    await page.getByTestId("passphrase-input").fill("Alpha-01");
    await page.getByTestId("join-private-room-btn").click();

    // 待機画面のプロトコルヘッダーと正規化されたルームIDを確認
    await expect(page.getByText("[ MATCH PROTOCOL: PRIVATE ]")).toBeVisible();
    await expect(page.getByText("ROOM: private-alpha-01")).toBeVisible();
    await expect(page.getByTestId("matching-timer")).toBeVisible();

    // ターミナルへ戻るボタンをクリック
    const returnBtn = page.getByTestId("return-home-btn");
    await expect(returnBtn).toBeVisible();
    await returnBtn.click();

    // ホーム画面に戻ることを確認
    await expect(page.locator("h1")).toHaveText("Mine Imposer");
    await expect(page.getByTestId("private-match-btn")).toBeVisible();
  });
});
