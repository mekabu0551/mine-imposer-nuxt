import { test, expect } from "@playwright/test";
import type { PublicGameState, PublicCell } from "../shared/game";

function createUnopenedBoard(): PublicCell[][] {
  return Array.from({ length: 16 }, (_, r) =>
    Array.from({ length: 16 }, (_, c) => ({
      row: r,
      col: c,
      isOpen: false,
      isFlagged: false,
    })),
  );
}

test.describe("Full Match Flow E2E Scenarios", () => {
  test("random match -> gameplay (open, flag, bomb damage) -> victory result -> opponent left -> home", async ({
    page,
  }) => {
    let board = createUnopenedBoard();
    let playerId = "";
    let playerName = "";
    let playerLives = 3;
    let playerScore = 0;

    // 1. Matchmaking queue mock: queued -> matched
    await page.routeWebSocket(/.*\/api\/matchmaking\/ws.*/, (ws) => {
      ws.onMessage((message) => {
        const data = JSON.parse(message as string);
        if (data.type === "enqueue") {
          ws.send(JSON.stringify({ type: "queued", position: 1 }));
          setTimeout(() => {
            ws.send(
              JSON.stringify({
                type: "matched",
                roomId: "random-full-flow-1",
                opponent: { id: "rival-001", name: "RivalCommander" },
              }),
            );
          }, 150);
        }
      });
    });

    // 2. Game room WebSocket mock
    await page.routeWebSocket(/.*\/api\/room\/random-full-flow-1\/ws.*/, (ws) => {
      const sendState = (overrides: Partial<PublicGameState> = {}) => {
        const state: PublicGameState = {
          board,
          players: [
            { id: playerId, name: playerName, score: playerScore, lives: playerLives },
            { id: "rival-001", name: "RivalCommander", score: 2, lives: 1 },
          ],
          currentTurnPlayerId: playerId,
          winnerId: null,
          status: "playing",
          yourPlayerId: playerId,
          turnStartedAt: Date.now(),
          turnDurationMs: 10000,
          ...overrides,
        };
        ws.send(JSON.stringify({ type: "state", state }));
      };

      ws.onMessage((message) => {
        const data = JSON.parse(message as string);
        if (data.type === "join") {
          playerId = data.playerId;
          playerName = data.playerName;
          sendState();
        } else if (data.type === "flag") {
          const { row, col } = data;
          board = board.map((r) =>
            r.map((cell) =>
              cell.row === row && cell.col === col ? { ...cell, isFlagged: !cell.isFlagged } : cell,
            ),
          );
          sendState();
        } else if (data.type === "open") {
          const { row, col } = data;
          if (row === 0 && col === 1) {
            // 安全マス開封
            playerScore += 1;
            board = board.map((r) =>
              r.map((cell) =>
                cell.row === row && cell.col === col
                  ? { ...cell, isOpen: true, isBomb: false, neighborBombs: 2 }
                  : cell,
              ),
            );
            sendState();
          } else if (row === 0 && col === 2) {
            // 地雷マス被弾（ライフ-1 & 爆発演出）
            playerLives -= 1;
            board = board.map((r) =>
              r.map((cell) =>
                cell.row === row && cell.col === col
                  ? { ...cell, isOpen: true, isBomb: true, neighborBombs: 0 }
                  : cell,
              ),
            );
            sendState();
          } else if (row === 0 && col === 3) {
            // 決着（勝利）
            playerScore += 1;
            board = board.map((r) =>
              r.map((cell) =>
                cell.row === row && cell.col === col
                  ? { ...cell, isOpen: true, isBomb: false, neighborBombs: 1 }
                  : cell,
              ),
            );
            sendState({
              status: "finished",
              winnerId: playerId,
              endReason: "death",
              players: [
                { id: playerId, name: playerName, score: playerScore, lives: playerLives },
                { id: "rival-001", name: "RivalCommander", score: 2, lives: 0 },
              ],
              matchResult: {
                matchId: "match-e2e-full",
                winnerId: playerId,
                endReason: "death",
                isRanked: true,
                participants: [
                  {
                    userId: playerId,
                    username: playerName,
                    initialRating: 1500,
                    finalScore: playerScore,
                    ratingDiff: 16,
                    newRating: 1516,
                  },
                  {
                    userId: "rival-001",
                    username: "RivalCommander",
                    initialRating: 1500,
                    finalScore: 2,
                    ratingDiff: -16,
                    newRating: 1484,
                  },
                ],
              },
            });

            // 決着後に相手が退出
            setTimeout(() => {
              ws.send(JSON.stringify({ type: "opponent_left", playerId: "rival-001" }));
            }, 150);
          }
        }
      });
    });

    await page.goto("/");
    await page.waitForLoadState("networkidle");

    // ランダムマッチ開始
    await page.getByTestId("random-match-btn").click();
    await expect(page.getByText("[ MATCH PROTOCOL: RANDOM ]")).toBeVisible();

    // マッチ成立後、自動的に対戦盤面へ遷移
    await expect(page.getByTestId("game-board-root")).toBeVisible();
    await expect(page.getByText("RivalCommander")).toBeVisible();
    await expect(page.getByTestId("turn-timer-bar")).toBeVisible();

    // フラッグ設置
    const flagCell = page.getByTestId("cell-0-0");
    await flagCell.click({ button: "right" });
    await expect(flagCell).toContainText("🚩");

    // 安全マス開封
    const safeCell = page.getByTestId("cell-0-1");
    await safeCell.click();
    await expect(safeCell).toContainText("2");

    // 地雷マス被弾 → 爆発セル表示
    const bombCell = page.getByTestId("cell-0-2");
    await bombCell.click();
    await expect(bombCell).toContainText("💥");

    // 決着トリガー → リザルト画面へ遷移
    await page.getByTestId("cell-0-3").click();
    await expect(page.getByTestId("result-banner")).toHaveText("VICTORY");
    await expect(page.getByText("+16")).toBeVisible();
    await expect(page.getByText("1516")).toBeVisible();

    // 相手退出通知により再戦ボタンが無効化される
    await expect(page.getByTestId("opponent-left-notice")).toBeVisible();
    await expect(page.getByTestId("rematch-btn")).toBeDisabled();

    // ホーム画面へ帰還
    await page.getByTestId("result-home-btn").click();
    await expect(page.locator("h1")).toHaveText("Mine Imposer");
  });

  test("private match -> unexpected disconnect -> reconnecting overlay -> automatic state recovery", async ({
    page,
  }) => {
    const board = createUnopenedBoard();
    let connectionCount = 0;

    await page.routeWebSocket(/.*\/api\/room\/private-reconn-test\/ws.*/, (ws) => {
      connectionCount += 1;
      const currentConn = connectionCount;

      ws.onMessage((message) => {
        const data = JSON.parse(message as string);
        if (data.type === "join") {
          const state: PublicGameState = {
            board,
            players: [
              {
                id: data.playerId,
                name: data.playerName,
                score: currentConn > 1 ? 3 : 1,
                lives: 3,
              },
              { id: "rival-002", name: "Partner", score: 1, lives: 3 },
            ],
            currentTurnPlayerId: data.playerId,
            winnerId: null,
            status: "playing",
            yourPlayerId: data.playerId,
            turnStartedAt: Date.now(),
            turnDurationMs: 10000,
          };
          ws.send(JSON.stringify({ type: "state", state }));

          // 1回目の接続は直後に切断して再接続フローを検証
          if (currentConn === 1) {
            setTimeout(() => {
              ws.close();
            }, 200);
          }
        }
      });
    });

    await page.goto("/");
    await page.waitForLoadState("networkidle");

    // プライベートマッチモーダルで合言葉入力
    await page.getByTestId("private-match-btn").click();
    await page.getByTestId("passphrase-input").fill("reconn-test");
    await page.getByTestId("join-private-room-btn").click();

    // 対戦開始を確認
    await expect(page.getByTestId("game-board-root")).toBeVisible();
    await expect(page.getByText("1 PTS").first()).toBeVisible();

    // 切断により「再接続中...」オーバーレイが表示され、その後自動復帰して最新スコア(3 PTS)が反映される
    await expect(page.getByTestId("reconnecting-overlay")).toBeVisible();
    await expect(page.getByTestId("reconnecting-overlay")).toBeHidden({ timeout: 5000 });
    await expect(page.getByText("3 PTS")).toBeVisible();
    expect(connectionCount).toBeGreaterThanOrEqual(2);
  });
});
