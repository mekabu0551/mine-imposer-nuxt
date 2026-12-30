import { describe, it, expect, beforeEach } from "vitest";
import { BOARD_SIZE, DEFAULT_BOMB_COUNT, Game } from "./game";

describe("Game core logic", () => {
  let game: Game;
  const p1Id = "player1";
  const p2Id = "player2";

  beforeEach(() => {
    // 13x13, 26個の爆弾でゲームを初期化
    game = new Game(p1Id, "Alice", p2Id, "Bob");
  });

  it("should expose 13x13 board size and density-matched default bomb count", () => {
    expect(BOARD_SIZE).toBe(13);
    expect(DEFAULT_BOMB_COUNT).toBe(26);
  });

  it("should initialize game state correctly", () => {
    const state = game.getState();
    expect(state.status).toBe("playing");
    expect(state.board.length).toBe(BOARD_SIZE);
    expect(state.board[0].length).toBe(BOARD_SIZE);

    // 爆弾の総数が26個であることを確認
    let bombCount = 0;
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        if (state.board[r][c].isBomb) bombCount++;
      }
    }
    expect(bombCount).toBe(DEFAULT_BOMB_COUNT);

    // プレイヤーの初期化確認
    expect(state.players[0].id).toBe(p1Id);
    expect(state.players[0].lives).toBe(3);
    expect(state.players[0].score).toBe(0);
    expect(state.players[1].id).toBe(p2Id);
    expect(state.players[1].lives).toBe(3);
    expect(state.players[1].score).toBe(0);

    // ターン確認（1ターン目の最初のマスを開けるまでタイマーは停止）
    expect(state.currentTurnPlayerId).toBe(p1Id);
    expect(state.turnStartedAt).toBe(0);
    expect(state.turnDurationMs).toBe(10000);
  });

  it("should calculate neighbor bombs correctly", () => {
    // 固定の盤面を作ってテストするために、モックの盤面を設定できるメソッドを用意する
    const mockBoard = Array.from({ length: BOARD_SIZE }, (_, r) =>
      Array.from({ length: BOARD_SIZE }, (_, c) => ({
        row: r,
        col: c,
        isBomb: false,
        isOpen: false,
        neighborBombs: 0,
      })),
    );
    // 爆弾を (0,1) と (1,0) に配置
    mockBoard[0][1].isBomb = true;
    mockBoard[1][0].isBomb = true;

    game.setMockBoard(mockBoard);

    const state = game.getState();
    // (0,0) の周囲の爆弾数は 2
    expect(state.board[0][0].neighborBombs).toBe(2);
    // (0,2) の周囲の爆弾数は 1
    expect(state.board[0][2].neighborBombs).toBe(1);
    // (2,2) の周囲の爆弾数は 0
    expect(state.board[2][2].neighborBombs).toBe(0);
  });

  it("should handle opening a safe cell and alternating turn", () => {
    const mockBoard = Array.from({ length: BOARD_SIZE }, (_, r) =>
      Array.from({ length: BOARD_SIZE }, (_, c) => ({
        row: r,
        col: c,
        isBomb: false,
        isOpen: false,
        neighborBombs: 0,
      })),
    );
    mockBoard[0][1].isBomb = true; // (0,1) が爆弾
    game.setMockBoard(mockBoard);

    // ターン1: p1 が (0,0) と (1,0) を連続で安全に開ける
    const result = game.openCell(p1Id, 0, 0);
    expect(result.success).toBe(true);

    let state = game.getState();
    expect(state.board[0][0].isOpen).toBe(true);
    expect(state.players[0].score).toBe(1); // スコア +1
    expect(state.players[0].lives).toBe(3); // ライフ減らない
    expect(state.currentTurnPlayerId).toBe(p1Id); // 安全マス開封ではターン維持（10秒間連続開封可能）

    // 続けて2マス目も開けられる
    const result2 = game.openCell(p1Id, 1, 0);
    expect(result2.success).toBe(true);
    state = game.getState();
    expect(state.board[1][0].isOpen).toBe(true);
    expect(state.players[0].score).toBe(2);
    expect(state.currentTurnPlayerId).toBe(p1Id);

    // 10秒経過（handleTimeout）しても1回以上開封済みなのでノーペナルティでターン交代
    game.handleTimeout();
    state = game.getState();
    expect(state.players[0].lives).toBe(3);
    expect(state.currentTurnPlayerId).toBe(p2Id);
  });

  it("should guarantee the very first open never hits a bomb, opens multiple cells via 0-cascade, and preserves bomb count", () => {
    const freshGame = new Game(p1Id, "P1", p2Id, "P2", DEFAULT_BOMB_COUNT);
    const board = freshGame.getState().board;

    // ランダム生成された盤面から意図的に爆弾マスを探す
    let bombRow = -1;
    let bombCol = -1;
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        if (board[r][c].isBomb) {
          bombRow = r;
          bombCol = c;
          break;
        }
      }
      if (bombRow !== -1) break;
    }

    expect(bombRow).toBeGreaterThanOrEqual(0);

    // 初手でそのマスを開けても 3x3 周囲の爆弾が退避され、0連鎖で必ず複数マスが開くこと
    const result = freshGame.openCell(p1Id, bombRow, bombCol);
    expect(result.success).toBe(true);
    expect(result.hitBomb).toBe(false);

    const afterState = freshGame.getState();
    expect(afterState.board[bombRow][bombCol].isBomb).toBe(false);
    expect(afterState.board[bombRow][bombCol].isOpen).toBe(true);
    expect(afterState.board[bombRow][bombCol].neighborBombs).toBe(0);
    expect(afterState.players[0].lives).toBe(3);
    expect(afterState.players[0].score).toBe(1);

    // 0連鎖で必ず複数マス（最低でも角で4マス、中央なら9マス以上）が開いていること
    const openedCellsCount = afterState.board.flat().filter((c) => c.isOpen).length;
    expect(openedCellsCount).toBeGreaterThanOrEqual(4);

    // 盤面全体の爆弾総数は 26 個のまま維持されていること
    const totalBombs = afterState.board.flat().filter((c) => c.isBomb).length;
    expect(totalBombs).toBe(DEFAULT_BOMB_COUNT);
  });

  it("should reject out-of-bounds coordinates for 13x13 board", () => {
    expect(game.openCell(p1Id, BOARD_SIZE, 0)).toEqual({ success: false, hitBomb: false });
    expect(game.openCell(p1Id, 0, BOARD_SIZE)).toEqual({ success: false, hitBomb: false });

    game.toggleFlag(p1Id, BOARD_SIZE, 0);
    expect(game.getState().flags[p1Id]).toEqual([]);
  });

  it("should handle opening a bomb cell, losing life, and alternating turn", () => {
    const mockBoard = Array.from({ length: BOARD_SIZE }, (_, r) =>
      Array.from({ length: BOARD_SIZE }, (_, c) => ({
        row: r,
        col: c,
        isBomb: false,
        isOpen: false,
        neighborBombs: 0,
      })),
    );
    mockBoard[0][0].isBomb = true; // (0,0) が爆弾
    game.setMockBoard(mockBoard);

    // ターン1: p1 が (0,0) を開ける
    const result = game.openCell(p1Id, 0, 0);
    expect(result.success).toBe(true);
    expect(result.hitBomb).toBe(true);

    const state = game.getState();
    expect(state.board[0][0].isOpen).toBe(true);
    expect(state.players[0].score).toBe(0); // スコア増えない
    expect(state.players[0].lives).toBe(2); // ライフ -1
    expect(state.currentTurnPlayerId).toBe(p2Id); // ターン交代
  });

  it("should trigger cascade open for neighbor-0 cells", () => {
    const mockBoard = Array.from({ length: BOARD_SIZE }, (_, r) =>
      Array.from({ length: BOARD_SIZE }, (_, c) => ({
        row: r,
        col: c,
        isBomb: false,
        isOpen: false,
        neighborBombs: 0,
      })),
    );
    // (0,3) に爆弾を置く。これにより (0,0), (0,1) 周辺は neighborBombs = 0 となる
    mockBoard[0][3].isBomb = true;
    game.setMockBoard(mockBoard);

    // p1 が (0,0) を開ける。周囲の爆弾数は 0
    game.openCell(p1Id, 0, 0);

    const state = game.getState();
    // 0マスの連鎖により、(0,0), (0,1), (1,0), (1,1) などが開いていることを期待する
    expect(state.board[0][0].isOpen).toBe(true);
    expect(state.board[0][1].isOpen).toBe(true);
    expect(state.board[1][0].isOpen).toBe(true);
    expect(state.board[1][1].isOpen).toBe(true);

    // 爆弾のある (0,3) は開いていないこと
    expect(state.board[0][3].isOpen).toBe(false);

    // 仕様書: 直接クリック+1点、オートオープン(連鎖)0点
    expect(state.players[0].score).toBe(1);
    // ただし盤面は複数マス開いていること
    let openCount = 0;
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        if (state.board[r][c].isOpen) openCount++;
      }
    }
    expect(openCount).toBeGreaterThan(1);
  });

  it("should toggle flag for a player", () => {
    game.toggleFlag(p1Id, 0, 0);
    let state = game.getState();
    expect(state.flags[p1Id]).toContain("0,0");

    // もう一度呼ぶとフラッグ解除
    game.toggleFlag(p1Id, 0, 0);
    state = game.getState();
    expect(state.flags[p1Id]).not.toContain("0,0");
  });

  it("should win by knockout when opponent lives reach 0", () => {
    const mockBoard = Array.from({ length: BOARD_SIZE }, (_, r) =>
      Array.from({ length: BOARD_SIZE }, (_, c) => ({
        row: r,
        col: c,
        isBomb: false,
        isOpen: false,
        neighborBombs: 0,
      })),
    );
    mockBoard[0][0].isBomb = true;
    mockBoard[0][1].isBomb = true;
    mockBoard[0][2].isBomb = true;
    game.setMockBoard(mockBoard);

    // p1 が爆弾を開け続ける（テスト用にターン強制変更やライフ直接操作も可能だが、普通にプレイする）
    // p1ターン: (0,0) -> ライフ2、ターンp2へ
    game.openCell(p1Id, 0, 0);
    // p2ターン: (0,5) 安全なマスを開ける -> ターンp1へ
    game.openCell(p2Id, 0, 5);

    // p1ターン: (0,1) -> ライフ1、ターンp2へ
    game.openCell(p1Id, 0, 1);
    // p2ターン: (0,6) 安全 -> ターンp1へ
    game.openCell(p2Id, 0, 6);

    // p1ターン: (0,2) -> ライフ0、ゲーム終了、勝者p2
    game.openCell(p1Id, 0, 2);

    const state = game.getState();
    expect(state.status).toBe("finished");
    expect(state.winnerId).toBe(p2Id);
  });

  it("should win by score when all safe cells are opened", () => {
    const mockBoard = Array.from({ length: BOARD_SIZE }, (_, r) =>
      Array.from({ length: BOARD_SIZE }, (_, c) => ({
        row: r,
        col: c,
        isBomb: false,
        isOpen: false,
        neighborBombs: 0,
      })),
    );
    // すべて安全で、1箇所だけ爆弾にする
    mockBoard[0][0].isBomb = true;
    game.setMockBoard(mockBoard);

    // すべての安全なマスを開ける (168個)
    // p1 と p2 で交互に開けていく
    let turnPlayer = p1Id;
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        if (r === 0 && c === 0) continue; // 爆弾は避ける
        game.openCell(turnPlayer, r, c);
        turnPlayer = turnPlayer === p1Id ? p2Id : p1Id;
      }
    }

    const state = game.getState();
    expect(state.status).toBe("finished");
  });

  it("should conceal bomb positions and opponent flags in getPublicState (Anti-Cheat)", () => {
    const mockBoard = Array.from({ length: BOARD_SIZE }, (_, r) =>
      Array.from({ length: BOARD_SIZE }, (_, c) => ({
        row: r,
        col: c,
        isBomb: false,
        isOpen: false,
        neighborBombs: 0,
      })),
    );
    mockBoard[0][0].isBomb = true;
    mockBoard[0][1].isBomb = true;
    game.setMockBoard(mockBoard);

    // p1 がフラグを (0,0) に立てる
    game.toggleFlag(p1Id, 0, 0);
    // p2 がフラグを (0,1) に立てる
    game.toggleFlag(p2Id, 0, 1);

    // p1 視点のステートを取得
    const p1State = game.getPublicState(p1Id);
    expect(p1State.yourPlayerId).toBe(p1Id);

    // 未開封マス (0,0) の isBomb と neighborBombs は undefined であること
    const cell00ForP1 = p1State.board[0][0];
    expect(cell00ForP1.isOpen).toBe(false);
    expect(cell00ForP1.isBomb).toBeUndefined();
    expect(cell00ForP1.neighborBombs).toBeUndefined();
    // p1が立てたフラグは見えていること
    expect(cell00ForP1.isFlagged).toBe(true);

    // 未開封マス (0,1) は p2 が立てたフラグなので、p1 には見えないこと
    const cell01ForP1 = p1State.board[0][1];
    expect(cell01ForP1.isOpen).toBe(false);
    expect(cell01ForP1.isFlagged).toBe(false);
    expect(cell01ForP1.isBomb).toBeUndefined();

    // p1 が安全なマス (1,1) を開ける
    game.openCell(p1Id, 1, 1);
    const p1StateAfterOpen = game.getPublicState(p1Id);
    const cell11 = p1StateAfterOpen.board[1][1];
    expect(cell11.isOpen).toBe(true);
    // 開封済みマスは neighborBombs が取得できること
    expect(cell11.neighborBombs).toBeDefined();
    expect(cell11.isBomb).toBe(false);
  });

  describe("applyCommit logic", () => {
    it("should sequentially apply valid actions in a commit", () => {
      const now = Date.now();
      const mockBoard = Array.from({ length: BOARD_SIZE }, (_, r) =>
        Array.from({ length: BOARD_SIZE }, (_, c) => ({
          row: r,
          col: c,
          isBomb: false,
          isOpen: false,
          neighborBombs: 0,
        })),
      );
      mockBoard[0][1].isBomb = true;
      game.setMockBoard(mockBoard);

      const commitResult = game.applyCommit(
        {
          playerId: p1Id,
          actions: [
            { type: "flag", row: 0, col: 1, timestamp: now + 100 },
            { type: "open", row: 0, col: 0, timestamp: now + 500 },
          ],
        },
        now, // serverTurnStartTime
      );

      expect(commitResult.success).toBe(true);
      expect(commitResult.hitBomb).toBe(false);

      const state = game.getState();
      expect(state.flags[p1Id]).toContain("0,1");
      expect(state.board[0][0].isOpen).toBe(true);
      expect(state.players[0].score).toBe(1);
      expect(state.currentTurnPlayerId).toBe(p2Id); // ターン交代
    });

    it("should reject commit with actions exceeding time limit (anti-cheat)", () => {
      const serverTurnStartTime = 1000;
      // 10秒制限 + 2秒マージン = 12000ms を超えるタイムスタンプ (1000 + 13000 = 14000)
      const commitResult = game.applyCommit(
        {
          playerId: p1Id,
          actions: [{ type: "open", row: 0, col: 0, timestamp: 14000 }],
        },
        serverTurnStartTime,
      );

      expect(commitResult.success).toBe(false);
      expect(commitResult.error).toBe("TURN_TIMEOUT_EXCEEDED");

      // 盤面は変更されていないこと
      const state = game.getState();
      expect(state.board[0][0].isOpen).toBe(false);
    });

    it("should halt actions immediately upon hitting a bomb in commit", () => {
      const now = Date.now();
      const mockBoard = Array.from({ length: BOARD_SIZE }, (_, r) =>
        Array.from({ length: BOARD_SIZE }, (_, c) => ({
          row: r,
          col: c,
          isBomb: false,
          isOpen: false,
          neighborBombs: 0,
        })),
      );
      mockBoard[0][0].isBomb = true;
      game.setMockBoard(mockBoard);

      const commitResult = game.applyCommit(
        {
          playerId: p1Id,
          actions: [
            { type: "open", row: 0, col: 0, timestamp: now + 100 }, // 爆弾
            { type: "open", row: 1, col: 1, timestamp: now + 200 }, // 次のマス
          ],
        },
        now,
      );

      expect(commitResult.success).toBe(true);
      expect(commitResult.hitBomb).toBe(true);

      const state = game.getState();
      expect(state.board[0][0].isOpen).toBe(true);
      expect(state.board[1][1].isOpen).toBe(false); // 爆弾でターン中断のため開いていない
      expect(state.players[0].lives).toBe(2);
      expect(state.currentTurnPlayerId).toBe(p2Id);
    });
  });

  describe("Timeout handling and turn transitions", () => {
    it("should keep turnStartedAt at 0 and ignore timeout until the first cell is opened", () => {
      expect(game.getState().turnStartedAt).toBe(0);

      // フラッグ設置のみではタイマーは開始しない
      game.toggleFlag(p1Id, 0, 0);
      expect(game.getState().turnStartedAt).toBe(0);

      // 最初のマスを開ける前はタイムアウトしてもペナルティもターン交代も発生しない
      const ignored = game.handleTimeout(20000);
      expect(ignored.knockout).toBe(false);
      expect(ignored.winnerId).toBeNull();
      expect(game.getState().players[0].lives).toBe(3);
      expect(game.getState().currentTurnPlayerId).toBe(p1Id);
      expect(game.getState().turnStartedAt).toBe(0);

      // 1ターン目最初のマスを開けた瞬間にタイマーが開始される
      const firstOpenTime = 30000;
      const openResult = game.openCell(p1Id, 0, 0, firstOpenTime);
      expect(openResult.success).toBe(true);
      expect(game.getState().turnStartedAt).toBe(firstOpenTime);
    });

    it("should deduct life and switch turn on timeout", () => {
      // 1ターン目最初のマスを開けてタイマーを開始し、ノーペナルティで p2 のターンへ移行
      game.openCell(p1Id, 0, 0, 1000);
      game.handleTimeout(11000);

      const timeoutTime = 21000;
      const result = game.handleTimeout(timeoutTime);
      expect(result.knockout).toBe(false);
      expect(result.winnerId).toBeNull();

      const state = game.getState();
      // p2 の手番で未開放タイムアウトしたため p2 のライフが 1 減る
      expect(state.players[1].lives).toBe(2);
      // p1 の手番に強制交代する
      expect(state.currentTurnPlayerId).toBe(p1Id);
      // バナー表示時間 (1000ms) 後にタイマーが開始されるよう turnStartedAt が設定される
      expect(state.turnStartedAt).toBe(timeoutTime + 1000);
    });

    it("should result in knockout defeat when player loses all lives by timeout", () => {
      // 1ターン目最初のマスを開けてタイマーを開始
      game.openCell(p1Id, 0, 0);
      game.handleTimeout(); // p1 開封済み -> lives 3, turn p2

      // p2 と p1 が交互にタイムアウト
      game.handleTimeout(); // p2 timeout -> lives 2, turn p1
      game.handleTimeout(); // p1 timeout -> lives 2, turn p2
      game.handleTimeout(); // p2 timeout -> lives 1, turn p1
      game.handleTimeout(); // p1 timeout -> lives 1, turn p2

      // p2 が 3 回目のタイムアウト -> ライフ 0 でノックアウト
      const result = game.handleTimeout();
      expect(result.knockout).toBe(true);
      expect(result.winnerId).toBe(p1Id);

      const state = game.getState();
      expect(state.players[1].lives).toBe(0);
      expect(state.status).toBe("finished");
      expect(state.winnerId).toBe(p1Id);
    });

    it("should include turnStartedAt, turnDurationMs, and serverNow in getPublicState", () => {
      const customNow = 1234567890;
      const publicState = game.getPublicState(p1Id, customNow);
      expect(publicState.turnStartedAt).toBe(0);
      expect(publicState.turnDurationMs).toBe(10000);
      expect(publicState.serverNow).toBe(customNow);
    });

    it("should start turnStartedAt on first open, keep it on subsequent safe opens, and reset on bomb turn switch", () => {
      const mockBoard = Array.from({ length: BOARD_SIZE }, (_, r) =>
        Array.from({ length: BOARD_SIZE }, (_, c) => ({
          row: r,
          col: c,
          isBomb: false,
          isOpen: false,
          neighborBombs: 0,
        })),
      );
      mockBoard[0][1].isBomb = true;
      game.setMockBoard(mockBoard);

      expect(game.getState().turnStartedAt).toBe(0);

      // 1ターン目最初のマスを開けるとタイマーが開始される
      const firstOpenTime = 40000;
      game.openCell(p1Id, 0, 0, firstOpenTime);
      expect(game.getState().currentTurnPlayerId).toBe(p1Id);
      expect(game.getState().turnStartedAt).toBe(firstOpenTime);

      // 同じターン内で 2 マス目の安全マスを開けてもターンも開始時刻も変わらない
      game.openCell(p1Id, 1, 0, 45000);
      expect(game.getState().currentTurnPlayerId).toBe(p1Id);
      expect(game.getState().turnStartedAt).toBe(firstOpenTime);

      // 爆弾を踏むと即座にターンが切り替わり、バナー表示時間 (1000ms) 分遅らせて turnStartedAt が更新される
      const newTime = 50000;
      game.openCell(p1Id, 0, 1, newTime);
      const state = game.getState();
      expect(state.currentTurnPlayerId).toBe(p2Id);
      expect(state.turnStartedAt).toBe(newTime + 1000);
    });
  });
});
