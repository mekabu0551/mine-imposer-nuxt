import { chromium } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const BASE_URL = process.env.BASE_URL || "http://localhost:3000";
const OUT_DIR = path.resolve(process.cwd(), "public/images/how-to-play");

const extraLibPath = path.join(os.homedir(), ".local/lib");
const ldLibraryPath = process.env.LD_LIBRARY_PATH
  ? `${extraLibPath}:${process.env.LD_LIBRARY_PATH}`
  : extraLibPath;

async function waitForBannerHidden(page) {
  const banner = page.getByTestId("turn-banner");
  await banner.waitFor({ state: "hidden", timeout: 5000 }).catch(() => {});
}

async function getOpenedCount(page) {
  return page.locator('[data-testid^="cell-"][disabled]').count();
}

async function getYourLives(page) {
  const headerText = await page.locator("header").first().innerText();
  const youBlock = headerText.split("PTS")[0] || "";
  return (youBlock.match(/❤️/g) || []).length;
}

async function getYourScore(page) {
  const scoreEl = page.locator("header").first().locator("span:has-text('PTS')").first();
  const parentText = await scoreEl.locator("..").innerText();
  const match = parentText.match(/(\d+)\s*PTS/);
  return match ? Number(match[1]) : 0;
}

async function startCpuMatch(page, difficulty = "normal") {
  await page.goto(BASE_URL);
  await page.locator('html[data-hydrated="true"]').waitFor();

  // サウンドをミュートにしておく
  const muteBtn = page.getByTestId("home-sound-toggle-btn");
  if ((await muteBtn.getAttribute("aria-pressed")) !== "true") {
    await muteBtn.click();
  }

  // オペレーター名をわかりやすいサンプル名に変更
  const editBtn = page.getByTestId("edit-username-btn");
  await editBtn.click();
  const input = page.locator("section:has-text('Operator Profile') input");
  await input.fill("Agent_01");
  await page.getByTestId("save-username-btn").click();

  await page.getByTestId("cpu-match-btn").click();
  await page.getByTestId("cpu-match-modal").waitFor({ state: "visible" });
  await page.getByTestId(`cpu-diff-${difficulty}`).click();
  await page.getByTestId("game-board-root").waitFor({ state: "visible" });
}

async function findUnopenedCells(page) {
  return page.evaluate(() => {
    const buttons = Array.from(document.querySelectorAll('[data-testid^="cell-"]'));
    return buttons
      .filter((btn) => !btn.disabled && !btn.textContent?.includes("🚩"))
      .map((btn) => btn.getAttribute("data-testid"))
      .filter(Boolean);
  });
}

async function findFrontierFlagTargets(page) {
  return page.evaluate(() => {
    const opened = new Set();
    const unopened = new Set();
    const buttons = Array.from(document.querySelectorAll('[data-testid^="cell-"]'));
    for (const btn of buttons) {
      const id = btn.getAttribute("data-testid") || "";
      const match = id.match(/^cell-(\d+)-(\d+)$/);
      if (!match) continue;
      const key = `${match[1]},${match[2]}`;
      if (btn.disabled) {
        if (btn.textContent && /[1-8]/.test(btn.textContent)) {
          opened.add(key);
        }
      } else if (!btn.textContent?.includes("🚩")) {
        unopened.add(key);
      }
    }

    const frontier = [];
    for (const key of unopened) {
      const [r, c] = key.split(",").map(Number);
      let touchesNumber = false;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (opened.has(`${r + dr},${c + dc}`)) {
            touchesNumber = true;
            break;
          }
        }
        if (touchesNumber) break;
      }
      if (touchesNumber) {
        frontier.push(`cell-${r}-${c}`);
      }
    }
    return frontier;
  });
}

async function captureAll() {
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const browser = await chromium.launch({
    env: {
      ...process.env,
      LD_LIBRARY_PATH: ldLibraryPath,
    },
  });

  try {
    const context = await browser.newContext({
      viewport: { width: 960, height: 820 },
      deviceScaleFactor: 2,
    });
    const page = await context.newPage();

    // 1. ホーム画面の対戦モード＆操作設定スクリーンショット (step4-modes.png)
    await page.goto(BASE_URL);
    await page.locator('html[data-hydrated="true"]').waitFor();
    await page.addStyleTag({
      content: "#nuxt-devtools-container, nuxt-devtools-frame { display: none !important; }",
    });

    // サンプル名を設定して綺麗なホーム画面に
    await page.getByTestId("edit-username-btn").click();
    await page.locator("section:has-text('Operator Profile') input").fill("Agent_01");
    await page.getByTestId("save-username-btn").click();

    await page.waitForTimeout(300);
    await page.locator("main").screenshot({
      path: path.join(OUT_DIR, "step4-modes.png"),
    });
    console.log("Captured step4-modes.png");

    if (process.env.ONLY_STEP4 === "1") {
      return;
    }

    // 2. Step 1 (基本ルール & 画面の見方) & Step 2 (10秒ターン & 連続スコア加算)
    let capturedStep1 = false;
    let capturedStep2 = false;

    for (let attempt = 0; attempt < 5 && (!capturedStep1 || !capturedStep2); attempt++) {
      await startCpuMatch(page, "easy");
      // 初手は中央付近 (6, 6) をクリック -> 周囲3x3安全保証 & カスケードオープン & バナー即非表示
      await page.getByTestId("cell-6-6").click();
      await page.waitForTimeout(350);
      await waitForBannerHidden(page);

      if (!capturedStep1) {
        await page.getByTestId("game-board-root").screenshot({
          path: path.join(OUT_DIR, "step1-overview.png"),
        });
        console.log("Captured step1-overview.png");
        capturedStep1 = true;
      }

      // 連続開封でスコアが 3 PTS 以上かつライフ3のままの状態を狙う
      const candidates = await findUnopenedCells(page);
      // 盤面四隅など広めに分散してクリック
      const picks = candidates.filter((_, idx) => idx % 7 === 0).slice(0, 6);
      for (const testId of picks) {
        const lives = await getYourLives(page);
        const score = await getYourScore(page);
        const bannerText = await page.locator("header").first().innerText();
        if (lives < 3 || !bannerText.includes("YOUR TURN")) break;
        if (score >= 4) break;

        const cell = page.getByTestId(testId);
        if (!(await cell.isDisabled())) {
          await cell.click();
          await page.waitForTimeout(200);
        }
      }

      const livesAfter = await getYourLives(page);
      const scoreAfter = await getYourScore(page);
      const headerAfter = await page.locator("header").first().innerText();
      if (livesAfter === 3 && scoreAfter >= 3 && headerAfter.includes("YOUR TURN")) {
        // タイマーが少し進んだ状態（7〜8秒前後）で撮る
        await page.waitForTimeout(1600);
        await waitForBannerHidden(page);
        await page.getByTestId("game-board-root").screenshot({
          path: path.join(OUT_DIR, "step2-turn-score.png"),
        });
        console.log(`Captured step2-turn-score.png (score=${scoreAfter})`);
        capturedStep2 = true;
      }
    }

    if (!capturedStep2) {
      // フォールバック: 現状の盤面を撮影
      await waitForBannerHidden(page);
      await page.getByTestId("game-board-root").screenshot({
        path: path.join(OUT_DIR, "step2-turn-score.png"),
      });
      console.log("Captured step2-turn-score.png (fallback)");
    }

    // 3. Step 3 (フラッグ設置 & 爆弾ダメージ)
    await startCpuMatch(page, "hard");
    await page.getByTestId("cell-6-6").click();
    await page.waitForTimeout(250);

    // まず開封済み数字の隣接セル（地雷候補）にフラッグを3つ設置
    const frontierTargets = await findFrontierFlagTargets(page);
    const flagTargets = [
      frontierTargets[0],
      frontierTargets[Math.floor(frontierTargets.length / 2)],
      frontierTargets[frontierTargets.length - 1],
    ].filter(Boolean);

    for (const target of flagTargets) {
      await page.getByTestId(target).click({ button: "right" });
      await page.waitForTimeout(100);
    }

    // 爆弾を1回踏むまで未開封＆非フラッグセルを開封する
    let bombHit = false;
    for (let round = 0; round < 4 && !bombHit; round++) {
      // 自分のターンになるのを待つ
      await page
        .waitForFunction(
          () => document.querySelector("header")?.textContent?.includes("YOUR TURN"),
          { timeout: 15000 },
        )
        .catch(() => {});
      await waitForBannerHidden(page);

      const cells = await findUnopenedCells(page);
      for (const testId of cells) {
        const lives = await getYourLives(page);
        if (lives < 3) {
          bombHit = true;
          break;
        }
        const isMyTurn = await page.evaluate(
          () => document.querySelector("header")?.textContent?.includes("YOUR TURN") ?? false,
        );
        if (!isMyTurn) break;

        const cell = page.getByTestId(testId);
        if (!(await cell.isDisabled())) {
          await cell.click();
          await page.waitForTimeout(120);
          const hasBombIcon = (await page.locator("button:has-text('💥')").count()) > 0;
          if (hasBombIcon) {
            bombHit = true;
            break;
          }
        }
      }
    }

    // 爆発シェイク(500ms)とターン切替バナー(1000ms)が落ち着くのを待つ
    await page.waitForTimeout(1400);
    await waitForBannerHidden(page);

    // 画面下部の 🚩 FLAG モードボタンをアクティブにしてスマホ操作も視覚的に示す
    await page.getByTestId("action-mode-flag-btn").click();
    await page.waitForTimeout(200);

    await page.getByTestId("game-board-root").screenshot({
      path: path.join(OUT_DIR, "step3-flag-bomb.png"),
    });
    console.log(
      `Captured step3-flag-bomb.png (bombHit=${bombHit}, opened=${await getOpenedCount(page)})`,
    );
  } finally {
    await browser.close();
  }
}

captureAll().catch((err) => {
  console.error(err);
  process.exit(1);
});
