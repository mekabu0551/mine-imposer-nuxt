import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { flushPromises } from "@vue/test-utils";
import { MineImposerGame } from "./gameServer";
import { BOARD_SIZE, type PublicGameState } from "../shared/game";

// テスト用 WebSocket モック
class MockWebSocket {
  public readyState: number = 1; // OPEN
  public sentMessages: string[] = [];
  public listeners: { [event: string]: Function[] } = {};
  public peer?: MockWebSocket;

  addEventListener(event: string, callback: Function) {
    if (!this.listeners[event]) this.listeners[event] = [];
    this.listeners[event].push(callback);
  }

  removeEventListener(event: string, callback: Function) {
    if (!this.listeners[event]) return;
    this.listeners[event] = this.listeners[event].filter((cb) => cb !== callback);
  }

  send(data: string) {
    this.sentMessages.push(data);
    if (this.peer) {
      const listeners = this.peer.listeners["message"] || [];
      listeners.forEach((cb) => cb({ data }));
    }
  }

  accept() {
    this.readyState = 1;
  }

  close() {
    this.readyState = 3;
    const listeners = this.listeners["close"] || [];
    listeners.forEach((cb) => cb());
  }

  getLastMessage(): any {
    if (this.sentMessages.length === 0) return null;
    return JSON.parse(this.sentMessages[this.sentMessages.length - 1]);
  }
}

function createMockWebSocketPair(): [MockWebSocket, MockWebSocket] {
  const client = new MockWebSocket();
  const server = new MockWebSocket();
  client.peer = server;
  server.peer = client;
  return [client, server];
}

describe("MineImposerGame Durable Object", () => {
  let gameServer: MineImposerGame;
  let mockState: any;
  let mockEnv: any;

  beforeEach(() => {
    mockState = {
      storage: {
        get: async () => null,
        put: async () => {},
      },
    };
    mockEnv = {};
    gameServer = new MineImposerGame(mockState, mockEnv);
  });

  it("should accept WebSocket connection and handle player join", async () => {
    const [clientWs, serverWs] = createMockWebSocketPair();

    // DO に WebSocket を登録
    gameServer.handleSession(serverWs as any);

    // プレイヤー1が参加
    clientWs.send(
      JSON.stringify({
        type: "join",
        playerId: "p1",
        playerName: "Alice",
      }),
    );

    // プレイヤー1参加時点のメッセージ確認 (waiting)
    const p1Msg = serverWs.getLastMessage();
    expect(p1Msg).toBeDefined();
    expect(p1Msg.type).toBe("state");
    expect(p1Msg.state.status).toBe("waiting");
    expect(p1Msg.state.players[0].name).toBe("Alice");

    // プレイヤー2が参加
    const [clientWs2, serverWs2] = createMockWebSocketPair();
    gameServer.handleSession(serverWs2 as any);

    clientWs2.send(
      JSON.stringify({
        type: "join",
        playerId: "p2",
        playerName: "Bob",
      }),
    );

    // 2人揃ったのでゲームが playing になること
    const p2Msg = serverWs2.getLastMessage();
    expect(p2Msg.type).toBe("state");
    expect(p2Msg.state.status).toBe("playing");
    expect(p2Msg.state.players[1].name).toBe("Bob");
    expect(typeof p2Msg.state.serverNow).toBe("number");
    expect(typeof p1Msg.state.serverNow).toBe("number");

    // p1 にも playing の最新 state がブロードキャストされていること
    const p1UpdatedMsg = serverWs.getLastMessage();
    expect(p1UpdatedMsg.state.status).toBe("playing");
    expect(p1UpdatedMsg.state.yourPlayerId).toBe("p1");
    expect(p2Msg.state.yourPlayerId).toBe("p2");
  });

  it("should handle open cell action and broadcast updated state", async () => {
    const [clientWs1, serverWs1] = createMockWebSocketPair();
    const [clientWs2, serverWs2] = createMockWebSocketPair();

    gameServer.handleSession(serverWs1 as any);
    gameServer.handleSession(serverWs2 as any);

    clientWs1.send(JSON.stringify({ type: "join", playerId: "p1", playerName: "Alice" }));
    clientWs2.send(JSON.stringify({ type: "join", playerId: "p2", playerName: "Bob" }));

    // p1 のターンなので p1 がセル (0,0) を開ける
    clientWs1.send(JSON.stringify({ type: "open", row: 0, col: 0 }));

    const p1StateMsg = serverWs1.getLastMessage();
    expect(p1StateMsg.type).toBe("state");
    const cell = p1StateMsg.state.board[0][0];
    expect(cell.isOpen).toBe(true);

    // p2 にも同じく (0,0) が開いた state が届いていること
    const p2StateMsg = serverWs2.getLastMessage();
    expect(p2StateMsg.state.board[0][0].isOpen).toBe(true);
  });

  it("should handle flag toggle action and keep flags private to player", async () => {
    const [clientWs1, serverWs1] = createMockWebSocketPair();
    const [clientWs2, serverWs2] = createMockWebSocketPair();

    gameServer.handleSession(serverWs1 as any);
    gameServer.handleSession(serverWs2 as any);

    clientWs1.send(JSON.stringify({ type: "join", playerId: "p1", playerName: "Alice" }));
    clientWs2.send(JSON.stringify({ type: "join", playerId: "p2", playerName: "Bob" }));

    // p1 が (2,3) にフラグを立てる
    clientWs1.send(JSON.stringify({ type: "flag", row: 2, col: 3 }));

    const p1Msg = serverWs1.getLastMessage();
    expect(p1Msg.state.board[2][3].isFlagged).toBe(true);

    // p2 には p1 のフラグは見えないこと (isFlagged: false)
    const p2Msg = serverWs2.getLastMessage();
    expect(p2Msg.state.board[2][3].isFlagged).toBe(false);
  });

  it("should handle commit message and broadcast updated state", async () => {
    const [clientWs1, serverWs1] = createMockWebSocketPair();
    const [clientWs2, serverWs2] = createMockWebSocketPair();

    gameServer.handleSession(serverWs1 as any);
    gameServer.handleSession(serverWs2 as any);

    clientWs1.send(JSON.stringify({ type: "join", playerId: "p1", playerName: "Alice" }));
    clientWs2.send(JSON.stringify({ type: "join", playerId: "p2", playerName: "Bob" }));

    // テスト用に決定論的なモック盤面を設定
    const mockBoard = Array.from({ length: BOARD_SIZE }, (_, r) =>
      Array.from({ length: BOARD_SIZE }, (_, c) => ({
        row: r,
        col: c,
        isBomb: false,
        isOpen: false,
        neighborBombs: 0,
      })),
    );
    mockBoard[0][1].isBomb = true; // (0,1) が爆弾なので (0,0) は 1 となり連鎖しない
    mockBoard[BOARD_SIZE - 1][BOARD_SIZE - 1].isBomb = true;
    gameServer.getGame()!.setMockBoard(mockBoard);

    // p1 が commit を送信
    clientWs1.send(
      JSON.stringify({
        type: "commit",
        actions: [
          { type: "flag", row: 1, col: 1, timestamp: Date.now() },
          { type: "open", row: 0, col: 0, timestamp: Date.now() },
        ],
      }),
    );

    const p1Msg = serverWs1.getLastMessage();
    expect(p1Msg.type).toBe("state");
    expect(p1Msg.state.board[1][1].isFlagged).toBe(true);
    expect(p1Msg.state.board[0][0].isOpen).toBe(true);
    // スコアは直接クリックの1点加算
    expect(p1Msg.state.players[0].score).toBe(1);

    // p2 にも最新ステートが届くが、フラグは見えない
    const p2Msg = serverWs2.getLastMessage();
    expect(p2Msg.type).toBe("state");
    expect(p2Msg.state.board[1][1].isFlagged).toBe(false);
    expect(p2Msg.state.board[0][0].isOpen).toBe(true);
  });

  it("should reject delayed commit and notify sender with error", async () => {
    const [clientWs1, serverWs1] = createMockWebSocketPair();
    const [clientWs2, serverWs2] = createMockWebSocketPair();

    gameServer.handleSession(serverWs1 as any);
    gameServer.handleSession(serverWs2 as any);

    clientWs1.send(JSON.stringify({ type: "join", playerId: "p1", playerName: "Alice" }));
    clientWs2.send(JSON.stringify({ type: "join", playerId: "p2", playerName: "Bob" }));

    // 遅延したタイムスタンプ (+20000ms)
    clientWs1.send(
      JSON.stringify({
        type: "commit",
        actions: [{ type: "open", row: 0, col: 0, timestamp: Date.now() + 20000 }],
      }),
    );

    const errorMsg = serverWs1.getLastMessage();
    expect(errorMsg.type).toBe("error");
    expect(errorMsg.code).toBe("TURN_TIMEOUT_EXCEEDED");
  });

  describe("Server Authority Timer (10s turn limit)", () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it("should pause turn timer until the first cell is opened on turn 1", async () => {
      const [clientWs1, serverWs1] = createMockWebSocketPair();
      const [clientWs2, serverWs2] = createMockWebSocketPair();

      gameServer.handleSession(serverWs1 as any);
      gameServer.handleSession(serverWs2 as any);

      clientWs1.send(JSON.stringify({ type: "join", playerId: "p1", playerName: "Alice" }));
      clientWs2.send(JSON.stringify({ type: "join", playerId: "p2", playerName: "Bob" }));

      // 開始直後はタイマー停止 (turnStartedAt === 0)
      const initialMsg = serverWs1.getLastMessage();
      expect(initialMsg.state.currentTurnPlayerId).toBe("p1");
      expect(initialMsg.state.turnStartedAt).toBe(0);

      // 30秒経過してもタイムアウトせず、フラッグ設置だけでも開始しない
      vi.advanceTimersByTime(30000);
      expect(serverWs1.getLastMessage().state.currentTurnPlayerId).toBe("p1");
      expect(serverWs1.getLastMessage().state.players[0].lives).toBe(3);

      clientWs1.send(JSON.stringify({ type: "flag", row: 1, col: 1 }));
      vi.advanceTimersByTime(15000);
      expect(serverWs1.getLastMessage().state.currentTurnPlayerId).toBe("p1");
      expect(serverWs1.getLastMessage().state.turnStartedAt).toBe(0);

      // 最初のマスを開けるとタイマーが開始される
      clientWs1.send(JSON.stringify({ type: "open", row: 0, col: 0 }));
      const afterOpenMsg = serverWs1.getLastMessage();
      expect(afterOpenMsg.state.turnStartedAt).toBeGreaterThan(0);

      // 開封から10秒後にノーペナルティで p2 へ交代し、バナー表示1秒分だけ開始時刻が先送りされる
      const beforeSwitch = Date.now();
      vi.advanceTimersByTime(10000);
      const switchedMsg = serverWs1.getLastMessage();
      expect(switchedMsg.state.currentTurnPlayerId).toBe("p2");
      expect(switchedMsg.state.players[0].lives).toBe(3);
      expect(switchedMsg.state.turnStartedAt).toBe(beforeSwitch + 10000 + 1000);
    });

    it("should pause timer during 1s turn banner on subsequent turns, allow opening during banner, and timeout after 11s total", async () => {
      const [clientWs1, serverWs1] = createMockWebSocketPair();
      const [clientWs2, serverWs2] = createMockWebSocketPair();

      gameServer.handleSession(serverWs1 as any);
      gameServer.handleSession(serverWs2 as any);

      clientWs1.send(JSON.stringify({ type: "join", playerId: "p1", playerName: "Alice" }));
      clientWs2.send(JSON.stringify({ type: "join", playerId: "p2", playerName: "Bob" }));

      // 1ターン目最初のマスを開けてタイマーを開始し、10秒経過で p2 ターンへ移行
      clientWs1.send(JSON.stringify({ type: "open", row: 0, col: 0 }));
      vi.advanceTimersByTime(10000);

      const p2TurnMsg = serverWs1.getLastMessage();
      expect(p2TurnMsg.state.currentTurnPlayerId).toBe("p2");
      expect(p2TurnMsg.state.players[0].lives).toBe(3);
      expect(p2TurnMsg.state.players[1].lives).toBe(3);

      // バナー1秒 + カウント9秒 = 10秒経過時点ではまだタイムアウトしていない
      vi.advanceTimersByTime(10000);
      expect(serverWs1.getLastMessage().state.currentTurnPlayerId).toBe("p2");
      expect(serverWs1.getLastMessage().state.players[1].lives).toBe(3);

      // さらに1秒経過（バナー終了から10秒、計11秒） -> p2 のライフが 2 になり、手番が p1 に強制交代
      vi.advanceTimersByTime(1000);

      const timeoutMsgP1 = serverWs1.getLastMessage();
      expect(timeoutMsgP1.type).toBe("state");
      expect(timeoutMsgP1.state.currentTurnPlayerId).toBe("p1");
      expect(timeoutMsgP1.state.players[1].lives).toBe(2);

      const timeoutMsgP2 = serverWs2.getLastMessage();
      expect(timeoutMsgP2.state.currentTurnPlayerId).toBe("p1");
      expect(timeoutMsgP2.state.players[1].lives).toBe(2);

      // p1 のバナー表示中 (500ms 経過時点) でもマスを開封できることを確認
      vi.advanceTimersByTime(500);
      const mockBoard = gameServer.getGame()!.getState().board;
      let unopenedSafe: [number, number] | null = null;
      for (let r = 0; r < BOARD_SIZE; r++) {
        for (let c = 0; c < BOARD_SIZE; c++) {
          if (!mockBoard[r][c].isOpen && !mockBoard[r][c].isBomb) {
            unopenedSafe = [r, c];
            break;
          }
        }
        if (unopenedSafe) break;
      }
      expect(unopenedSafe).not.toBeNull();
      clientWs1.send(
        JSON.stringify({ type: "open", row: unopenedSafe![0], col: unopenedSafe![1] }),
      );
      expect(
        serverWs1.getLastMessage().state.board[unopenedSafe![0]][unopenedSafe![1]].isOpen,
      ).toBe(true);

      // バナー残り500ms + 10秒 = 10500ms 経過でノーペナルティ交代
      vi.advanceTimersByTime(10500);
      const backToP2Msg = serverWs1.getLastMessage();
      expect(backToP2Msg.state.currentTurnPlayerId).toBe("p2");
      expect(backToP2Msg.state.players[0].lives).toBe(3);

      // さらに p2 が未開放のまま 11 秒経過 -> p2 のライフが 1 になり p1 へ交代
      vi.advanceTimersByTime(11000);
      const secondTimeoutMsg = serverWs1.getLastMessage();
      expect(secondTimeoutMsg.state.currentTurnPlayerId).toBe("p1");
      expect(secondTimeoutMsg.state.players[1].lives).toBe(1);
    });

    it("should start 10-second timer on first open and enforce 1s banner + 10s timeout on subsequent turns", async () => {
      const [clientWs1, serverWs1] = createMockWebSocketPair();
      const [clientWs2, serverWs2] = createMockWebSocketPair();

      gameServer.handleSession(serverWs1 as any);
      gameServer.handleSession(serverWs2 as any);

      clientWs1.send(JSON.stringify({ type: "join", playerId: "p1", playerName: "Alice" }));
      clientWs2.send(JSON.stringify({ type: "join", playerId: "p2", playerName: "Bob" }));

      // 最初のマスを開ける前は 7 秒経過してもタイマーは開始していない
      vi.advanceTimersByTime(7000);
      expect(serverWs1.getLastMessage().state.turnStartedAt).toBe(0);

      // p1 が最初のマスを開ける (初手安全保証 + タイマー開始)
      clientWs1.send(JSON.stringify({ type: "open", row: 0, col: 0 }));

      // 安全マスを開けてもターンは継続し、ライフは3のまま、ここから 10 秒計測開始
      const actionMsg = serverWs1.getLastMessage();
      expect(actionMsg.state.currentTurnPlayerId).toBe("p1");
      expect(actionMsg.state.players[0].lives).toBe(3);
      expect(actionMsg.state.turnStartedAt).toBeGreaterThan(0);

      // 開封から 7 秒経過 -> まだ p1 のターン
      vi.advanceTimersByTime(7000);
      expect(serverWs1.getLastMessage().state.currentTurnPlayerId).toBe("p1");

      // 残り 3 秒経過（開封から合計 10 秒） -> 1回以上開封済みなのでノーペナルティで p2 へターン交代
      vi.advanceTimersByTime(3000);
      const switchedMsg = serverWs1.getLastMessage();
      expect(switchedMsg.state.currentTurnPlayerId).toBe("p2");
      expect(switchedMsg.state.players[0].lives).toBe(3);

      // p2 のターンで 5 秒経過（バナー1秒 + カウント4秒） -> まだタイムアウトしていない
      vi.advanceTimersByTime(5000);
      const checkMsg = serverWs1.getLastMessage();
      expect(checkMsg.state.currentTurnPlayerId).toBe("p2");
      expect(checkMsg.state.players[1].lives).toBe(3);

      // p2 が一度も開封せずバナー終了から 10 秒（さらに 6 秒、合計 11 秒）経過 -> 停滞ペナルティでライフ 2 & p1 に交代
      vi.advanceTimersByTime(6000);
      const p2TimeoutMsg = serverWs1.getLastMessage();
      expect(p2TimeoutMsg.state.currentTurnPlayerId).toBe("p1");
      expect(p2TimeoutMsg.state.players[1].lives).toBe(2);
    });

    it("should stop timer when game finishes", async () => {
      const [clientWs1, serverWs1] = createMockWebSocketPair();
      const [clientWs2, serverWs2] = createMockWebSocketPair();

      gameServer.handleSession(serverWs1 as any);
      gameServer.handleSession(serverWs2 as any);

      clientWs1.send(JSON.stringify({ type: "join", playerId: "p1", playerName: "Alice" }));
      clientWs2.send(JSON.stringify({ type: "join", playerId: "p2", playerName: "Bob" }));

      // 1ターン目最初のマスを開けてタイマーを開始
      clientWs1.send(JSON.stringify({ type: "open", row: 0, col: 0 }));
      vi.advanceTimersByTime(10000); // p1 開封済み -> lives: 3, turn p2

      // p2 をタイムアウトでライフ 0 にする（3回タイムアウトさせる：各ターン バナー1秒 + 10秒 = 11秒）
      // p2: 11s (lives: 2, turn p1)
      vi.advanceTimersByTime(11000);
      // p1: 11s (lives: 2, turn p2)
      vi.advanceTimersByTime(11000);
      // p2: 11s (lives: 1, turn p1)
      vi.advanceTimersByTime(11000);
      // p1: 11s (lives: 1, turn p2)
      vi.advanceTimersByTime(11000);
      // p2: 11s (lives: 0, finished, winner p1)
      vi.advanceTimersByTime(11000);

      const finishedMsg = serverWs1.getLastMessage();
      expect(finishedMsg.state.status).toBe("finished");
      expect(finishedMsg.state.winnerId).toBe("p1");

      const sentCount = serverWs1.sentMessages.length;
      // さらに時間が経過しても何もメッセージが送信されない（タイマーが止まっている）
      vi.advanceTimersByTime(20000);
      expect(serverWs1.sentMessages.length).toBe(sentCount);
    });
  });

  describe("D1 Persistence Integration", () => {
    let mockDb: any;
    let savedBatches: any[];

    beforeEach(() => {
      savedBatches = [];
      mockDb = {
        prepare: vi.fn((sql: string) => {
          let boundParams: any[] = [];
          const stmt = {
            bind: vi.fn((...params: any[]) => {
              boundParams = params;
              return stmt;
            }),
            first: vi.fn(async () => null),
            all: vi.fn(async () => ({ results: [] })),
            run: vi.fn(async () => ({ success: true })),
            _sql: sql,
            _params: () => boundParams,
          };
          return stmt;
        }),
        batch: vi.fn(async (stmts: any[]) => {
          savedBatches.push(
            stmts.map((s) => ({
              sql: s._sql,
              params: s._params ? s._params() : [],
            })),
          );
          return stmts.map(() => ({ success: true }));
        }),
      };

      mockEnv = { DB: mockDb };
      gameServer = new MineImposerGame(mockState, mockEnv);
    });

    it("should persist match result to D1 when game finishes by bomb knockout (death)", async () => {
      const [clientWs1, serverWs1] = createMockWebSocketPair();
      const [clientWs2, serverWs2] = createMockWebSocketPair();

      gameServer.handleSession(serverWs1 as any);
      gameServer.handleSession(serverWs2 as any);

      clientWs1.send(JSON.stringify({ type: "join", playerId: "p1", playerName: "Alice" }));
      clientWs2.send(JSON.stringify({ type: "join", playerId: "p2", playerName: "Bob" }));

      const game = gameServer.getGame()!;
      // p1 のライフを1にして爆弾を踏ませる
      const internalState = game.getState();
      internalState.players[0].lives = 1;

      // 初手は安全保証のため、まず安全マスを1つ開けてから2手目で爆弾を踏ませる
      let safeRow = -1;
      let safeCol = -1;
      for (let r = 0; r < BOARD_SIZE; r++) {
        for (let c = 0; c < BOARD_SIZE; c++) {
          if (!internalState.board[r][c].isBomb) {
            safeRow = r;
            safeCol = c;
            break;
          }
        }
        if (safeRow !== -1) break;
      }
      clientWs1.send(JSON.stringify({ type: "open", row: safeRow, col: safeCol }));

      let bombRow = -1;
      let bombCol = -1;
      for (let r = 0; r < BOARD_SIZE; r++) {
        for (let c = 0; c < BOARD_SIZE; c++) {
          if (internalState.board[r][c].isBomb) {
            bombRow = r;
            bombCol = c;
            break;
          }
        }
        if (bombRow !== -1) break;
      }

      // p1 が爆弾を開封してノックアウト敗北
      clientWs1.send(JSON.stringify({ type: "open", row: bombRow, col: bombCol }));
      await flushPromises();

      // D1 へのバッチ保存が実行されたことを検証
      expect(mockDb.batch).toHaveBeenCalledTimes(1);
      const batchQueries = savedBatches[0];
      const matchInsert = batchQueries.find((q: any) => q.sql.includes("INSERT INTO matches"));
      expect(matchInsert).toBeDefined();
      expect(matchInsert.params[1]).toBe("p2"); // winnerId
      expect(matchInsert.params[3]).toBe("death"); // endReason

      // 完了ステートがクライアントにブロードキャストされたこと
      const lastMsg = serverWs1.getLastMessage();
      expect(lastMsg.state.status).toBe("finished");
      expect(lastMsg.state.winnerId).toBe("p2");
      expect(lastMsg.state.endReason).toBe("death");
      expect(lastMsg.state.matchResult).toBeDefined();
    });

    it("should persist match result to D1 when game finishes by timeout knockout (timeout)", async () => {
      vi.useFakeTimers();
      const [clientWs1, serverWs1] = createMockWebSocketPair();
      const [clientWs2, serverWs2] = createMockWebSocketPair();

      gameServer.handleSession(serverWs1 as any);
      gameServer.handleSession(serverWs2 as any);

      clientWs1.send(JSON.stringify({ type: "join", playerId: "p1", playerName: "Alice" }));
      clientWs2.send(JSON.stringify({ type: "join", playerId: "p2", playerName: "Bob" }));

      // 1ターン目最初のマスを開けてタイマーを開始し、p2 のターンへ進める
      clientWs1.send(JSON.stringify({ type: "open", row: 0, col: 0 }));
      vi.advanceTimersByTime(10000);

      // p2 をタイムアウトでノックアウト敗北させる（バナー1秒 + 10秒 = 11秒）
      const game = gameServer.getGame()!;
      game.getState().players[1].lives = 1;

      vi.advanceTimersByTime(11000);
      await flushPromises();

      expect(mockDb.batch).toHaveBeenCalledTimes(1);
      const batchQueries = savedBatches[0];
      const matchInsert = batchQueries.find((q: any) => q.sql.includes("INSERT INTO matches"));
      expect(matchInsert).toBeDefined();
      expect(matchInsert.params[1]).toBe("p1");
      expect(matchInsert.params[3]).toBe("timeout");

      const lastMsg = serverWs1.getLastMessage();
      expect(lastMsg.state.status).toBe("finished");
      expect(lastMsg.state.winnerId).toBe("p1");
      expect(lastMsg.state.endReason).toBe("timeout");

      vi.useRealTimers();
    });
  });

  describe("Reconnection, Security & Exception Handling", () => {
    it("should never leak isBomb or neighborBombs for unopened cells (Anti-Cheat)", () => {
      const [clientWs1, serverWs1] = createMockWebSocketPair();
      const [clientWs2, serverWs2] = createMockWebSocketPair();

      gameServer.handleSession(serverWs1 as any);
      gameServer.handleSession(serverWs2 as any);

      clientWs1.send(JSON.stringify({ type: "join", playerId: "p1", playerName: "Alice" }));
      clientWs2.send(JSON.stringify({ type: "join", playerId: "p2", playerName: "Bob" }));

      const msg = serverWs1.getLastMessage();
      expect(msg.type).toBe("state");
      const allCells = msg.state.board.flat();
      const unopenedCells = allCells.filter((c: any) => !c.isOpen);
      expect(unopenedCells.length).toBe(BOARD_SIZE * BOARD_SIZE);
      for (const cell of unopenedCells) {
        expect("isBomb" in cell).toBe(false);
        expect("neighborBombs" in cell).toBe(false);
      }
    });

    it("should reject a third unauthorized player with ROOM_FULL error", () => {
      const [c1, s1] = createMockWebSocketPair();
      const [c2, s2] = createMockWebSocketPair();
      const [c3, s3] = createMockWebSocketPair();

      gameServer.handleSession(s1 as any);
      gameServer.handleSession(s2 as any);
      gameServer.handleSession(s3 as any);

      c1.send(JSON.stringify({ type: "join", playerId: "p1", playerName: "Alice" }));
      c2.send(JSON.stringify({ type: "join", playerId: "p2", playerName: "Bob" }));
      c3.send(JSON.stringify({ type: "join", playerId: "intruder", playerName: "Hacker" }));

      const lastMsg = s3.getLastMessage();
      expect(lastMsg.type).toBe("error");
      expect(lastMsg.code).toBe("ROOM_FULL");
    });

    it("should reject invalid coordinates on open and flag", () => {
      const [c1, s1] = createMockWebSocketPair();
      const [c2, s2] = createMockWebSocketPair();

      gameServer.handleSession(s1 as any);
      gameServer.handleSession(s2 as any);

      c1.send(JSON.stringify({ type: "join", playerId: "p1", playerName: "Alice" }));
      c2.send(JSON.stringify({ type: "join", playerId: "p2", playerName: "Bob" }));

      c1.send(JSON.stringify({ type: "open", row: -1, col: 99 }));
      expect(s1.getLastMessage().type).toBe("error");
      expect(s1.getLastMessage().code).toBe("INVALID_COORDINATES");

      c1.send(JSON.stringify({ type: "open", row: BOARD_SIZE, col: 0 }));
      expect(s1.getLastMessage().type).toBe("error");
      expect(s1.getLastMessage().code).toBe("INVALID_COORDINATES");

      c1.send(JSON.stringify({ type: "flag", row: 1.5, col: 0 }));
      expect(s1.getLastMessage().type).toBe("error");
      expect(s1.getLastMessage().code).toBe("INVALID_COORDINATES");
    });

    it("should notify opponent_disconnected on drop and restore state with opponent_reconnected on rejoin", () => {
      const [c1, s1] = createMockWebSocketPair();
      const [c2, s2] = createMockWebSocketPair();

      gameServer.handleSession(s1 as any);
      gameServer.handleSession(s2 as any);

      c1.send(JSON.stringify({ type: "join", playerId: "p1", playerName: "Alice" }));
      c2.send(JSON.stringify({ type: "join", playerId: "p2", playerName: "Bob" }));

      // p1 disconnects
      s1.close();
      expect(s2.getLastMessage()).toEqual({ type: "opponent_disconnected", playerId: "p1" });

      // p1 reconnects with a new WebSocket
      const [c1Re, s1Re] = createMockWebSocketPair();
      gameServer.handleSession(s1Re as any);
      c1Re.send(JSON.stringify({ type: "join", playerId: "p1", playerName: "Alice" }));

      expect(s1Re.getLastMessage().type).toBe("state");
      expect(s1Re.getLastMessage().state.status).toBe("playing");
      expect(s2.getLastMessage()).toEqual({ type: "opponent_reconnected", playerId: "p1" });
    });

    it("should notify opponent_left when a player disconnects after game finishes", async () => {
      const [c1, s1] = createMockWebSocketPair();
      const [c2, s2] = createMockWebSocketPair();

      gameServer.handleSession(s1 as any);
      gameServer.handleSession(s2 as any);

      c1.send(JSON.stringify({ type: "join", playerId: "p1", playerName: "Alice" }));
      c2.send(JSON.stringify({ type: "join", playerId: "p2", playerName: "Bob" }));

      // Force game finish via knockout (open first cell to activate timer, then timeout p2)
      const game = gameServer.getGame()!;
      game.openCell("p1", 0, 0);
      game.handleTimeout();
      game.getState().players[1].lives = 1;
      game.handleTimeout();
      await flushPromises();

      // p2 leaves result screen
      s2.close();
      expect(s1.getLastMessage()).toEqual({ type: "opponent_left", playerId: "p2" });
    });

    it("should clean up waiting player if they disconnect before opponent joins", () => {
      const [c1, s1] = createMockWebSocketPair();
      const [c2, s2] = createMockWebSocketPair();

      gameServer.handleSession(s1 as any);
      c1.send(JSON.stringify({ type: "join", playerId: "p1", playerName: "Alice" }));
      expect(s1.getLastMessage().state.status).toBe("waiting");

      // p1 disconnects while waiting
      s1.close();

      // p2 joins and should also be waiting (not starting a match with ghost p1)
      gameServer.handleSession(s2 as any);
      c2.send(JSON.stringify({ type: "join", playerId: "p2", playerName: "Bob" }));
      expect(s2.getLastMessage().state.status).toBe("waiting");
    });
  });
});
