import { test, expect } from "@playwright/test";

test.describe("Home Screen (Operator Profile & Mode Selection)", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await page.locator('html[data-hydrated="true"]').waitFor();
  });

  test("should display terminal header and branding", async ({ page }) => {
    // タイトルとサブタイトルの表示確認
    await expect(page.locator("h1")).toHaveText("Mine Imposer");
    await expect(page.getByText("[ SYSTEM OPERATIONAL - BOMB DISPOSAL TERMINAL ]")).toBeVisible();
  });

  test("should display initial user profile and stats", async ({ page }) => {
    // Operator Profile セクションの確認
    await expect(page.getByRole("heading", { name: "Operator Profile" })).toBeVisible();

    // デフォルトの Identifier (Guest_XXXX) が表示されること
    const identifier = page
      .locator("section:has-text('Operator Profile')")
      .locator("span.text-2xl")
      .first();
    await expect(identifier).toBeVisible();
    await expect(identifier).toHaveText(/^Guest_\d+$/);

    // ELO Rating (初期値 1500) と Record (0W / 0L) の表示確認
    await expect(page.getByText("ELO Rating")).toBeVisible();
    await expect(page.getByText("1500")).toBeVisible();
    await expect(page.getByText("Record")).toBeVisible();
    await expect(page.getByText("0W")).toBeVisible();
    await expect(page.getByText("0L")).toBeVisible();
  });

  test("should allow editing and saving operator identifier", async ({ page }) => {
    // 編集ボタンをクリック
    const editBtn = page.getByTestId("edit-username-btn");
    await expect(editBtn).toBeVisible();
    await editBtn.click();

    // 入力欄が表示される
    const input = page.locator("section:has-text('Operator Profile') input");
    await expect(input).toBeVisible();

    // 新しいユーザー名を入力して保存
    await input.fill("CyberAgent99");
    const saveBtn = page.getByTestId("save-username-btn");
    await saveBtn.click();

    // 更新されたユーザー名が表示されること
    const updatedIdentifier = page
      .locator("section:has-text('Operator Profile')")
      .locator("span.text-2xl")
      .first();
    await expect(updatedIdentifier).toHaveText("CyberAgent99");
    await expect(editBtn).toBeVisible();
  });

  test("should display match protocol engagement options", async ({ page }) => {
    // Engagement Protocol セクションの確認
    await expect(page.getByRole("heading", { name: "Engagement Protocol" })).toBeVisible();

    // ランダムマッチとプライベートマッチのボタンが存在すること
    const randomMatchBtn = page.getByTestId("random-match-btn");
    const privateMatchBtn = page.getByTestId("private-match-btn");

    await expect(randomMatchBtn).toBeVisible();
    await expect(randomMatchBtn).toContainText("Random Match");

    await expect(privateMatchBtn).toBeVisible();
    await expect(privateMatchBtn).toContainText("Private Match");
  });

  test("should open how-to-play modal from home help button and navigate illustrated steps", async ({
    page,
  }) => {
    const helpBtn = page.getByTestId("open-how-to-play-btn");
    await expect(helpBtn).toBeVisible();
    await helpBtn.click();

    const modal = page.getByTestId("how-to-play-modal");
    await expect(modal).toBeVisible();
    await expect(modal).toContainText("HOW TO PLAY");
    // 初心者向け基礎ガイドはデフォルトで閉じていること
    await expect(page.getByTestId("minesweeper-basics-panel")).toBeHidden();

    // 初心者向け基礎ガイドを開いて戻れること
    await page.getByTestId("toggle-minesweeper-basics-btn").click();
    await expect(page.getByTestId("minesweeper-basics-panel")).toBeVisible();
    await page.getByTestId("back-to-rules-btn").click();
    await expect(page.getByTestId("minesweeper-basics-panel")).toBeHidden();

    const img = page.getByTestId("how-to-play-image");
    const expectedImages = [
      "/images/how-to-play/step1-overview.png",
      "/images/how-to-play/step2-turn-score.png",
      "/images/how-to-play/step3-flag-bomb.png",
      "/images/how-to-play/step4-modes.png",
    ];

    for (let i = 0; i < expectedImages.length; i++) {
      await expect(img).toHaveAttribute("src", expectedImages[i]);
      await expect
        .poll(async () =>
          img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0),
        )
        .toBe(true);

      if (i < expectedImages.length - 1) {
        await page.getByTestId("how-to-play-next-btn").click();
      }
    }

    // 最終ステップの「理解した」ボタンで閉じること
    await page.getByTestId("how-to-play-finish-btn").click();
    await expect(modal).toBeHidden();
  });
});
