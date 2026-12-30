import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { useCpuGame } from "./useCpuGame";

describe("useCpuGame composable", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("initializes a playing game immediately on connect with player and CPU", () => {
    const cpuGame = useCpuGame({ id: "u1", name: "Operator" }, "normal");
    cpuGame.connect();

    expect(cpuGame.isConnected.value).toBe(true);
    expect(cpuGame.gameState.value).not.toBeNull();
    expect(cpuGame.gameState.value?.status).toBe("playing");
    expect(cpuGame.gameState.value?.currentTurnPlayerId).toBe("u1");
    expect(cpuGame.gameState.value?.turnStartedAt).toBe(0);
    expect(cpuGame.gameState.value?.players[1].name).toBe("CPU [TACTICIAN]");

    cpuGame.disconnect();
  });

  it("pauses the 10-second turn timer until the first cell is opened", () => {
    const cpuGame = useCpuGame({ id: "u1", name: "Operator" }, "normal", "first", () => 0);
    cpuGame.connect();

    expect(cpuGame.gameState.value?.turnStartedAt).toBe(0);

    // 30秒経過してもタイムアウトしない
    vi.advanceTimersByTime(30000);
    expect(cpuGame.gameState.value?.players[0].lives).toBe(3);
    expect(cpuGame.gameState.value?.currentTurnPlayerId).toBe("u1");
    expect(cpuGame.gameState.value?.turnStartedAt).toBe(0);

    // フラッグ設置のみでもタイマーは開始しない
    cpuGame.toggleFlag(2, 3);
    vi.advanceTimersByTime(15000);
    expect(cpuGame.gameState.value?.players[0].lives).toBe(3);
    expect(cpuGame.gameState.value?.turnStartedAt).toBe(0);

    // 最初のマスを開けた瞬間にタイマーが開始される
    cpuGame.openCell(0, 0);
    expect(cpuGame.gameState.value?.turnStartedAt).toBeGreaterThan(0);

    // 開封から 10 秒経過で CPU のターンへ切り替わる
    vi.advanceTimersByTime(10000);
    expect(cpuGame.gameState.value?.currentTurnPlayerId).toBe("cpu-ai");

    cpuGame.disconnect();
  });

  it("allows opening multiple safe cells within 10s, then switches to CPU with no penalty on timeout", () => {
    const cpuGame = useCpuGame({ id: "u1", name: "Operator" }, "hard", "first", () => 0);
    cpuGame.connect();

    // Find at least one safe cell to open (if first happens to be bomb, turn switches immediately)
    cpuGame.openCell(0, 0);
    expect(cpuGame.gameState.value?.board[0][0].isOpen).toBe(true);

    if (
      cpuGame.gameState.value?.status === "playing" &&
      cpuGame.gameState.value?.currentTurnPlayerId === "u1"
    ) {
      // Safe open: still player's turn and can open another cell
      const livesBefore = cpuGame.gameState.value.players[0].lives;
      // Advance 10s -> turn switches to CPU with NO life penalty because player opened a cell
      vi.advanceTimersByTime(10000);
      expect(cpuGame.gameState.value?.players[0].lives).toBe(livesBefore);
      expect(cpuGame.gameState.value?.currentTurnPlayerId).toBe("cpu-ai");
    }

    // Now it's CPU's turn: during 1s turn banner CPU waits, then after HARD think delay CPU opens a cell
    if (
      cpuGame.gameState.value?.status === "playing" &&
      cpuGame.gameState.value?.currentTurnPlayerId === "cpu-ai"
    ) {
      const openBeforeCpu = cpuGame.gameState.value.board.flat().filter((c) => c.isOpen).length;
      // 1秒のバナー表示中はまだ動かない
      vi.advanceTimersByTime(1000);
      expect(cpuGame.gameState.value!.board.flat().filter((c) => c.isOpen).length).toBe(
        openBeforeCpu,
      );
      // バナー終了後、HARD の思考時間 (rng=0 -> 800ms) 経過で開封
      vi.advanceTimersByTime(1700);
      const openAfterCpu = cpuGame.gameState.value!.board.flat().filter((c) => c.isOpen).length;
      expect(openAfterCpu).toBeGreaterThan(openBeforeCpu);
    }

    cpuGame.disconnect();
  });

  it("toggles player flag without ending turn", () => {
    const cpuGame = useCpuGame({ id: "u1", name: "Operator" }, "easy");
    cpuGame.connect();

    cpuGame.toggleFlag(2, 3);
    expect(cpuGame.gameState.value?.board[2][3].isFlagged).toBe(true);
    expect(cpuGame.gameState.value?.currentTurnPlayerId).toBe("u1");

    cpuGame.toggleFlag(2, 3);
    expect(cpuGame.gameState.value?.board[2][3].isFlagged).toBe(false);

    cpuGame.disconnect();
  });

  it("pauses timer for 1s turn banner on subsequent turns, then times out after 10s countdown", () => {
    const cpuGame = useCpuGame({ id: "u1", name: "Operator" }, "normal", "first", () => 0);
    cpuGame.connect();

    // 1ターン目最初のマスを開けてタイマーを開始し、10秒経過で CPU ターンへ移行
    cpuGame.openCell(0, 0);
    vi.advanceTimersByTime(10000);
    expect(cpuGame.gameState.value?.currentTurnPlayerId).toBe("cpu-ai");

    // CPU ターンが終わってプレイヤーのターンに戻るまで 100ms 刻みで進める
    for (let i = 0; i < 150; i++) {
      const state = cpuGame.gameState.value;
      if (!state || state.status !== "playing" || state.currentTurnPlayerId !== "cpu-ai") {
        break;
      }
      vi.advanceTimersByTime(100);
    }
    expect(cpuGame.gameState.value?.currentTurnPlayerId).toBe("u1");

    const livesBefore = cpuGame.gameState.value!.players[0].lives;
    const turnStartedAt = cpuGame.gameState.value!.turnStartedAt;
    // バナー表示分だけ turnStartedAt が未来に設定されていること
    expect(turnStartedAt).toBeGreaterThan(Date.now());

    // タイムアウト直前（バナー終了から 9.9 秒）ではまだタイムアウトしない
    const msUntilTimeout = turnStartedAt + 10000 - Date.now();
    vi.advanceTimersByTime(msUntilTimeout - 100);
    expect(cpuGame.gameState.value?.players[0].lives).toBe(livesBefore);
    expect(cpuGame.gameState.value?.currentTurnPlayerId).toBe("u1");

    // 残り 100ms 経過でタイムアウト -> ライフ -1 ＆ CPU へ交代
    vi.advanceTimersByTime(100);
    expect(cpuGame.gameState.value?.players[0].lives).toBe(livesBefore - 1);
    expect(cpuGame.gameState.value?.currentTurnPlayerId).toBe("cpu-ai");

    cpuGame.disconnect();
  });

  it("stops all timers on disconnect", () => {
    const cpuGame = useCpuGame({ id: "u1", name: "Operator" }, "easy");
    cpuGame.connect();
    cpuGame.openCell(0, 0);
    cpuGame.disconnect();

    expect(cpuGame.isConnected.value).toBe(false);
    const turnBefore = cpuGame.gameState.value?.currentTurnPlayerId;
    const livesBefore = cpuGame.gameState.value?.players[0].lives;
    vi.advanceTimersByTime(15000);
    expect(cpuGame.gameState.value?.currentTurnPlayerId).toBe(turnBefore);
    expect(cpuGame.gameState.value?.players[0].lives).toBe(livesBefore);
  });

  it("lets CPU take the first turn when turnOrder is 'second', starts 10s timer on CPU first open, and hands turn to player", () => {
    const cpuGame = useCpuGame({ id: "u1", name: "Operator" }, "hard", "second", () => 0);
    cpuGame.connect();

    expect(cpuGame.gameState.value?.status).toBe("playing");
    expect(cpuGame.gameState.value?.currentTurnPlayerId).toBe("cpu-ai");
    expect(cpuGame.gameState.value?.yourPlayerId).toBe("u1");
    expect(cpuGame.gameState.value?.turnStartedAt).toBe(0);

    // プレイヤーは CPU のターン中にマスを開けられない
    cpuGame.openCell(0, 0);
    expect(cpuGame.gameState.value?.board[0][0].isOpen).toBe(false);

    // 初回 1 秒のターンバナー表示中は CPU もまだ動かない
    vi.advanceTimersByTime(1000);
    expect(cpuGame.gameState.value?.board.flat().filter((c) => c.isOpen).length).toBe(0);

    // バナー終了後、HARD 思考時間 (rng=0 -> 1600ms) 経過で CPU が初手を開封し、タイマー開始
    vi.advanceTimersByTime(1600);
    expect(cpuGame.gameState.value?.board.flat().filter((c) => c.isOpen).length).toBeGreaterThan(0);
    expect(cpuGame.gameState.value?.turnStartedAt).toBeGreaterThan(0);

    // CPU の初手開封から 10 秒以内（タイムアウトまたは被弾）に必ずプレイヤーへターンが渡る
    for (let i = 0; i < 110; i++) {
      const state = cpuGame.gameState.value;
      if (!state || state.status !== "playing" || state.currentTurnPlayerId === "u1") {
        break;
      }
      vi.advanceTimersByTime(100);
    }
    expect(cpuGame.gameState.value?.currentTurnPlayerId).toBe("u1");

    cpuGame.disconnect();
  });

  it("randomly chooses first or second turn when turnOrder is 'random'", () => {
    const firstGame = useCpuGame({ id: "u1", name: "Operator" }, "normal", "random", () => 0.1);
    firstGame.connect();
    expect(firstGame.gameState.value?.currentTurnPlayerId).toBe("u1");
    firstGame.disconnect();

    const secondGame = useCpuGame({ id: "u1", name: "Operator" }, "normal", "random", () => 0.9);
    secondGame.connect();
    expect(secondGame.gameState.value?.currentTurnPlayerId).toBe("cpu-ai");
    secondGame.disconnect();
  });
});
